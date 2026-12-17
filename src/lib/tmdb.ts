const API = 'https://api.themoviedb.org/3'
const IMG = 'https://image.tmdb.org/t/p'

const token = import.meta.env.VITE_TMDB_READ_TOKEN as string | undefined
const apiKey = import.meta.env.VITE_TMDB_API_KEY as string | undefined
const language = (import.meta.env.VITE_TMDB_LANGUAGE as string) || 'pt-PT'
const region = (import.meta.env.VITE_TMDB_REGION as string) || 'PT'

export const tmdbConfigured = Boolean(token || apiKey)

export type MediaType = 'movie' | 'tv'

export interface MediaSummary {
  id: number
  mediaType: MediaType
  title: string
  posterPath: string | null
  backdropPath: string | null
  year: string
  date: string
  overview: string
  voteAverage: number
}

export interface Genre { id: number; name: string }

export interface SeasonSummary {
  season_number: number
  name: string
  episode_count: number
  air_date: string | null
  poster_path: string | null
}

export interface MediaDetail extends MediaSummary {
  genres: Genre[]
  runtime: number | null
  tagline: string
  status: string
  seasons: SeasonSummary[]
  numberOfSeasons: number | null
  numberOfEpisodes: number | null
  cast: { id: number; name: string; character: string; profile_path: string | null }[]
  trailerKey: string | null
  collection: CollectionRef | null
  keywords: string[]
  recommendations: MediaSummary[]
  providers: WatchProviders | null
  nextEpisode: EpisodeRef | null
  lastEpisode: EpisodeRef | null
}

export interface Provider { id: number; name: string; logoPath: string | null }

export interface WatchProviders {
  link: string
  flatrate: Provider[]
  free: Provider[]
  ads: Provider[]
  rent: Provider[]
  buy: Provider[]
}

export interface EpisodeRef {
  season: number
  episode: number
  name: string
  airDate: string | null
  runtime: number | null
}

/** Dados leves de um título, usados na agenda, estatísticas e sugestões. */
export interface MediaMeta extends MediaSummary {
  genres: string[]
  runtime: number | null // filmes: duração; séries: duração média de um episódio
  numberOfEpisodes: number | null
  status: string
  seasons: SeasonSummary[]
  nextEpisode: EpisodeRef | null
  lastEpisode: EpisodeRef | null
}

export interface CollectionRef {
  id: number
  name: string
  posterPath: string | null
  backdropPath: string | null
}

export interface Collection extends CollectionRef {
  overview: string
  parts: MediaSummary[]
}

export interface Episode {
  id: number
  episode_number: number
  name: string
  overview: string
  air_date: string | null
  still_path: string | null
  runtime: number | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>

async function get<T = Raw>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  if (!tmdbConfigured) throw new Error('TMDB não configurado: define VITE_TMDB_READ_TOKEN ou VITE_TMDB_API_KEY.')
  const url = new URL(API + path)
  url.searchParams.set('language', language)
  if (!token && apiKey) url.searchParams.set('api_key', apiKey)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}`, accept: 'application/json' } : { accept: 'application/json' }
  })
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${res.statusText}`)
  return res.json() as Promise<T>
}

export function img(path: string | null | undefined, size: 'w92' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w342') {
  return path ? `${IMG}/${size}${path}` : null
}

function toSummary(r: Raw, fallbackType?: MediaType): MediaSummary | null {
  const mediaType: MediaType | undefined = r.media_type ?? fallbackType
  if (mediaType !== 'movie' && mediaType !== 'tv') return null
  const date: string = (mediaType === 'movie' ? r.release_date : r.first_air_date) || ''
  return {
    id: r.id,
    mediaType,
    title: (mediaType === 'movie' ? r.title : r.name) || r.original_title || r.original_name || '',
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    year: date.slice(0, 4),
    date,
    overview: r.overview || '',
    voteAverage: r.vote_average ?? 0
  }
}

const list = (rs: Raw[], t?: MediaType) => rs.map((r) => toSummary(r, t)).filter(Boolean) as MediaSummary[]

export async function trending(type: 'all' | MediaType = 'all', window: 'day' | 'week' = 'week') {
  const d = await get<{ results: Raw[] }>(`/trending/${type}/${window}`)
  return list(d.results, type === 'all' ? undefined : type)
}

