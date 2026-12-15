import { useEffect, useMemo } from 'react'
import type { UserItem } from './library'
import type { MediaMeta } from './tmdb'
import {
  CUSTOM_NAMES,
  GENRES,
  GENRE_ORDER,
  MAX_CLASS_LEVEL,
  USER_TITLES,
  XP,
  classLevelNeeds,
  mapGenre,
  userLevelNeeds,
  type GenreId
} from './classData'
import { useTracking } from './tracking'
import { usePrefs, type ClassEntry } from './prefs'
import { useAuth } from './auth'

/*
 * Classe e níveis do utilizador, calculados a partir do que já viu.
 * Conta filmes vistos e séries com pelo menos um episódio visto (ou marcadas como vistas).
 * Nada disto é guardado, exceto o histórico das classes: muda sozinho quando o top 3 muda.
 */

export interface GenreCount {
  id: GenreId
  count: number
}

export interface HeroClass {
  key: string
  name: string
  archetype: GenreId
  genres: [GenreId, GenreId, GenreId]
}

export interface Progress {
  level: number
  /** Quanto já tem para lá do início do nível atual, e quanto o nível pede ao todo. */
  into: number
  span: number
  /** Quanto falta para o próximo nível (0 no nível máximo). */
  left: number
}

export interface Hero {
  counts: GenreCount[]
  heroClass: HeroClass | null
  classTitles: number
  classLevel: Progress
  xp: number
  userLevel: Progress
  userTitle: string
  nextTitle: [number, string] | null
  watchedTitles: number
}

const isWatched = (i: UserItem) => i.watched || Object.keys(i.seen ?? {}).length > 0

export function classOf(top: GenreId[]): HeroClass | null {
  if (top.length < 3) return null
  const [a, ...rest] = top
  const others = [...rest].sort((x, y) => GENRE_ORDER.indexOf(x) - GENRE_ORDER.indexOf(y)) as [GenreId, GenreId]
  const key = `${a}|${[...others].sort().join(',')}`
  const name = CUSTOM_NAMES[key] ?? `${GENRES[a].archetype} ${GENRES[others[0]].of} e ${GENRES[others[1]].of}`
  return { key, name, archetype: a, genres: [a, others[0], others[1]] }
}

function progress(value: number, needs: (l: number) => number, max = Infinity): Progress {
  let level = 1
  while (level < max && value >= needs(level + 1)) level++
  if (level >= max) return { level, into: 1, span: 1, left: 0 }
  const start = needs(level)
  const next = needs(level + 1)
  return { level, into: value - start, span: next - start, left: next - value }
}

export function computeHero(items: UserItem[], metas: Map<string, MediaMeta>): Hero {
  const watched = items.filter(isWatched)
  const tally = new Map<GenreId, number>()
  const genresOf = new Map<string, Set<GenreId>>()
  let xp = 0
  for (const i of watched) {
    const gs = new Set((i.genres ?? metas.get(i.key)?.genres ?? []).flatMap(mapGenre))
    genresOf.set(i.key, gs)
    gs.forEach((g) => tally.set(g, (tally.get(g) ?? 0) + 1))
    if (i.mediaType === 'movie') xp += XP.movie
    else {
      const eps = Object.keys(i.seen ?? {}).length
      // Série marcada como vista sem episódios registados: conta a série inteira.
      xp += XP.episode * (eps || (i.watched ? i.totalEpisodes ?? metas.get(i.key)?.numberOfEpisodes ?? 1 : 0))
    }
  }
  const counts = [...tally.entries()]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || GENRE_ORDER.indexOf(a.id) - GENRE_ORDER.indexOf(b.id))
  const heroClass = classOf(counts.slice(0, 3).map((c) => c.id))
  const classTitles = heroClass ? watched.filter((i) => heroClass.genres.some((g) => genresOf.get(i.key)?.has(g))).length : 0
  const userLevel = progress(xp, userLevelNeeds)
  const titles = USER_TITLES.filter(([l]) => l <= userLevel.level)
  return {
    counts,
    heroClass,
    classTitles,
    classLevel: progress(classTitles, classLevelNeeds, MAX_CLASS_LEVEL),
    xp,
    userLevel,
    userTitle: titles[titles.length - 1]?.[1] ?? USER_TITLES[0][1],
    nextTitle: USER_TITLES.find(([l]) => l > userLevel.level) ?? null,
    watchedTitles: watched.length
  }
}

/** A classe e os níveis do utilizador com sessão; null enquanto os dados carregam. */
export function useHero(): Hero | null {
  const { items, metas, metasLoading } = useTracking()
  return useMemo(() => (items && !metasLoading ? computeHero(items, metas) : null), [items, metas, metasLoading])
}

/** Junta a classe atual ao histórico quando muda. Vive no topo da app, para não depender de abrir a página. */
export function useClassHistory() {
  const { user } = useAuth()
  const hero = useHero()
  const { prefs, ready, save } = usePrefs()
  const key = hero?.heroClass?.key
  useEffect(() => {
    if (!user || !ready || !hero?.heroClass) return
    const history = prefs.classHistory ?? []
    if (history[history.length - 1]?.key === hero.heroClass.key) return
    const entry: ClassEntry = { key: hero.heroClass.key, name: hero.heroClass.name, since: new Date().toISOString() }
    save({ classHistory: [...history, entry].slice(-50) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, ready, key])
  return prefs.classHistory ?? []
}
