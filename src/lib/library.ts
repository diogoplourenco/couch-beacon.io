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
  Timestamp
} from 'firebase/firestore'
import { db } from './firebase'
import { useAuth } from './auth'
import { demo, demoDelete, demoNow, isDemo } from './demo'
import type { MediaSummary, MediaType } from './tmdb'
import { scoreOf, seriesAuto, type RatingParts, type SeasonRating } from './rating'
import { progressOf } from './progress'
import { epKey, seasonKey, withEpisodes, type ShowShape } from './series'

export { epKey }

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
  rating: number | null // 0..10, calculado a partir de ratingParts
  ratingParts?: RatingParts
  watchedAt?: Timestamp | null
  addedAt?: Timestamp | null
  updatedAt?: Timestamp | null
  /** Episódios vistos: chave "s1e3" -> quando foi marcado. */
  seen?: Record<string, Timestamp | null>
  /** Séries: avaliação em três fases de cada temporada, chave "s1". */
  seasonRatings?: Record<string, SeasonRating>
  /** Séries: gosto (1) ou não gosto (-1) opcional por episódio, chave "s1e3". */
  epLikes?: Record<string, 1 | -1>
  /** Séries: nota ajustada à mão no fim; sem isto, a nota é a média das temporadas. */
  seriesAdjusted?: number
  /** A nota veio de outra app (letterboxd, imdb, trakt) e ainda não foi avaliada aqui por fases. */
  ratingSource?: string
}

export interface UserList {
  id: string
  name: string
  description: string
  count: number
  createdAt?: Timestamp | null
  /** Lista criada a partir de uma coleção: mostra os títulos pela ordem da coleção. */
  ordered?: boolean
  source?: string
}

export interface ListEntry extends ItemSnapshot {
  key: string
  addedAt?: Timestamp | null
  order?: number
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

// Valores especiais que funcionam tanto no Firestore como no modo de teste.
const now = () => (isDemo() ? demoNow() : serverTimestamp())
const del = () => (isDemo() ? demoDelete() : deleteField())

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
  if (isDemo()) return demo.upsertItem(itemKey(m.mediaType, m.tmdbId), { ...m, ...patch, updatedAt: now() })
  await setDoc(
    itemRef(uid, itemKey(m.mediaType, m.tmdbId)),
    { ...m, ...patch, updatedAt: now() },
    { merge: true }
  )
}

export function setWatchlist(uid: string, m: ItemSnapshot, on: boolean) {
  return upsertItem(uid, m, on ? { inWatchlist: true, addedAt: now() } : { inWatchlist: false })
}

/**
 * Marcar como visto obriga a avaliar: guarda as três respostas e a nota ponderada.
 * Também serve para rever a avaliação de algo já visto (mantém a data em que foi visto).
 */
export function markWatched(uid: string, m: ItemSnapshot, parts: RatingParts, alreadyWatched = false) {
  return upsertItem(uid, m, {
    watched: true,
    inWatchlist: false,
    rating: scoreOf(parts),
    ratingParts: parts,
    ratingSource: del(),
    ...(alreadyWatched ? {} : { watchedAt: now() })
  })
}

/** Desmarcar como visto apaga também a avaliação: só quem viu pode avaliar. */
export function unmarkWatched(uid: string, m: ItemSnapshot) {
  return upsertItem(uid, m, { watched: false, watchedAt: del(), rating: del(), ratingParts: del(), ratingSource: del() })
}

/** Marca ou desmarca episódios de uma série como vistos (sem regras de avaliação; ver markEpisodes). */
export function setEpisodesSeen(uid: string, m: ItemSnapshot, eps: { season: number; episode: number }[], on: boolean) {
  const seen: Record<string, unknown> = {}
  for (const e of eps) seen[epKey(e.season, e.episode)] = on ? now() : del()
  return upsertItem(uid, m, { seen })
}

/**
 * Regras das séries ao marcar episódios:
 *  - desmarcar um episódio apaga o gosto dele e a avaliação da temporada (só avalia quem viu);
 *  - ver tudo o que já estreou marca a série como vista; desmarcar tira-a dos vistos e a nota ajustada.
 * Quem chama garante antes que uma temporada completada já foi avaliada (rateSeason).
 */