export async function popular(type: MediaType) {
  const d = await get<{ results: Raw[] }>(`/${type}/popular`, { region })
  return list(d.results, type)
}

export async function search(query: string, page = 1) {
  const d = await get<{ results: Raw[]; total_pages: number }>(`/search/multi`, { query, page, include_adult: 'false' })
  return { results: list(d.results), totalPages: d.total_pages }
}

export async function details(type: MediaType, id: number): Promise<MediaDetail> {
  const r = await get(`/${type}/${id}`, {
    append_to_response: 'credits,videos,keywords,recommendations,similar,watch/providers',
    include_video_language: `${language.slice(0, 2)},en`
  })
  const s = toSummary(r, type)!
  const videos: Raw[] = r.videos?.results ?? []
  const trailer = videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ?? videos.find((v) => v.site === 'YouTube')
  return {
    ...s,
    genres: r.genres ?? [],
    runtime: type === 'movie' ? r.runtime ?? null : r.episode_run_time?.[0] ?? null,
    tagline: r.tagline ?? '',
    status: r.status ?? '',
    seasons: (r.seasons ?? []) as SeasonSummary[],
    numberOfSeasons: r.number_of_seasons ?? null,
    numberOfEpisodes: r.number_of_episodes ?? null,
    cast: (r.credits?.cast ?? []).slice(0, 12),
    trailerKey: trailer?.key ?? null,
    collection: r.belongs_to_collection
      ? {
          id: r.belongs_to_collection.id,
          name: cleanName(r.belongs_to_collection.name ?? ''),
          posterPath: r.belongs_to_collection.poster_path ?? null,
          backdropPath: r.belongs_to_collection.backdrop_path ?? null
        }
      : null,
    keywords: ((r.keywords?.keywords ?? r.keywords?.results ?? []) as Raw[]).map((k) => k.name as string),
    // Recomendações do TMDB; se não houver, cai para títulos semelhantes.
    recommendations: (() => {
      const rec = list(r.recommendations?.results ?? [], type)
      return (rec.length ? rec : list(r.similar?.results ?? [], type)).slice(0, 18)
    })(),
    providers: toProviders(r['watch/providers']?.results?.[region]),
    nextEpisode: toEpisodeRef(r.next_episode_to_air),
    lastEpisode: toEpisodeRef(r.last_episode_to_air)
  }
}

function toProviders(p: Raw | undefined): WatchProviders | null {
  if (!p) return null
  const map = (xs: Raw[] | undefined) =>
    (xs ?? [])
      .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
      .map((x) => ({ id: x.provider_id as number, name: x.provider_name as string, logoPath: (x.logo_path as string) ?? null }))
  return { link: p.link ?? '', flatrate: map(p.flatrate), free: map(p.free), ads: map(p.ads), rent: map(p.rent), buy: map(p.buy) }
}

function toEpisodeRef(e: Raw | null | undefined): EpisodeRef | null {
  if (!e) return null
  return { season: e.season_number, episode: e.episode_number, name: e.name ?? '', airDate: e.air_date || null, runtime: e.runtime ?? null }
}

/* ---------- metadados com cache ---------- */

const META_TTL = 12 * 60 * 60 * 1000
const inflight = new Map<string, Promise<MediaMeta>>()

function toMeta(r: Raw, type: MediaType): MediaMeta {
  return {
    ...toSummary(r, type)!,
    genres: ((r.genres ?? []) as Raw[]).map((g) => g.name as string),
    runtime: type === 'movie' ? r.runtime || null : r.episode_run_time?.[0] || r.last_episode_to_air?.runtime || null,
    numberOfEpisodes: r.number_of_episodes ?? null,
    status: r.status ?? '',
    seasons: (r.seasons ?? []) as SeasonSummary[],
    nextEpisode: toEpisodeRef(r.next_episode_to_air),
    lastEpisode: toEpisodeRef(r.last_episode_to_air)
  }
}

