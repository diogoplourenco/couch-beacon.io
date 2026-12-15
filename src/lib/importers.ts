import { unzipText } from './unzip'
import type { MediaType } from './tmdb'

/*
 * Lê os ficheiros exportados por outras apps e transforma-os em registos simples.
 * Não fala com o TMDB nem com a base de dados: isso fica para quem chama.
 *
 *  - Letterboxd: o ZIP de Settings › Data › Export (watched, ratings, diary, watchlist e listas).
 *  - IMDb: os CSV de "Your ratings", da Watchlist e de listas.
 *  - Trakt: os JSON de exportação (vistos, avaliações, histórico e watchlist), no formato da API do Trakt.
 *  - Couch Beacon: a cópia de segurança feita nesta app.
 */

export type Source = 'letterboxd' | 'imdb' | 'trakt'

export const SOURCE_LABEL: Record<Source | 'backup', string> = {
  letterboxd: 'Letterboxd',
  imdb: 'IMDb',
  trakt: 'Trakt',
  backup: 'cópia de segurança'
}

export interface TitleRef {
  type?: MediaType
  tmdb?: number
  imdb?: string
  title?: string
  year?: string
}

export interface ImportRecord {
  source: Source
  ref: TitleRef
  /** Data em que foi visto (ISO). Presente quando o registo diz que foi visto. */
  watched?: string | true
  /** Nota de 0 a 10. */
  rating?: number
  ratedAt?: string
  watchlist?: string | true
  /** Episódios vistos (séries do Trakt). */
  episodes?: { season: number; episode: number; at?: string }[]
  /** Nome da lista onde deve entrar, com a posição. */
  list?: string
  order?: number
}

export interface BackupFile {
  app: 'couch-beacon'
  version: number
  exportedAt: string
  items: Record<string, unknown>[]
  lists: (Record<string, unknown> & { entries: Record<string, unknown>[] })[]
}

export interface Parsed {
  records: ImportRecord[]
  backup: BackupFile | null
  /** Ficheiros que não percebemos, para avisar. */
  skipped: string[]
  sources: Set<Source | 'backup'>
}

/* ---------- CSV ---------- */

/** CSV com aspas, vírgulas e quebras de linha dentro de campos. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/** Linhas como objetos, a partir da primeira linha que tem as colunas pedidas. */
function table(rows: string[][], needs: string[], from = 0) {
  const h = rows.findIndex((r, i) => i >= from && needs.every((n) => r.includes(n)))
  if (h < 0) return []
  const head = rows[h]
  const out: Record<string, string>[] = []
  for (const r of rows.slice(h + 1)) {
    if (r.length === 1 && !r[0]) break // linha vazia termina a tabela
    out.push(Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()])))
  }
  return out
}

const isoDay = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : undefined)
const baseName = (path: string) => path.split('/').pop()!.replace(/\.(csv|json)$/i, '')

/* ---------- Letterboxd ---------- */

function letterboxd(path: string, rows: string[][]): ImportRecord[] {
  const name = baseName(path).toLowerCase()
  const src: Source = 'letterboxd'
  const ref = (r: Record<string, string>): TitleRef => ({ type: 'movie', title: r.Name, year: r.Year || undefined })
  const lbRating = (v: string) => (v ? Math.round(Number(v) * 2 * 10) / 10 : undefined)

  if (/(^|\/)lists\//i.test(path)) {
    const meta = table(rows, ['Name', 'URL'])[0]
    const listName = meta?.Name || baseName(path)
    const start = rows.findIndex((r) => r.includes('Position'))
    return table(rows, ['Name', 'Year'], Math.max(0, start)).map((r, i) => ({
      source: src,
      ref: ref(r),
      list: listName,
      order: Number(r.Position) || i + 1
    }))
  }
  const t = table(rows, ['Name', 'Year'])
  switch (name) {
    case 'watched':
      return t.map((r) => ({ source: src, ref: ref(r), watched: isoDay(r.Date) ?? true }))
    case 'diary':
      return t.map((r) => ({ source: src, ref: ref(r), watched: isoDay(r['Watched Date']) ?? isoDay(r.Date) ?? true, rating: lbRating(r.Rating), ratedAt: isoDay(r.Date) }))
    case 'ratings':
      return t.map((r) => ({ source: src, ref: ref(r), watched: true as const, rating: lbRating(r.Rating), ratedAt: isoDay(r.Date) }))
    case 'watchlist':
      return t.map((r) => ({ source: src, ref: ref(r), watchlist: isoDay(r.Date) ?? true }))
    default:
      return [] // reviews, likes, comments, profile…
  }
}

/* ---------- IMDb ---------- */

const imdbType = (t: string): MediaType | null => {
  const s = t.toLowerCase().replace(/\s+/g, '')
  if (s.includes('episode')) return null
  if (s.includes('series') || s === 'tvminiseries') return 'tv'
  if (s.includes('movie') || s === 'short' || s === 'video' || s === 'tvspecial' || s === 'documentary') return 'movie'
  return 'movie'
}

function imdb(path: string, rows: string[][]): ImportRecord[] {
  const t = table(rows, ['Const'])
  const src: Source = 'imdb'
  const name = baseName(path)
  const hasRating = rows.some((r) => r.includes('Your Rating'))
  const isWatchlist = /watchlist/i.test(name)
  const out: ImportRecord[] = []
  t.forEach((r, i) => {
    const type = imdbType(r['Title Type'] ?? '')
    if (!type || !/^tt\d+/.test(r.Const)) return
    const ref: TitleRef = { type, imdb: r.Const, title: r.Title, year: r.Year || undefined }
    if (hasRating && r['Your Rating']) {
      const rated = isoDay(r['Date Rated'])
      out.push({ source: src, ref, watched: rated ?? true, rating: Number(r['Your Rating']), ratedAt: rated })
    } else if (isWatchlist) out.push({ source: src, ref, watchlist: isoDay(r.Created) ?? true })
    else out.push({ source: src, ref, list: name, order: Number(r.Position) || i + 1 })
  })
  return out
}

