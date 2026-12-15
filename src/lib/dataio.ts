import {
  addManyToList,
  createList,
  itemKey,
  readAll,
  snapshotOf,
  storedDate,
  storedNow,
  writeItems,
  type ItemSnapshot,
  type UserItem,
  type UserList
} from './library'
import { epKey } from './series'
import { SOURCE_LABEL, refKey, type BackupFile, type ImportRecord, type Parsed, type Source } from './importers'
import { byId, findByImdb, findByTitle, type MediaSummary } from './tmdb'

/*
 * Importar (encontrar cada título no TMDB e juntar à biblioteca) e exportar (cópia de segurança e CSV).
 * Regra da importação: nunca estraga o que já tens. Uma avaliação feita aqui por fases não é substituída
 * por uma nota importada, e um título já visto não volta para a Watchlist.
 */

export interface ImportResult {
  titles: number
  watched: number
  ratings: number
  watchlist: number
  episodes: number
  lists: number
  notFound: string[]
}

const label = (r: ImportRecord) => `${r.ref.title ?? r.ref.imdb ?? r.ref.tmdb ?? '?'}${r.ref.year ? ` (${r.ref.year})` : ''}`

async function resolve(r: ImportRecord): Promise<MediaSummary | null> {
  const { ref } = r
  try {
    if (ref.tmdb && ref.type) {
      const hit = await byId(ref.type, ref.tmdb)
      if (hit) return hit
    }
    if (ref.imdb) {
      const hit = await findByImdb(ref.imdb)
      if (hit) return hit
    }
    if (ref.title) return await findByTitle(ref.type ?? 'movie', ref.title, ref.year)
  } catch {
    /* falha de rede: conta como não encontrado */
  }
  return null
}

/** Corre fn sobre todos os elementos com no máximo n pedidos ao mesmo tempo. */
async function pool<T, R>(xs: T[], n: number, fn: (x: T) => Promise<R>, onDone: () => void): Promise<R[]> {
  const out: R[] = new Array(xs.length)
  let i = 0
  const worker = async () => {
    while (i < xs.length) {
      const k = i++
      out[k] = await fn(xs[k])
      onDone()
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, worker))
  return out
}

const latest = (a: string | true | undefined, b: string | true | undefined) =>
  typeof a === 'string' && typeof b === 'string' ? (a > b ? a : b) : typeof a === 'string' ? a : typeof b === 'string' ? b : a ?? b

export async function runImport(
  uid: string,
  parsed: Parsed,
  existing: UserItem[],
  existingLists: UserList[],
  onProgress: (done: number, total: number) => void
): Promise<ImportResult> {
  const result: ImportResult = { titles: 0, watched: 0, ratings: 0, watchlist: 0, episodes: 0, lists: 0, notFound: [] }

  // 1. Encontrar cada título uma só vez.
  const groups = new Map<string, ImportRecord[]>()
  for (const r of parsed.records) groups.set(refKey(r), [...(groups.get(refKey(r)) ?? []), r])
  const keys = [...groups.keys()]
  let done = 0
  onProgress(0, keys.length)
  const found = await pool(keys, 6, (k) => resolve(groups.get(k)![0]), () => onProgress(++done, keys.length))

  // 2. Juntar tudo o que diz respeito ao mesmo título do TMDB.
  const merged = new Map<string, { media: MediaSummary; recs: ImportRecord[] }>()
  keys.forEach((k, i) => {
    const media = found[i]
    if (!media) return void result.notFound.push(label(groups.get(k)![0]))
    const key = itemKey(media.mediaType, media.id)
    const cur = merged.get(key) ?? { media, recs: [] }
    cur.recs.push(...groups.get(k)!)
    merged.set(key, cur)
  })

  // 3. Construir as alterações sem estragar o que já existe.
  const have = new Map(existing.map((i) => [i.key, i]))
  const docs: { key: string; data: Record<string, unknown> }[] = []
  for (const [key, { media, recs }] of merged) {
    const old = have.get(key)
    const data: Record<string, unknown> = { ...snapshotOf(media) }
    const watched = recs.reduce<string | true | undefined>((a, r) => latest(a, r.watched), undefined)
    const rated = recs.filter((r) => r.rating != null).sort((a, b) => (b.ratedAt ?? '').localeCompare(a.ratedAt ?? ''))[0]
    const wl = recs.reduce<string | true | undefined>((a, r) => latest(a, r.watchlist), undefined)
    const eps = recs.flatMap((r) => r.episodes ?? [])
    let changed = false

    if (watched && media.mediaType === 'movie' && !old?.watched) {
      Object.assign(data, { watched: true, inWatchlist: false, watchedAt: typeof watched === 'string' ? storedDate(watched) : storedNow() })
      result.watched++
      changed = true
    }
    if (rated && old?.rating == null && rated.rating! > 0) {
      const v = Math.round(Math.min(10, rated.rating!) * 10) / 10
      Object.assign(data, { rating: v, ratingSource: rated.source }, media.mediaType === 'tv' ? { seriesAdjusted: v } : {})
      result.ratings++
      changed = true
    }
    if (wl && !watched && !old?.watched && !old?.inWatchlist) {
      Object.assign(data, { inWatchlist: true, addedAt: typeof wl === 'string' ? storedDate(wl) : storedNow() })
      result.watchlist++
      changed = true
    }
    if (eps.length && media.mediaType === 'tv') {
      const seen: Record<string, unknown> = {}
      for (const e of eps) {
        const k = epKey(e.season, e.episode)
        if (old?.seen && k in old.seen) continue
        seen[k] = e.at ? storedDate(e.at) : storedNow()
      }
      if (Object.keys(seen).length) {
        data.seen = seen
        result.episodes += Object.keys(seen).length
        changed = true
      }
    }
    if (changed) docs.push({ key, data })
  }
  await writeItems(uid, docs)
  result.titles = docs.length

  // 4. Listas: junta a uma lista com o mesmo nome, ou cria uma nova (sempre privada).
  const byList = new Map<string, { source: Source; items: { order: number; snap: ItemSnapshot }[] }>()
  for (const { media, recs } of merged.values())
    for (const r of recs)
      if (r.list) {
        const l = byList.get(r.list) ?? { source: r.source, items: [] }
        l.items.push({ order: r.order ?? 0, snap: snapshotOf(media) })
        byList.set(r.list, l)
      }
  for (const [name, l] of byList) {
    const same = existingLists.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())
    const id = same?.id ?? (await createList(uid, name, `Importada do ${SOURCE_LABEL[l.source]}.`, { ordered: true, source: `import:${l.source}` }))
    await addManyToList(uid, id, l.items.sort((a, b) => a.order - b.order).map((x) => x.snap))
    result.lists++
  }
  return result
}

