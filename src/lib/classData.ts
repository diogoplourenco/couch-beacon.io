/*
 * Classes do Couch Beacon: tabela de dados, para poderes mudar os nomes à vontade.
 *
 * A classe vem dos três géneros que mais viste. O 1.º define o arquétipo (o substantivo)
 * e os outros dois dão os qualificativos, por isso Terror + Comédia + Drama dá
 * "Necromante do Riso e das Lágrimas". A ordem do 2.º e do 3.º não conta.
 *
 * Para personalizar: muda "archetype", "of" e "lore" de cada género. Se quiseres um nome
 * escrito à mão para uma combinação concreta, junta-o em CUSTOM_NAMES.
 */

export type GenreId =
  | 'acao'
  | 'aventura'
  | 'animacao'
  | 'comedia'
  | 'crime'
  | 'documentario'
  | 'drama'
  | 'familia'
  | 'fantasia'
  | 'historia'
  | 'terror'
  | 'musica'
  | 'misterio'
  | 'romance'
  | 'scifi'
  | 'thriller'
  | 'guerra'
  | 'faroeste'

export interface GenreClass {
  /** Nome do género como aparece na app. */
  label: string
  /** Arquétipo quando este é o género n.º 1. */
  archetype: string
  /** Qualificativo quando é o 2.º ou o 3.º ("do Riso"). */
  of: string
  /** Uma linha sobre o arquétipo. */
  lore: string
}

/** A ordem desta tabela também desempata géneros com o mesmo número de títulos. */
export const GENRES: Record<GenreId, GenreClass> = {
  drama: { label: 'Drama', archetype: 'Oráculo', of: 'das Lágrimas', lore: 'Lê as pessoas como quem lê o futuro e não tem medo de um final triste.' },
  comedia: { label: 'Comédia', archetype: 'Bardo', of: 'do Riso', lore: 'Desarma qualquer inimigo com uma boa piada.' },
  acao: { label: 'Ação', archetype: 'Guerreiro', of: 'do Estrondo', lore: 'Prefere uma explosão a uma explicação.' },
  thriller: { label: 'Thriller', archetype: 'Caçador', of: 'da Tensão', lore: 'Vive na ponta da cadeira, sempre um passo atrás do perigo.' },
  aventura: { label: 'Aventura', archetype: 'Explorador', of: 'dos Mapas Perdidos', lore: 'Não há mapa que chegue para onde quer ir.' },
  crime: { label: 'Crime', archetype: 'Ladino', of: 'do Submundo', lore: 'Conhece todos os golpes, mesmo os que ainda não foram dados.' },
  scifi: { label: 'Ficção científica', archetype: 'Artífice', of: 'das Estrelas', lore: 'Confia mais numa nave espacial do que num cavalo.' },
  fantasia: { label: 'Fantasia', archetype: 'Feiticeiro', of: 'dos Reinos Encantados', lore: 'Fala com dragões e sabe o nome de todas as luas.' },
  terror: { label: 'Terror', archetype: 'Necromante', of: 'do Medo', lore: 'Vê no escuro e dorme de luz apagada.' },
  misterio: { label: 'Mistério', archetype: 'Vidente', of: 'dos Enigmas', lore: 'Descobre o culpado antes do intervalo.' },
  romance: { label: 'Romance', archetype: 'Encantador', of: 'do Coração', lore: 'Acredita no amor à primeira cena.' },
  animacao: { label: 'Animação', archetype: 'Ilusionista', of: 'dos Traços Vivos', lore: 'Dá vida ao que outros só desenham.' },
  familia: { label: 'Família', archetype: 'Guardião', of: 'do Lar', lore: 'Escolhe o filme que agrada a todos no sofá.' },
  documentario: { label: 'Documentário', archetype: 'Cronista', of: 'da Verdade', lore: 'Quer saber como foi, não como podia ter sido.' },
  historia: { label: 'História', archetype: 'Sábio', of: 'das Eras', lore: 'Já viveu mil épocas sem sair de casa.' },
  guerra: { label: 'Guerra', archetype: 'Paladino', of: 'das Trincheiras', lore: 'Aguenta as batalhas mais longas até ao último soldado.' },
  musica: { label: 'Música', archetype: 'Menestrel', of: 'da Melodia', lore: 'Sai de cada filme a cantarolar a banda sonora.' },
  faroeste: { label: 'Faroeste', archetype: 'Pistoleiro', of: 'da Fronteira', lore: 'Dispara primeiro e pergunta ao pôr do sol.' }
}