/** Metadados de um título, guardados no browser durante 12 horas. */
export function meta(type: MediaType, id: number): Promise<MediaMeta> {
  const key = `cb.meta.${language}.${type}_${id}`
  try {
    const hit = JSON.parse(localStorage.getItem(key) ?? 'null') as { t: number; v: MediaMeta } | null
    if (hit && Date.now() - hit.t < META_TTL) return Promise.resolve(hit.v)
  } catch {
    /* cache inválida */
  }
  let p = inflight.get(key)
  if (!p) {
    p = get(`/${type}/${id}`)
      .then((r) => {
        const v = toMeta(r, type)
        try {
          localStorage.setItem(key, JSON.stringify({ t: Date.now(), v }))
        } catch {
          /* armazenamento cheio */
        }
        return v
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

/** Vários metadados de uma vez, com no máximo 6 pedidos em paralelo. Os que falham ficam de fora. */
export async function metaMany(refs: { type: MediaType; id: number }[]) {
  const out = new Map<string, MediaMeta>()
  let i = 0
  const worker = async () => {
    while (i < refs.length) {
      const r = refs[i++]
      try {
        out.set(`${r.type}_${r.id}`, await meta(r.type, r.id))
      } catch {
        /* ignora */
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  return out
}

export async function season(tvId: number, seasonNumber: number) {
  const r = await get(`/tv/${tvId}/season/${seasonNumber}`)
  return { name: r.name as string, overview: r.overview as string, episodes: (r.episodes ?? []) as Episode[] }
}

/* ---------- coleções ---------- */

/** Tira o sufixo "- Coleção" / "Collection" do nome que o TMDB devolve. */
const cleanName = (n: string) => n.replace(/\s*[-–]\s*Cole[cç][aã]o$|\s+Collection$|\s*\(Cole[cç][aã]o\)$/i, '')

const toRef = (r: Raw): CollectionRef => ({
  id: r.id,
  name: cleanName(r.name ?? ''),
  posterPath: r.poster_path ?? null,
  backdropPath: r.backdrop_path ?? null
})

export async function collection(id: number): Promise<Collection> {
  const r = await get(`/collection/${id}`)
  const parts = list(r.parts ?? [], 'movie').sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  return { ...toRef(r), overview: r.overview ?? '', parts }
}

export async function collectionRef(id: number): Promise<CollectionRef | null> {
  try {
    return toRef(await get(`/collection/${id}`))
  } catch {
    return null
  }
}

export async function searchCollections(query: string) {
  const d = await get<{ results: Raw[] }>(`/search/collection`, { query })
  return d.results.map(toRef)
}

/** Ids das palavras-chave do TMDB cujo nome contém o termo. */
export async function searchKeywordIds(term: string) {
  const d = await get<{ results: Raw[] }>(`/search/keyword`, { query: term })
  const t = term.toLowerCase()
  return d.results.filter((k) => String(k.name).toLowerCase().includes(t)).map((k) => k.id as number)
}

/** Todos os títulos com uma das palavras-chave, por ordem de estreia (até 5 páginas). */
export async function discoverByKeywords(type: MediaType, keywordIds: number[], maxPages = 5) {
  const sort = type === 'movie' ? 'primary_release_date.asc' : 'first_air_date.asc'
  const out: MediaSummary[] = []
  for (let page = 1; page <= maxPages; page++) {
    const d = await get<{ results: Raw[]; total_pages: number }>(`/discover/${type}`, {
      with_keywords: keywordIds.join('|'),
      sort_by: sort,
      include_adult: 'false',
      page
    })
    out.push(...list(d.results, type))
    if (page >= d.total_pages) break
  }
  return out
}

/* ---------- pessoas ---------- */

export interface Credit extends MediaSummary {
  roles: string[] // personagens (elenco) ou funções (equipa)
  episodes: number | null // séries: número de episódios em que participou
}

export interface Person {
  id: number
  name: string
  profilePath: string | null
  biography: string
  birthday: string | null
  deathday: string | null
  placeOfBirth: string | null
  knownFor: string
  cast: Credit[]
  crew: Credit[]
}

/** Junta os créditos do mesmo título (ex. várias funções) e ordena do mais recente para o mais antigo. */
function mergeCredits(rs: Raw[], role: (r: Raw) => string): Credit[] {
  const byKey = new Map<string, Credit>()
  for (const r of rs) {
    const s = toSummary(r)
    if (!s) continue
    const key = `${s.mediaType}-${s.id}`
    const c = byKey.get(key) ?? { ...s, roles: [], episodes: null }
    const rl = role(r)?.trim()
    if (rl && !c.roles.includes(rl)) c.roles.push(rl)
    if (r.episode_count) c.episodes = Math.max(c.episodes ?? 0, r.episode_count)
    byKey.set(key, c)
  }
  return [...byKey.values()].sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'))
}

export async function person(id: number): Promise<Person> {
  const r = await get(`/person/${id}`, { append_to_response: 'combined_credits' })
  let biography: string = r.biography ?? ''
  if (!biography && !language.startsWith('en')) {
    // Muitas biografias só existem em inglês.
    try {
      const en = await get(`/person/${id}`, { language: 'en-US' })
      biography = en.biography ?? ''
    } catch {
      /* sem biografia */
    }
  }
  return {
    id: r.id,
    name: r.name,
    profilePath: r.profile_path ?? null,
    biography,
    birthday: r.birthday ?? null,
    deathday: r.deathday ?? null,
    placeOfBirth: r.place_of_birth ?? null,
    knownFor: r.known_for_department ?? '',
    cast: mergeCredits(r.combined_credits?.cast ?? [], (c) => c.character),
    crew: mergeCredits(r.combined_credits?.crew ?? [], (c) => c.job)
  }
}

/* ---------- importação: encontrar títulos de outras apps ---------- */

/** Encontra um título pelo id do IMDb (ex. tt0111161). */
export async function findByImdb(imdbId: string): Promise<MediaSummary | null> {
  const r = await get<{ movie_results: Raw[]; tv_results: Raw[] }>(`/find/${imdbId}`, { external_source: 'imdb_id' })
  return list(r.movie_results ?? [], 'movie')[0] ?? list(r.tv_results ?? [], 'tv')[0] ?? null
}

/** Procura um filme ou série pelo título e ano; se o ano não bater, tenta sem ano. */
export async function findByTitle(type: MediaType, title: string, year?: string): Promise<MediaSummary | null> {
  const yearParam = type === 'movie' ? 'primary_release_year' : 'first_air_date_year'
  if (year) {
    const r = await get<{ results: Raw[] }>(`/search/${type}`, { query: title, [yearParam]: year, include_adult: 'false' })
    const hit = list(r.results ?? [], type)[0]
    if (hit) return hit
  }
  const r = await get<{ results: Raw[] }>(`/search/${type}`, { query: title, include_adult: 'false' })
  const rs = list(r.results ?? [], type)
  // Sem ano exato, aceita um ano de diferença (datas de estreia diferem por país).
  return (year ? rs.find((x) => Math.abs(Number(x.year) - Number(year)) <= 1) : rs[0]) ?? null
}

/** Dados mínimos de um título pelo id do TMDB. */
export async function byId(type: MediaType, id: number): Promise<MediaSummary | null> {
  try {
    return await meta(type, id)
  } catch {
    return null
  }
}

/* ---------- plataformas de streaming ---------- */

export const watchRegion = region

export interface ProviderInfo extends Provider {
  priority: number
}

/** Plataformas disponíveis na região (filmes e séries juntos), pela ordem do TMDB. */
export async function providerCatalog(): Promise<ProviderInfo[]> {
  const key = `cb.providers.${region}`
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (c && Date.now() - c.at < 7 * 86400000) return c.list
  } catch {
    /* sem cache */
  }
  const [m, t] = await Promise.all(
    (['movie', 'tv'] as const).map((ty) => get<{ results: Raw[] }>(`/watch/providers/${ty}`, { watch_region: region }))
  )
  const byId = new Map<number, ProviderInfo>()
  for (const p of [...(m.results ?? []), ...(t.results ?? [])]) {
    if (byId.has(p.provider_id)) continue
    byId.set(p.provider_id, {
      id: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path ?? null,
      priority: p.display_priorities?.[region] ?? p.display_priority ?? 999
    })
  }
  const out = [...byId.values()].sort((a, b) => a.priority - b.priority)
  localStorage.setItem(key, JSON.stringify({ at: Date.now(), list: out }))
  return out
}

const PROV_TTL = 12 * 60 * 60 * 1000

/** Onde ver um título na região, guardado no browser durante 12 horas. */
export async function titleProviders(type: MediaType, id: number): Promise<WatchProviders | null> {
  const key = `cb.prov.${region}.${type}_${id}`
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (c && Date.now() - c.at < PROV_TTL) return c.p
  } catch {
    /* sem cache */
  }
  const r = await get(`/${type}/${id}/watch/providers`)
  const p = toProviders(r.results?.[region])
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), p }))
  } catch {
    /* armazenamento cheio */
  }
  return p
}