/* ---------- cópia de segurança ---------- */

/** Datas guardadas -> { $date: ISO } para caberem em JSON. */
function plain(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plain)
  if (v && typeof v === 'object') {
    const o = v as { toDate?: () => Date }
    if (typeof o.toDate === 'function') return { $date: o.toDate().toISOString() }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
  }
  return v
}

/** { $date } -> data guardada. */
function stored(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stored)
  if (v && typeof v === 'object') {
    const o = v as { $date?: string }
    if (typeof o.$date === 'string') return storedDate(o.$date)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stored(x)]))
  }
  return v
}

export async function makeBackup(uid: string): Promise<BackupFile> {
  const all = await readAll(uid)
  return {
    app: 'couch-beacon',
    version: 1,
    exportedAt: new Date().toISOString(),
    items: all.items.map((i) => plain(i) as Record<string, unknown>),
    lists: all.lists.map((l) => plain(l) as BackupFile['lists'][number])
  }
}

/** Repõe uma cópia de segurança: os itens da cópia prevalecem; as listas juntam-se às que têm o mesmo nome. */
export async function restoreBackup(uid: string, b: BackupFile, existingLists: UserList[]) {
  const docs = b.items
    .filter((i) => typeof i.key === 'string')
    .map(({ key, ...rest }) => ({ key: key as string, data: stored(rest) as Record<string, unknown> }))
  await writeItems(uid, docs)
  let lists = 0
  for (const l of b.lists) {
    const name = String(l.name ?? 'Lista')
    const same = existingLists.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())
    const id =
      same?.id ??
      (await createList(uid, name, String(l.description ?? ''), {
        ...(l.ordered ? { ordered: true } : {}),
        ...(l.source ? { source: String(l.source) } : {})
      }))
    const entries = [...l.entries].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    const snaps = entries.map((e) => {
      const { key: _k, addedAt: _a, order: _o, ...snap } = e
      return snap as unknown as ItemSnapshot
    })
    await addManyToList(uid, id, snaps)
    lists++
  }
  return { items: docs.length, lists }
}

/* ---------- ficheiros ---------- */

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'

const day = (t: unknown) => {
  const d = (t as { toDate?: () => Date } | null)?.toDate?.()
  return d ? d.toISOString().slice(0, 10) : ''
}

/** Filmes vistos no formato que o importador do Letterboxd aceita (com o id do TMDB). */
export function letterboxdWatched(items: UserItem[]) {
  const rows: unknown[][] = [['tmdbID', 'Title', 'Year', 'WatchedDate', 'Rating10']]
  for (const i of items.filter((x) => x.mediaType === 'movie' && x.watched))
    rows.push([i.tmdbId, i.title, i.year, day(i.watchedAt), i.rating != null ? Math.round(i.rating) : ''])
  return toCsv(rows)
}

export function letterboxdWatchlist(items: UserItem[]) {
  const rows: unknown[][] = [['tmdbID', 'Title', 'Year']]
  for (const i of items.filter((x) => x.mediaType === 'movie' && x.inWatchlist && !x.watched)) rows.push([i.tmdbId, i.title, i.year])
  return toCsv(rows)
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