export const GENRE_ORDER = Object.keys(GENRES) as GenreId[]

/**
 * Nomes escritos à mão para combinações concretas (opcional).
 * Chave: o género n.º 1, uma barra e os outros dois por ordem alfabética, ex. 'terror|comedia,drama'.
 */
export const CUSTOM_NAMES: Record<string, string> = {}

/* ---------- géneros do TMDB -> géneros da tabela ---------- */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

/**
 * Nomes dos géneros do TMDB (pt-PT, pt-BR e inglês). Os géneros combinados das séries,
 * como "Action & Adventure", contam para os dois géneros de filme.
 */
const ALIASES: Record<string, GenreId[]> = {
  acao: ['acao'],
  action: ['acao'],
  aventura: ['aventura'],
  adventure: ['aventura'],
  animacao: ['animacao'],
  animation: ['animacao'],
  comedia: ['comedia'],
  comedy: ['comedia'],
  crime: ['crime'],
  documentario: ['documentario'],
  documentary: ['documentario'],
  drama: ['drama'],
  familia: ['familia'],
  family: ['familia'],
  fantasia: ['fantasia'],
  fantasy: ['fantasia'],
  historia: ['historia'],
  history: ['historia'],
  terror: ['terror'],
  horror: ['terror'],
  musica: ['musica'],
  music: ['musica'],
  musical: ['musica'],
  misterio: ['misterio'],
  mystery: ['misterio'],
  romance: ['romance'],
  'ficcao cientifica': ['scifi'],
  'science fiction': ['scifi'],
  'sci-fi': ['scifi'],
  thriller: ['thriller'],
  suspense: ['thriller'],
  guerra: ['guerra'],
  war: ['guerra'],
  faroeste: ['faroeste'],
  western: ['faroeste'],
  // Só das séries.
  kids: ['familia'],
  infantil: ['familia'],
  criancas: ['familia'],
  news: ['documentario'],
  noticias: ['documentario'],
  reality: ['documentario'],
  'reality show': ['documentario'],
  soap: ['drama'],
  novela: ['drama'],
  telenovela: ['drama'],
  talk: ['comedia'],
  'talk show': ['comedia'],
  politics: ['guerra'],
  politica: ['guerra'],
  'war & politics': ['guerra'],
  'guerra e politica': ['guerra'],
  'guerra & politica': ['guerra']
}

/** Converte um nome de género do TMDB nos géneros da tabela (vazio se não contar, ex. "Cinema TV"). */
export function mapGenre(name: string): GenreId[] {
  const n = norm(name)
  if (ALIASES[n]) return ALIASES[n]
  // Géneros combinados ("Sci-Fi & Fantasy", "Ação e Aventura"): cada parte conta.
  const parts = n.split(/\s*(?:&|\be\b|\band\b|\/)\s*/).filter(Boolean)
  if (parts.length > 1) return [...new Set(parts.flatMap((p) => (p === 'sci-fi' ? ['scifi' as GenreId] : ALIASES[p] ?? [])))]
  return []
}

/* ---------- níveis ---------- */

export const MAX_CLASS_LEVEL = 20

/** Títulos dos três géneros precisos para chegar a cada nível de classe (1, 3, 6, 10…: cada nível pede mais um do que o anterior). */
export const classLevelNeeds = (level: number) => (level * (level - 1)) / 2

/** Experiência por título visto, para o nível de utilizador. */
export const XP = { movie: 10, episode: 2 }

/** Experiência precisa para chegar a cada nível de utilizador (sem limite). */
export const userLevelNeeds = (level: number) => 25 * level * (level - 1)

/** Títulos honoríficos do nível de utilizador: a partir do nível indicado. */
export const USER_TITLES: [number, string][] = [
  [1, 'Espectador de Passagem'],
  [3, 'Habitué do Sofá'],
  [5, 'Cinéfilo'],
  [8, 'Maratonista'],
  [12, 'Crítico de Bancada'],
  [16, 'Senhor das Pipocas'],
  [20, 'Lenda do Sofá'],
  [30, 'Oráculo do Ecrã'],
  [50, 'Imortal da Sétima Arte']
]