/** Ids das plataformas onde o título se vê incluído na subscrição (ou grátis). */
export const streamIds = (p: WatchProviders | null) => new Set([...(p?.flatrate ?? []), ...(p?.free ?? []), ...(p?.ads ?? [])].map((x) => x.id))

/** Descobrir títulos que estão nas plataformas indicadas. */
export async function discoverOn(type: MediaType, providerIds: number[], params: Record<string, string | number> = {}) {
  const d = await get<{ results: Raw[] }>(`/discover/${type}`, {
    watch_region: region,
    with_watch_providers: providerIds.join('|'),
    with_watch_monetization_types: 'flatrate|free|ads',
    sort_by: 'popularity.desc',
    include_adult: 'false',
    ...params
  })
  return list(d.results ?? [], type)
}

/* ---------- sugestões ---------- */

export interface Candidate extends MediaSummary {
  genreIds: number[]
}

/** Recomendações do TMDB para um título, com os ids de género (para as sugestões pessoais). */
export async function recommendationsFor(type: MediaType, id: number): Promise<Candidate[]> {
  const key = `cb.recs.${language}.${type}_${id}`
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (c && Date.now() - c.at < 3 * 86400000) return c.list
  } catch {
    /* sem cache */
  }
  const r = await get<{ results: Raw[] }>(`/${type}/${id}/recommendations`)
  const out = (r.results ?? [])
    .map((x) => {
      const s = toSummary(x, type)
      return s ? { ...s, genreIds: (x.genre_ids ?? []) as number[] } : null
    })
    .filter(Boolean) as Candidate[]
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), list: out }))
  } catch {
    /* armazenamento cheio */
  }
  return out
}

