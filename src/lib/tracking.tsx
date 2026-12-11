import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { epKey, useItems, type UserItem } from './library'
import { epLabel } from './progress'
import { metaMany, type MediaMeta } from './tmdb'

/*
 * Tudo o que depende de metadados do TMDB para os títulos da biblioteca:
 * agenda de estreias, avisos, séries em curso, estatísticas e "O que vejo hoje?".
 * Os metadados ficam em cache no browser, por isso isto é barato depois da primeira visita.
 */

export interface TrackEvent {
  id: string
  item: UserItem
  kind: 'released' | 'new-episode' | 'upcoming'
  date: string
  text: string
}

interface Tracking {
  items: UserItem[] | null
  metas: Map<string, MediaMeta>
  metasLoading: boolean
  events: TrackEvent[]
  unread: TrackEvent[]
  markAllRead: () => void
}

const Ctx = createContext<Tracking>({ items: null, metas: new Map(), metasLoading: false, events: [], unread: [], markAllRead: () => {} })

const DAY = 86400000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
export const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })

const READ_KEY = 'cb.notif.read'
const NOTIFIED_KEY = 'cb.notif.shown'
const loadSet = (k: string) => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(k) ?? '[]'))
  } catch {
    return new Set<string>()
  }
}
const saveSet = (k: string, s: Set<string>) => localStorage.setItem(k, JSON.stringify([...s].slice(-300)))

export const isFollowing = (i: UserItem) => i.mediaType === 'tv' && (i.inWatchlist || i.watched || Object.keys(i.seen ?? {}).length > 0)

function eventsFor(items: UserItem[], metas: Map<string, MediaMeta>): TrackEvent[] {
  const today = iso(Date.now())
  const recentMovie = iso(Date.now() - 30 * DAY)
  const recentEp = iso(Date.now() - 14 * DAY)
  const out: TrackEvent[] = []
  for (const i of items) {
    const m = metas.get(i.key)
    if (!m) continue
    if (i.mediaType === 'movie' && i.inWatchlist && !i.watched && m.date) {
      if (m.date > today) out.push({ id: `${i.key}:${m.date}`, item: i, kind: 'upcoming', date: m.date, text: 'Estreia' })
      else if (m.date >= recentMovie) out.push({ id: `${i.key}:${m.date}`, item: i, kind: 'released', date: m.date, text: 'Já estreou' })
    }
    if (i.mediaType === 'tv' && isFollowing(i)) {
      const n = m.nextEpisode
      if (n?.airDate && n.airDate >= today)
        out.push({ id: `${i.key}:${epKey(n.season, n.episode)}`, item: i, kind: 'upcoming', date: n.airDate, text: `${epLabel(n.season, n.episode)}${n.episode === 1 ? ' · nova temporada' : ''}` })
      const l = m.lastEpisode
      if (l?.airDate && l.airDate >= recentEp && l.airDate <= today && !(i.seen && epKey(l.season, l.episode) in i.seen))
        out.push({ id: `${i.key}:${epKey(l.season, l.episode)}`, item: i, kind: 'new-episode', date: l.airDate, text: `Novo episódio · ${epLabel(l.season, l.episode)}` })
    }
  }
  return out
}

async function notifyDevice(evts: TrackEvent[]) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !evts.length) return
  const shown = loadSet(NOTIFIED_KEY)
  const fresh = evts.filter((e) => !shown.has(e.id))
  if (!fresh.length) return
  const title = fresh.length === 1 ? fresh[0].item.title : `${fresh.length} novidades na tua biblioteca`
  const body = fresh.length === 1 ? fresh[0].text : fresh.slice(0, 4).map((e) => `${e.item.title}: ${e.text}`).join('\n')
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, icon: 'pwa-192x192.png', tag: 'couch-beacon' })
    else new Notification(title, { body })
    fresh.forEach((e) => shown.add(e.id))
    saveSet(NOTIFIED_KEY, shown)
  } catch {
    /* sem suporte */
  }
}

export function TrackingProvider({ children }: { children: ReactNode }) {
  const items = useItems()
  const [metas, setMetas] = useState<Map<string, MediaMeta>>(new Map())
  const [metasLoading, setMetasLoading] = useState(false)
  const [read, setRead] = useState(() => loadSet(READ_KEY))

  // Só volta a pedir metadados quando a lista de títulos muda.
  const refKey = items?.map((i) => i.key).sort().join(',') ?? ''
  useEffect(() => {
    if (!items?.length) return setMetas(new Map())
    let alive = true
    setMetasLoading(true)
    metaMany(items.map((i) => ({ type: i.mediaType, id: i.tmdbId }))).then((m) => {
      if (!alive) return
      setMetas(m)
      setMetasLoading(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey])

  const events = useMemo(() => (items ? eventsFor(items, metas) : []), [items, metas])
  const unread = useMemo(() => events.filter((e) => e.kind !== 'upcoming' && !read.has(e.id)), [events, read])

  useEffect(() => {
    notifyDevice(unread)
  }, [unread])

  const markAllRead = useCallback(() => {
    const s = new Set(read)
    events.forEach((e) => s.add(e.id))
    saveSet(READ_KEY, s)
    setRead(s)
  }, [events, read])

  const value = useMemo(() => ({ items, metas, metasLoading, events, unread, markAllRead }), [items, metas, metasLoading, events, unread, markAllRead])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTracking = () => useContext(Ctx)
