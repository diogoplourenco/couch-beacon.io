import type { EpisodeRef, SeasonSummary } from './tmdb'
import { epKey } from './library'

export interface Progress {
  seenCount: number
  airedCount: number
  /** Próximo episódio a ver, ou null se estás em dia. */
  next: { season: number; episode: number } | null
  caughtUp: boolean
}

const today = () => new Date().toISOString().slice(0, 10)

/** Número de episódios já emitidos por temporada (ignora especiais, temporada 0). */
function airedEpisodes(seasons: SeasonSummary[], last: EpisodeRef | null) {
  const out: { season: number; count: number }[] = []
  for (const s of [...seasons].filter((s) => s.season_number > 0).sort((a, b) => a.season_number - b.season_number)) {
    if (!last) {
      if (s.air_date && s.air_date <= today()) out.push({ season: s.season_number, count: s.episode_count })
      continue
    }
    if (s.season_number < last.season) out.push({ season: s.season_number, count: s.episode_count })
    else if (s.season_number === last.season) out.push({ season: s.season_number, count: last.episode })
  }
  return out.filter((s) => s.count > 0)
}

/**
 * O próximo episódio é o que vem a seguir ao último que marcaste.
 * Se ainda não marcaste nenhum, é o primeiro da série.
 */
export function progressOf(seasons: SeasonSummary[], last: EpisodeRef | null, seen: Record<string, unknown> | undefined): Progress {
  const aired = airedEpisodes(seasons, last)
  const order: { season: number; episode: number }[] = []
  for (const s of aired) for (let e = 1; e <= s.count; e++) order.push({ season: s.season, episode: e })
  const has = (x: { season: number; episode: number }) => Boolean(seen && epKey(x.season, x.episode) in seen)
  let lastSeen = -1
  order.forEach((x, i) => {
    if (has(x)) lastSeen = i
  })
  const next = order[lastSeen + 1] ?? null
  return {
    seenCount: order.filter(has).length,
    airedCount: order.length,
    next,
    caughtUp: order.length > 0 && !next
  }
}

export const epLabel = (season: number, episode: number) => `T${season} E${episode}`
