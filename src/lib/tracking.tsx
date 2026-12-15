import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { epKey, useItems, type UserItem } from './library'
import { epLabel } from './progress'
import { metaMany, type MediaMeta, type Provider } from './tmdb'
import { useAuth } from './auth'
import { onPlatforms } from './availability'
import { usePrefs } from './prefs'

/*
 * Tudo o que depende de metadados do TMDB para os títulos da biblioteca:
 * agenda de estreias, avisos, séries em curso, estatísticas e "O que vejo hoje?".
 * Os metadados ficam em cache no browser, por isso isto é barato depois da primeira visita.
 */

export interface TrackEvent {
  id: string
  item: UserItem
  kind: 'released' | 'new-episode' | 'upcoming' | 'on-platform'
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
  /** Títulos da Watchlist que estão nas plataformas do utilizador (null se não escolheu plataformas). */
  available: Map<string, Provider[]> | null
}

const Ctx = createContext<Tracking>({ items: null, metas: new Map(), metasLoading: false, events: [], unread: [], markAllRead: () => {}, available: null })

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

/*
 * Chegadas às plataformas: guardamos, por título da Watchlist, em que plataformas do utilizador já estava.
 * Na primeira vez só se regista o estado; depois, cada plataforma nova vira um aviso "Chegou à …".
 */
interface Arrival {
  key: string
  pid: number
  name: string
  date: string
}
const baseKey = (uid: string) => `cb.prov.base.${uid}`
const arrivalsKey = (uid: string) => `cb.prov.arrivals.${uid}`

function recordArrivals(uid: string, avail: Map<string, Provider[]>): Arrival[] {
  let base: Record<string, number[]> | null = null
  let arrivals: Arrival[] = []
  try {
    base = JSON.parse(localStorage.getItem(baseKey(uid)) ?? 'null')
    arrivals = JSON.parse(localStorage.getItem(arrivalsKey(uid)) ?? '[]')
  } catch {
    /* recomeça */
  }
  const first = base == null
  const next: Record<string, number[]> = { ...(base ?? {}) }
  const today = iso(Date.now())
  for (const [key, ps] of avail) {
    const before = new Set(next[key] ?? [])
    for (const p of ps) if (!first && key in next && !before.has(p.id)) arrivals.push({ key, pid: p.id, name: p.name, date: today })
    next[key] = [...new Set([...before, ...ps.map((p) => p.id)])]
  }
  const cutoff = iso(Date.now() - 60 * DAY)
  arrivals = arrivals.filter((a) => a.date >= cutoff)
  localStorage.setItem(baseKey(uid), JSON.stringify(next))
  localStorage.setItem(arrivalsKey(uid), JSON.stringify(arrivals))
  return arrivals
}

export const isFollowing = (i: UserItem) => i.mediaType === 'tv' && (i.inWatchlist || i.watched || Object.keys(i.seen ?? {}).length > 0)

function eventsFor(items: UserItem[], metas: Map<string, MediaMeta>, arrivals: Arrival[]): TrackEvent[] {
  const today = iso(Date.now())
  const recentMovie = iso(Date.now() - 30 * DAY)
  const recentEp = iso(Date.now() - 14 * DAY)
  const out: TrackEvent[] = []
  const byKey = new Map(items.map((i) => [i.key, i]))
  for (const a of arrivals) {
    const i = byKey.get(a.key)
    if (i && i.inWatchlist && !i.watched) out.push({ id: `${a.key}:prov:${a.pid}`, item: i, kind: 'on-platform', date: a.date, text: `Chegou à ${a.name}` })
  }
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
  const { user } = useAuth()
  const { mine } = usePrefs()
  const [available, setAvailable] = useState<Map<string, Provider[]> | null>(null)
  const [arrivals, setArrivals] = useState<Arrival[]>([])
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

  // Watchlist nas plataformas do utilizador (avisos de chegada e secção da Agenda).
  const wlKey = items?.filter((i) => i.inWatchlist && !i.watched).map((i) => i.key).sort().join(',') ?? ''
  const mineKey = [...mine].sort().join(',')
  useEffect(() => {
    if (!user || !items || !mine.size) {
      setAvailable(null)
      return
    }
    let alive = true
    const wl = items.filter((i) => i.inWatchlist && !i.watched).map((i) => ({ mediaType: i.mediaType, id: i.tmdbId }))
    onPlatforms(wl, mine).then((m) => {
      if (!alive) return
      setAvailable(m)
      setArrivals(recordArrivals(user.uid, m))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, wlKey, mineKey])

  const events = useMemo(() => (items ? eventsFor(items, metas, arrivals) : []), [items, metas, arrivals])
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

  const value = useMemo(
    () => ({ items, metas, metasLoading, events, unread, markAllRead, available }),
    [items, metas, metasLoading, events, unread, markAllRead, available]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTracking = () => useContext(Ctx)
