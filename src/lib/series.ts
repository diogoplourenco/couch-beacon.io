import type { EpisodeRef, SeasonSummary } from './tmdb'

/*
 * Regras das séries que não dependem do Firestore:
 * chaves de episódios e temporadas, e quando uma temporada está completa.
 */

export const epKey = (season: number, episode: number) => `s${season}e${episode}`
export const seasonKey = (season: number) => `s${season}`

export interface ShowShape {
  seasons: SeasonSummary[]
  lastEpisode: EpisodeRef | null
}

export const episodeCount = (show: ShowShape, season: number) => show.seasons.find((s) => s.season_number === season)?.episode_count ?? 0

/** A temporada já estreou toda (o último episódio emitido é o último da temporada ou de uma posterior). */
export function seasonFullyAired(show: ShowShape, season: number) {
  const count = episodeCount(show, season)
  const last = show.lastEpisode
  if (!count || !last || season < 1) return false
  return season < last.season || (season === last.season && last.episode >= count)
}

/** Todos os episódios da temporada estão marcados como vistos. */
export function seasonAllSeen(show: ShowShape, season: number, seen: Record<string, unknown> | undefined) {
  const count = episodeCount(show, season)
  if (!count || !seen) return false
  for (let e = 1; e <= count; e++) if (!(epKey(season, e) in seen)) return false
  return true
}

/** Uma temporada só pode ser avaliada quando estreou toda e a viste toda. */
export const seasonComplete = (show: ShowShape, season: number, seen: Record<string, unknown> | undefined) =>
  seasonFullyAired(show, season) && seasonAllSeen(show, season, seen)

/** Junta (ou tira) episódios a um mapa de vistos, sem tocar no original. */
export function withEpisodes(seen: Record<string, unknown> | undefined, eps: { season: number; episode: number }[], on: boolean) {
  const out: Record<string, unknown> = { ...(seen ?? {}) }
  for (const e of eps) {
    if (on) out[epKey(e.season, e.episode)] = true
    else delete out[epKey(e.season, e.episode)]
  }
  return out
}

/**
 * Temporadas que esta marcação completa e que ainda não têm avaliação.
 * Se houver alguma, a marcação só acontece depois de avaliar.
 */
export function seasonsCompletedBy(
  show: ShowShape,
  seen: Record<string, unknown> | undefined,
  rated: Record<string, unknown> | undefined,
  eps: { season: number; episode: number }[]
) {
  const next = withEpisodes(seen, eps, true)
  return [...new Set(eps.map((e) => e.season))]
    .filter((s) => !rated?.[seasonKey(s)] && seasonComplete(show, s, next))
    .sort((a, b) => a - b)
}
