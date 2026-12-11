import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp
} from 'firebase/firestore'
import { db } from './firebase'
import { useAuth } from './auth'
import type { MediaSummary, MediaType } from './tmdb'

/*
 * Modelo de dados (Firestore):
 *   users/{uid}/items/{movie_123|tv_456}   -> estado do utilizador para um conteúdo
 *   users/{uid}/lists/{listId}             -> lista personalizada { name, description, count }
 *   users/{uid}/lists/{listId}/entries/{movie_123} -> conteúdo dentro da lista
 */

export interface ItemSnapshot {
  tmdbId: number
  mediaType: MediaType
  title: string
  posterPath: string | null
  year: string
  // Guardados quando existem, para as estatísticas não terem de ir ao TMDB.
  genres?: string[]
  runtime?: number | null // filmes: duração; séries: duração de um episódio
  totalEpisodes?: number | null
}

export interface UserItem extends ItemSnapshot {
  key: string
  inWatchlist: boolean
  watched: boolean
  rating: number | null // 1..10
  watchedAt?: Timestamp | null
  addedAt?: Timestamp | null
  updatedAt?: Timestamp | null
  /** Episódios vistos: chave "s1e3" -> quando foi marcado. */
  seen?: Record<string, Timestamp | null>
}

export const epKey = (season: number, episode: number) => `s${season}e${episode}`

export interface UserList {
  id: string
  name: string
  description: string
  count: number
  createdAt?: Timestamp | null
}

export interface ListEntry extends ItemSnapshot {
  key: string
  addedAt?: Timestamp | null
}

export const itemKey = (t: MediaType, id: number) => `${t}_${id}`

type WithExtras = MediaSummary & { genres?: (string | { name: string })[]; runtime?: number | null; numberOfEpisodes?: number | null }

export const snapshotOf = (m: WithExtras): ItemSnapshot => {
  const s: ItemSnapshot = { tmdbId: m.id, mediaType: m.mediaType, title: m.title, posterPath: m.posterPath, year: m.year }
  if (m.genres?.length) s.genres = m.genres.map((g) => (typeof g === 'string' ? g : g.name))
  if (m.runtime) s.runtime = m.runtime
  if (m.numberOfEpisodes) s.totalEpisodes = m.numberOfEpisodes
  return s
}

function must() {
  if (!db) throw new Error('Firestore não configurado.')
  return db
}

const itemsCol = (uid: string) => collection(must(), 'users', uid, 'items')
const itemRef = (uid: string, key: string) => doc(must(), 'users', uid, 'items', key)
const listsCol = (uid: string) => collection(must(), 'users', uid, 'lists')
const listRef = (uid: string, id: string) => doc(must(), 'users', uid, 'lists', id)
const entriesCol = (uid: string, id: string) => collection(must(), 'users', uid, 'lists', id, 'entries')

/* ---------- ações ---------- */

async function upsertItem(uid: string, m: ItemSnapshot, patch: Record<string, unknown>) {
  await setDoc(
    itemRef(uid, itemKey(m.mediaType, m.tmdbId)),
    { ...m, ...patch, updatedAt: serverTimestamp() },
    { merge: true }
  )
}

export function setWatchlist(uid: string, m: ItemSnapshot, on: boolean) {
  return upsertItem(uid, m, on ? { inWatchlist: true, addedAt: serverTimestamp() } : { inWatchlist: false })
}

export function setWatched(uid: string, m: ItemSnapshot, on: boolean) {
  // Marcar como visto tira da Watchlist; desmarcar apaga também o rating.
  return upsertItem(
    uid,
    m,
    on
      ? { watched: true, watchedAt: serverTimestamp(), inWatchlist: false }
      : { watched: false, watchedAt: deleteField(), rating: deleteField() }
  )
}

export function setRating(uid: string, m: ItemSnapshot, rating: number | null) {
  return upsertItem(
    uid,
    m,
    rating == null
      ? { rating: deleteField() }
      : { rating, watched: true, watchedAt: serverTimestamp(), inWatchlist: false }
  )
}

/** Marca ou desmarca episódios de uma série como vistos. */
export function setEpisodesSeen(uid: string, m: ItemSnapshot, eps: { season: number; episode: number }[], on: boolean) {
  const seen: Record<string, unknown> = {}
  for (const e of eps) seen[epKey(e.season, e.episode)] = on ? serverTimestamp() : deleteField()
  return upsertItem(uid, m, { seen })
}