function seriesPatch(item: UserItem | null, show: ShowShape, eps: { season: number; episode: number }[], on: boolean) {
  const seen: Record<string, unknown> = {}
  for (const e of eps) seen[epKey(e.season, e.episode)] = on ? now() : del()
  const patch: Record<string, unknown> = { seen }
  if (on) {
    const after = withEpisodes(item?.seen, eps, true)
    const p = progressOf(show.seasons, show.lastEpisode, after)
    if (p.airedCount > 0 && p.seenCount === p.airedCount && !item?.watched)
      Object.assign(patch, { watched: true, watchedAt: now(), inWatchlist: false })
    return patch
  }
  const likes: Record<string, unknown> = {}
  for (const e of eps) if (item?.epLikes?.[epKey(e.season, e.episode)]) likes[epKey(e.season, e.episode)] = del()
  if (Object.keys(likes).length) patch.epLikes = likes
  const lost = [...new Set(eps.map((e) => seasonKey(e.season)))].filter((k) => item?.seasonRatings?.[k])
  if (lost.length) {
    const remaining = { ...item?.seasonRatings }
    const ratings: Record<string, unknown> = {}
    for (const k of lost) {
      delete remaining[k]
      ratings[k] = del()
    }
    patch.seasonRatings = ratings
    patch.rating = seriesAuto(remaining) ?? del()
  }
  if (item?.watched) Object.assign(patch, { watched: false, watchedAt: del() })
  if (item?.seriesAdjusted != null) {
    patch.seriesAdjusted = del()
    if (!lost.length) patch.rating = seriesAuto(item.seasonRatings) ?? del()
  }
  return patch
}

/** Marca ou desmarca episódios aplicando as regras das séries. */
export function markEpisodes(uid: string, m: ItemSnapshot, item: UserItem | null, show: ShowShape, eps: { season: number; episode: number }[], on: boolean) {
  return upsertItem(uid, m, seriesPatch(item, show, eps, on))
}

/**
 * Avalia uma temporada (as três fases) e, se vier de uma marcação, marca também os episódios pendentes.
 * A nota da série volta a ser a média automática das temporadas.
 */
export function rateSeason(
  uid: string,
  m: ItemSnapshot,
  item: UserItem | null,
  show: ShowShape,
  season: number,
  parts: RatingParts,
  pending: { season: number; episode: number }[] = []
) {
  const score = scoreOf(parts)
  const all = { ...item?.seasonRatings, [seasonKey(season)]: { parts, score } }
  return upsertItem(uid, m, {
    ...(pending.length ? seriesPatch(item, show, pending, true) : {}),
    seasonRatings: { [seasonKey(season)]: { parts, score, ratedAt: now() } },
    rating: seriesAuto(all),
    seriesAdjusted: del(),
    ratingParts: del(),
    ratingSource: del()
  })
}

/** Ajusta a nota da série à mão (null volta à média das temporadas). */
export function adjustSeries(uid: string, m: ItemSnapshot, item: UserItem | null, value: number | null) {
  if (value == null) return upsertItem(uid, m, { seriesAdjusted: del(), rating: seriesAuto(item?.seasonRatings) ?? del() })
  const v = Math.round(Math.min(10, Math.max(0, value)) * 10) / 10
  return upsertItem(uid, m, { seriesAdjusted: v, rating: v, ratingSource: del() })
}

/** Gosto ou não gosto rápido num episódio já visto (null tira). */
export function setEpisodeLike(uid: string, m: ItemSnapshot, season: number, episode: number, v: 1 | -1 | null) {
  return upsertItem(uid, m, { epLikes: { [epKey(season, episode)]: v ?? del() } })
}

/* ---------- importar e exportar ---------- */

/** Uma data (ISO) no formato de data guardada (Timestamp do Firestore ou equivalente de teste). */
export const storedDate = (iso: string) => (isDemo() ? { __ts: Date.parse(iso) } : Timestamp.fromDate(new Date(iso)))
export const storedNow = now
export const storedDelete = del

/** Escreve muitos itens de uma vez (importações e restauro), juntando aos dados que já existem. */
export async function writeItems(uid: string, docs: { key: string; data: Record<string, unknown> }[]) {
  if (isDemo()) return demo.upsertMany(docs.map((d) => [d.key, { ...d.data, updatedAt: now() }]))
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(must())
    for (const d of docs.slice(i, i + 400)) batch.set(itemRef(uid, d.key), { ...d.data, updatedAt: serverTimestamp() }, { merge: true })
    await batch.commit()
  }
}

/** Todos os dados do utilizador, para a cópia de segurança. */
export async function readAll(uid: string): Promise<{ items: UserItem[]; lists: (UserList & { entries: ListEntry[] })[] }> {
  if (isDemo())
    return {
      items: demo.items<UserItem>(),
      lists: demo.lists<UserList>().map((l) => ({ ...l, entries: demo.entries<ListEntry>(l.id) }))
    }
  const items = (await getDocs(itemsCol(uid))).docs.map((d) => ({ key: d.id, ...d.data() }) as UserItem)
  const lists = await Promise.all(
    (await getDocs(listsCol(uid))).docs.map(async (d) => ({
      id: d.id,
      name: '',
      description: '',
      count: 0,
      ...d.data(),
      entries: (await getDocs(entriesCol(uid, d.id))).docs.map((e) => ({ key: e.id, ...e.data() }) as ListEntry)
    }))
  )
  return { items, lists: lists as (UserList & { entries: ListEntry[] })[] }
}