/* ---------- Trakt ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>

const traktRef = (x: J | undefined, type: MediaType): TitleRef | null =>
  x ? { type, tmdb: x.ids?.tmdb ?? undefined, imdb: x.ids?.imdb ?? undefined, title: x.title, year: x.year ? String(x.year) : undefined } : null

function trakt(path: string, data: unknown): ImportRecord[] {
  if (!Array.isArray(data)) return []
  const name = baseName(path).toLowerCase()
  const src: Source = 'trakt'
  const out: ImportRecord[] = []
  for (const e of data as J[]) {
    if (!e || typeof e !== 'object') continue
    const type: MediaType = e.show || e.type === 'show' || e.type === 'episode' || e.type === 'season' ? 'tv' : 'movie'
    const ref = traktRef(type === 'tv' ? e.show : e.movie, type)
    if (!ref) continue
    // Avaliações: só de filmes e séries inteiras (as de episódios e temporadas não têm equivalente direto).
    if (typeof e.rating === 'number') {
      if (e.type === 'episode' || e.type === 'season' || e.episode || e.season) continue
      out.push({ source: src, ref, rating: e.rating, ratedAt: isoDay(e.rated_at), ...(type === 'movie' ? { watched: isoDay(e.rated_at) ?? true } : {}) })
      continue
    }
    if (name.includes('watchlist') && e.listed_at) {
      out.push({ source: src, ref, watchlist: isoDay(e.listed_at) ?? true })
      continue
    }
    if (e.type === 'episode' && e.episode) {
      out.push({ source: src, ref, episodes: [{ season: e.episode.season, episode: e.episode.number, at: isoDay(e.watched_at) }] })
      continue
    }
    if (type === 'tv' && Array.isArray(e.seasons)) {
      const eps: NonNullable<ImportRecord['episodes']> = []
      for (const s of e.seasons as J[])
        for (const ep of (s.episodes ?? []) as J[]) eps.push({ season: s.number, episode: ep.number, at: isoDay(ep.last_watched_at) })
      if (eps.length) out.push({ source: src, ref, episodes: eps.filter((x) => x.season > 0) })
      continue
    }
    if (type === 'movie' && (e.watched_at || e.last_watched_at || e.plays)) {
      out.push({ source: src, ref, watched: isoDay(e.watched_at ?? e.last_watched_at) ?? true })
    }
  }
  return out
}

/* ---------- entrada ---------- */

function parseText(path: string, text: string, acc: Parsed) {
  const lower = path.toLowerCase()
  if (lower.endsWith('.json')) {
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      acc.skipped.push(path)
      return
    }
    if (data && typeof data === 'object' && (data as J).app === 'couch-beacon') {
      acc.backup = data as BackupFile
      acc.sources.add('backup')
      return
    }
    const recs = trakt(path, data)
    if (recs.length) {
      acc.records.push(...recs)
      acc.sources.add('trakt')
    } else acc.skipped.push(path)
    return
  }
  if (!lower.endsWith('.csv')) return
  const rows = parseCsv(text)
  const head = rows.slice(0, 6).flat()
  let recs: ImportRecord[] = []
  let src: Source | null = null
  if (head.includes('Const')) {
    recs = imdb(path, rows)
    src = 'imdb'
  } else if (head.includes('Letterboxd URI') || (head.includes('Name') && (head.includes('Year') || head.includes('URL')))) {
    recs = letterboxd(path, rows)
    src = 'letterboxd'
  }
  if (src && recs.length) {
    acc.records.push(...recs)
    acc.sources.add(src)
  } else if (!src) acc.skipped.push(path)
}

/** Lê os ficheiros escolhidos (ZIP, CSV ou JSON). */
export async function parseFiles(files: File[]): Promise<Parsed> {
  const acc: Parsed = { records: [], backup: null, skipped: [], sources: new Set() }
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const entries = await unzipText(await f.arrayBuffer())
      for (const [path, text] of Object.entries(entries)) {
        if (path.startsWith('__MACOSX')) continue
        parseText(path, text, acc)
      }
    } else parseText(f.name, await f.text(), acc)
  }
  return acc
}

/** Resumo do que vai ser importado, antes de procurar no TMDB. */
export function summarize(records: ImportRecord[]) {
  const titles = new Set(records.map(refKey))
  return {
    titles: titles.size,
    watched: new Set(records.filter((r) => r.watched).map(refKey)).size,
    ratings: records.filter((r) => r.rating != null).length,
    watchlist: records.filter((r) => r.watchlist).length,
    episodes: records.reduce((n, r) => n + (r.episodes?.length ?? 0), 0),
    lists: new Set(records.filter((r) => r.list).map((r) => r.list)).size
  }
}

/** Chave para juntar registos do mesmo título antes de o encontrar no TMDB. */
export const refKey = (r: ImportRecord) =>
  r.ref.tmdb ? `${r.ref.type}:tmdb:${r.ref.tmdb}` : r.ref.imdb ? `imdb:${r.ref.imdb}` : `${r.ref.type}:${(r.ref.title ?? '').toLowerCase()}:${r.ref.year ?? ''}`
