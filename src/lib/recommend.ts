import type { UserItem } from './library'
import { ASPECTS, fmtScore, type Aspect, type RatingParts } from './rating'
import { genreNames, recommendationsFor, type Candidate, type MediaMeta } from './tmdb'

/*
 * Sugestões a partir das tuas avaliações.
 *  1. Os títulos que avaliaste melhor servem de ponto de partida; os que avaliaste mal afastam o que se parece com eles.
 *  2. As três vertentes contam: um título em que uma vertente ficou acima do teu costume pesa mais
 *     (se costumas ser exigente com a técnica e deste Excelente à técnica de um filme, isso diz muito).
 *  3. Os géneros que costumas avaliar acima da tua média sobem; os outros descem.
 */

export interface Suggestion {
  media: Candidate
  score: number
  reason: string
}

const ASPECT_PHRASE: Record<Aspect, (t: string) => string> = {
  acting: (t) => `Pela atuação em ${t}`,
  plot: (t) => `Pela história de ${t}`,
  technical: (t) => `Pela parte técnica de ${t}`
}

/** As vertentes de um item: a avaliação do filme, ou a média das temporadas de uma série. */
function partsOf(i: UserItem): Record<Aspect, number> | null {
  if (i.ratingParts) return i.ratingParts
  const seasons = Object.values(i.seasonRatings ?? {}).map((s) => s.parts as RatingParts)
  if (!seasons.length) return null
  const out = { acting: 0, plot: 0, technical: 0 }
  for (const p of seasons) for (const a of ASPECTS) out[a.id] += p[a.id] / seasons.length
  return out
}

export function tasteProfile(items: UserItem[]) {
  const withParts = items.map(partsOf).filter(Boolean) as Record<Aspect, number>[]
  const avg = { acting: 3, plot: 3, technical: 3 }
  if (withParts.length) for (const a of ASPECTS) avg[a.id] = withParts.reduce((s, p) => s + p[a.id], 0) / withParts.length
  return { avg, count: withParts.length }
}

export async function suggestFor(items: UserItem[], metas: Map<string, MediaMeta>, limit = 24): Promise<Suggestion[]> {
  const rated = items.filter((i) => i.rating != null)
  if (!rated.length) return []
  const mean = rated.reduce((s, i) => s + i.rating!, 0) / rated.length
  const { avg } = tasteProfile(rated)
  const genresOf = (i: UserItem) => i.genres ?? metas.get(i.key)?.genres ?? []

  // Afinidade por género: quanto acima (ou abaixo) da tua média costumas avaliar esse género.
  const gSum = new Map<string, number>()
  const gCnt = new Map<string, number>()
  for (const i of rated)
    for (const g of genresOf(i)) {
      gSum.set(g, (gSum.get(g) ?? 0) + (i.rating! - mean))
      gCnt.set(g, (gCnt.get(g) ?? 0) + 1)
    }
  const aff = (g: string) => (gCnt.get(g) ? gSum.get(g)! / gCnt.get(g)! * (gCnt.get(g)! / (gCnt.get(g)! + 2)) : 0)

  // Peso de cada ponto de partida e a razão a mostrar.
  const seedInfo = rated.map((i) => {
    const p = partsOf(i)
    let lift = 0
    let best: { a: Aspect; d: number } | null = null
    if (p)
      for (const a of ASPECTS) {
        const d = p[a.id] - avg[a.id]
        lift += d
        if (p[a.id] >= 4 && (!best || d > best.d)) best = { a: a.id, d }
      }
    const weight = (i.rating! - mean + 1.5) * (1 + 0.12 * lift)
    const reason = best && best.d >= 0.5 ? ASPECT_PHRASE[best.a](i.title) : `Porque deste ${fmtScore(i.rating!)} a ${i.title}`
    return { i, weight, reason }
  })
  const good = seedInfo.filter((s) => s.i.rating! >= Math.max(6, mean - 0.5)).sort((a, b) => b.weight - a.weight).slice(0, 8)
  const bad = seedInfo.filter((s) => s.i.rating! <= Math.min(4.5, mean - 2)).slice(0, 4)

  const owned = new Set(items.map((i) => i.key))
  const cands = new Map<string, { media: Candidate; score: number; top: { w: number; reason: string } }>()
  const [names, ...lists] = await Promise.all([
    genreNames().catch(() => new Map<number, string>()),
    ...[...good, ...bad].map((s) => recommendationsFor(s.i.mediaType, s.i.tmdbId).catch(() => [] as Candidate[]))
  ])
  ;[...good, ...bad].forEach((s, si) => {
    const sign = si < good.length ? 1 : -1
    lists[si].forEach((c, rank) => {
      const key = `${c.mediaType}_${c.id}`
      if (owned.has(key)) return
      const w = sign * Math.max(0.2, s.weight) * (1 - rank / 40)
      const cur = cands.get(key) ?? { media: c, score: 0, top: { w: -Infinity, reason: s.reason } }
      cur.score += w
      if (w > cur.top.w) cur.top = { w, reason: s.reason }
      cands.set(key, cur)
    })
  })

  const out: Suggestion[] = []
  for (const c of cands.values()) {
    if (c.score <= 0) continue
    const gs = c.media.genreIds.map((id) => names.get(id)).filter(Boolean) as string[]
    const g = gs.length ? gs.reduce((s, x) => s + aff(x), 0) / gs.length : 0
    const score = c.score * (1 + 0.2 * g) + 0.05 * ((c.media.voteAverage || 6) - 6)
    out.push({ media: c.media, score, reason: c.top.reason })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit)
}
