import { discoverByKeywords, searchKeywordIds, type MediaSummary } from './tmdb'

/**
 * Sagas em destaque: coleções oficiais do TMDB (ids de /collection/{id}).
 * Para acrescentar uma, basta pôr o id aqui.
 */
export const FEATURED_COLLECTIONS: number[] = [
  1241, // Harry Potter
  131635, // The Hunger Games
  119, // The Lord of the Rings
  10, // Star Wars
  86311, // The Avengers
  645, // James Bond
  9485, // Fast & Furious
  87359, // Mission: Impossible
  2344, // The Matrix
  84, // Indiana Jones
  264, // Back to the Future
  295, // Pirates of the Caribbean
  404609, // John Wick
  328, // Jurassic Park
  10194, // Toy Story
  263 // The Dark Knight
]

/**
 * Universos: franquias que o TMDB não junta numa só coleção (ex. Marvel).
 * São montados a partir das palavras-chave do TMDB e incluem filmes e séries.
 */
export interface Universe {
  slug: string
  name: string
  blurb: string
  keyword: string // texto procurado nas palavras-chave do TMDB
}

export const UNIVERSES: Universe[] = [
  { slug: 'mcu', name: 'Marvel Cinematic Universe', blurb: 'Filmes e séries da Marvel Studios, por ordem de estreia.', keyword: 'marvel cinematic universe' },
  { slug: 'dceu', name: 'DC Extended Universe', blurb: 'O universo partilhado da DC no cinema.', keyword: 'dc extended universe' },
  { slug: 'monsterverse', name: 'MonsterVerse', blurb: 'Godzilla, King Kong e companhia.', keyword: 'monsterverse' },
  { slug: 'wizarding-world', name: 'Wizarding World', blurb: 'Harry Potter e Monstros Fantásticos.', keyword: 'wizarding world' }
]

export const universeBySlug = (slug: string) => UNIVERSES.find((u) => u.slug === slug)

/** Universos a que um título pertence, a partir das suas palavras-chave. */
export function universesFor(keywordNames: string[]) {
  const names = keywordNames.map((k) => k.toLowerCase())
  return UNIVERSES.filter((u) => names.some((n) => n.includes(u.keyword)))
}

export function byReleaseDate(a: { date: string }, b: { date: string }) {
  if (!a.date) return 1
  if (!b.date) return -1
  return a.date.localeCompare(b.date)
}

export async function loadUniverse(u: Universe): Promise<MediaSummary[]> {
  const ids = await searchKeywordIds(u.keyword)
  if (!ids.length) return []
  const [movies, shows] = await Promise.all([discoverByKeywords('movie', ids), discoverByKeywords('tv', ids)])
  return [...movies, ...shows].sort(byReleaseDate)
}