export async function createList(uid: string, name: string, description = '') {
  const ref = await addDoc(listsCol(uid), { name: name.trim(), description, count: 0, createdAt: serverTimestamp() })
  return ref.id
}

export function renameList(uid: string, id: string, name: string, description: string) {
  return updateDoc(listRef(uid, id), { name: name.trim(), description })
}

export async function deleteList(uid: string, id: string) {
  const entries = await getDocs(entriesCol(uid, id))
  const batch = writeBatch(must())
  entries.forEach((e) => batch.delete(e.ref))
  batch.delete(listRef(uid, id))
  await batch.commit()
}

export async function setInList(uid: string, listId: string, m: ItemSnapshot, on: boolean) {
  const key = itemKey(m.mediaType, m.tmdbId)
  const batch = writeBatch(must())
  const entry = doc(entriesCol(uid, listId), key)
  if (on) {
    batch.set(entry, { ...m, addedAt: serverTimestamp() })
    batch.update(listRef(uid, listId), { count: increment(1) })
  } else {
    batch.delete(entry)
    batch.update(listRef(uid, listId), { count: increment(-1) })
  }
  await batch.commit()
}

export function removeItem(uid: string, key: string) {
  return deleteDoc(itemRef(uid, key))
}

/* ---------- hooks ---------- */

export function useItem(type: MediaType, id: number) {
  const { user } = useAuth()
  const [item, setItem] = useState<UserItem | null>(null)
  useEffect(() => {
    if (!user || !db) return setItem(null)
    return onSnapshot(itemRef(user.uid, itemKey(type, id)), (s) =>
      setItem(s.exists() ? ({ key: s.id, ...s.data() } as UserItem) : null)
    )
  }, [user, type, id])
  return item
}

export function useItems() {
  const { user } = useAuth()
  const [items, setItems] = useState<UserItem[] | null>(null)
  useEffect(() => {
    if (!user || !db) return setItems(null)
    return onSnapshot(query(itemsCol(user.uid), orderBy('updatedAt', 'desc')), (s) =>
      setItems(s.docs.map((d) => ({ key: d.id, ...d.data() }) as UserItem))
    )
  }, [user])
  return items
}

export function useLists() {
  const { user } = useAuth()
  const [lists, setLists] = useState<UserList[] | null>(null)
  useEffect(() => {
    if (!user || !db) return setLists(null)
    return onSnapshot(query(listsCol(user.uid), orderBy('createdAt', 'desc')), (s) =>
      setLists(s.docs.map((d) => ({ id: d.id, name: '', description: '', count: 0, ...d.data() }) as UserList))
    )
  }, [user])
  return lists
}

export function useList(id: string) {
  const { user } = useAuth()
  const [list, setList] = useState<UserList | null | undefined>(undefined)
  const [entries, setEntries] = useState<ListEntry[] | null>(null)
  useEffect(() => {
    if (!user || !db) return
    const u1 = onSnapshot(listRef(user.uid, id), (s) =>
      setList(s.exists() ? ({ id: s.id, ...s.data() } as UserList) : null)
    )
    const u2 = onSnapshot(query(entriesCol(user.uid, id), orderBy('addedAt', 'desc')), (s) =>
      setEntries(s.docs.map((d) => ({ key: d.id, ...d.data() }) as ListEntry))
    )
    return () => {
      u1()
      u2()
    }
  }, [user, id])
  return { list, entries }
}

/** Ids das listas que contêm um dado conteúdo. */
export function useMembership(type: MediaType, id: number, lists: UserList[] | null) {
  const { user } = useAuth()
  const [ids, setIds] = useState<Set<string>>(new Set())
  const listIds = lists?.map((l) => l.id).join(',') ?? ''
  useEffect(() => {
    if (!user || !db || !lists) return setIds(new Set())
    const key = itemKey(type, id)
    const found = new Set<string>()
    const unsubs = lists.map((l) =>
      onSnapshot(doc(entriesCol(user.uid, l.id), key), (s) => {
        if (s.exists()) found.add(l.id)
        else found.delete(l.id)
        setIds(new Set(found))
      })
    )
    return () => unsubs.forEach((u) => u())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, type, id, listIds])
  return ids
}