export async function createList(uid: string, name: string, description = '', extra: { ordered?: boolean; source?: string } = {}) {
  if (isDemo()) {
    const id = demo.createList(name.trim(), description)
    if (Object.keys(extra).length) demo.updateList(id, extra)
    return id
  }
  const ref = await addDoc(listsCol(uid), { name: name.trim(), description, count: 0, createdAt: serverTimestamp(), ...extra })
  return ref.id
}

/**
 * Junta vários títulos a uma lista de uma vez (ex. uma coleção inteira).
 * Os que já lá estão ficam como estão. Devolve quantos foram acrescentados.
 * As listas ficam em users/{uid}, por isso são sempre privadas.
 */
export async function addManyToList(uid: string, listId: string, items: ItemSnapshot[]) {
  if (isDemo()) {
    const before = demo.entries<ListEntry>(listId).map((e) => e.key)
    let added = 0
    items.forEach((m, order) => {
      const key = itemKey(m.mediaType, m.tmdbId)
      if (before.includes(key)) return
      demo.setInList(listId, key, { ...m, order, addedAt: now() })
      added++
    })
    return added
  }
  const existing = new Set((await getDocs(entriesCol(uid, listId))).docs.map((d) => d.id))
  const fresh = items.map((m, order) => ({ m, order })).filter(({ m }) => !existing.has(itemKey(m.mediaType, m.tmdbId)))
  // Um batch do Firestore aceita até 500 escritas; ficamos bem abaixo.
  for (let i = 0; i < fresh.length; i += 400) {
    const chunk = fresh.slice(i, i + 400)
    const batch = writeBatch(must())
    chunk.forEach(({ m, order }) => batch.set(doc(entriesCol(uid, listId), itemKey(m.mediaType, m.tmdbId)), { ...m, order, addedAt: serverTimestamp() }))
    batch.update(listRef(uid, listId), { count: increment(chunk.length) })
    await batch.commit()
  }
  return fresh.length
}

export async function renameList(uid: string, id: string, name: string, description: string) {
  if (isDemo()) return demo.updateList(id, { name: name.trim(), description })
  return updateDoc(listRef(uid, id), { name: name.trim(), description })
}

export async function deleteList(uid: string, id: string) {
  if (isDemo()) return demo.deleteList(id)
  const entries = await getDocs(entriesCol(uid, id))
  const batch = writeBatch(must())
  entries.forEach((e) => batch.delete(e.ref))
  batch.delete(listRef(uid, id))
  await batch.commit()
}

export async function setInList(uid: string, listId: string, m: ItemSnapshot, on: boolean) {
  const key = itemKey(m.mediaType, m.tmdbId)
  if (isDemo()) return demo.setInList(listId, key, on ? { ...m, addedAt: now() } : null)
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

export async function removeItem(uid: string, key: string) {
  if (isDemo()) return demo.removeItem(key)
  return deleteDoc(itemRef(uid, key))
}

/* ---------- hooks ---------- */

export function useItem(type: MediaType, id: number) {
  const { user } = useAuth()
  const [item, setItem] = useState<UserItem | null>(null)
  useEffect(() => {
    if (!user) return setItem(null)
    if (isDemo()) {
      const read = () => setItem(demo.item<UserItem>(itemKey(type, id)))
      read()
      return demo.subscribe(read)
    }
    if (!db) return setItem(null)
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
    if (!user) return setItems(null)
    if (isDemo()) {
      const read = () => setItems(demo.items<UserItem>())
      read()
      return demo.subscribe(read)
    }
    if (!db) return setItems(null)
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
    if (!user) return setLists(null)
    if (isDemo()) {
      const read = () => setLists(demo.lists<UserList>())
      read()
      return demo.subscribe(read)
    }
    if (!db) return setLists(null)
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
    if (!user) return
    if (isDemo()) {
      const read = () => {
        setList(demo.list<UserList>(id))
        setEntries(demo.entries<ListEntry>(id))
      }
      read()
      return demo.subscribe(read)
    }
    if (!db) return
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
  const sorted = list?.ordered && entries ? [...entries].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)) : entries
  return { list, entries: sorted }
}

/** Ids das listas que contêm um dado conteúdo. */
export function useMembership(type: MediaType, id: number, lists: UserList[] | null) {
  const { user } = useAuth()
  const [ids, setIds] = useState<Set<string>>(new Set())
  const listIds = lists?.map((l) => l.id).join(',') ?? ''
  useEffect(() => {
    if (!user || !lists) return setIds(new Set())
    const key = itemKey(type, id)
    if (isDemo()) {
      const read = () => setIds(demo.listsWith(key))
      read()
      return demo.subscribe(read)
    }
    if (!db) return setIds(new Set())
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
