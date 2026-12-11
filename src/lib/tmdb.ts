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
  const r = await get(`/${type}/${id}`, { append_to_response: 'credits,videos', include_video_language: `${language.slice(0, 2)},en` })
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
    trailerKey: trailer?.key ?? null
  }
}

export async function season(tvId: number, seasonNumber: number) {
  const r = await get(`/tv/${tvId}/season/${seasonNumber}`)
  return { name: r.name as string, overview: r.overview as string, episodes: (r.episodes ?? []) as Episode[] }
}