/** Nomes dos géneros por id (filmes e séries juntos). */
export async function genreNames(): Promise<Map<number, string>> {
  const key = `cb.genres.${language}`
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (c && Date.now() - c.at < 7 * 86400000) return new Map(c.list)
  } catch {
    /* sem cache */
  }
  const [m, t] = await Promise.all((['movie', 'tv'] as const).map((ty) => get<{ genres: Raw[] }>(`/genre/${ty}/list`)))
  const map = new Map<number, string>()
  for (const g of [...(m.genres ?? []), ...(t.genres ?? [])]) map.set(g.id, g.name)
  localStorage.setItem(key, JSON.stringify({ at: Date.now(), list: [...map] }))
  return map
}

/* ---------- pesquisa com filtros ---------- */

/** Resultado de pesquisa com o que é preciso para filtrar e ordenar no browser. */
export interface SearchHit extends MediaSummary {
  genreIds: number[]
  popularity: number
  voteCount: number
}

const toHit = (r: Raw, t?: MediaType): SearchHit | null => {
  const s = toSummary(r, t)
  return s ? { ...s, genreIds: (r.genre_ids ?? []) as number[], popularity: r.popularity ?? 0, voteCount: r.vote_count ?? 0 } : null
}

/** Pesquisa por texto em várias páginas de uma vez (até `pages`), para os filtros terem por onde escolher. */
export async function searchHits(query: string, pages = 3): Promise<SearchHit[]> {
  const first = await get<{ results: Raw[]; total_pages: number }>(`/search/multi`, { query, page: 1, include_adult: 'false' })
  const more = await Promise.all(
    Array.from({ length: Math.min(pages, first.total_pages ?? 1) - 1 }, (_, i) =>
      get<{ results: Raw[] }>(`/search/multi`, { query, page: i + 2, include_adult: 'false' }).catch(() => ({ results: [] as Raw[] }))
    )
  )
  const seen = new Set<string>()
  return [first, ...more]
    .flatMap((d) => d.results ?? [])
    .map((r) => toHit(r))
    .filter((h): h is SearchHit => !!h && !seen.has(`${h.mediaType}_${h.id}`) && !!seen.add(`${h.mediaType}_${h.id}`))
}

/** Explorar sem texto: uma página do /discover com os parâmetros dados. */
export async function discoverHits(type: MediaType, params: Record<string, string | number>, page = 1) {
  const d = await get<{ results: Raw[]; total_pages: number }>(`/discover/${type}`, { include_adult: 'false', page, ...params })
  return { results: (d.results ?? []).map((r) => toHit(r, type)).filter(Boolean) as SearchHit[], totalPages: d.total_pages ?? 1 }
}
