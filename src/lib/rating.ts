/*
 * Avaliação por fases: três perguntas qualitativas, uma por vertente.
 * Cada resposta vale de 1 a 5 e a nota final (0–10) é a média ponderada.
 */

export type Aspect = 'plot' | 'acting' | 'technical'
export type Level = 1 | 2 | 3 | 4 | 5
export type RatingParts = Record<Aspect, Level>

export const ASPECTS: { id: Aspect; label: string; question: string; hint: string; weight: number }[] = [
  {
    id: 'acting',
    label: 'Atuação',
    question: 'Como foi a atuação?',
    hint: 'Elenco convincente, personagens credíveis, química entre atores.',
    weight: 0.35
  },
  {
    id: 'plot',
    label: 'História',
    question: 'E a história?',
    hint: 'Argumento, ritmo, diálogos e se o final valeu a pena.',
    weight: 0.4
  },
  {
    id: 'technical',
    label: 'Técnica',
    question: 'E a parte técnica?',
    hint: 'Realização, fotografia, som, banda sonora, montagem e efeitos.',
    weight: 0.25
  }
]

export const LEVELS: { value: Level; label: string }[] = [
  { value: 1, label: 'Fraco' },
  { value: 2, label: 'Razoável' },
  { value: 3, label: 'Bom' },
  { value: 4, label: 'Muito bom' },
  { value: 5, label: 'Excelente' }
]

export const levelLabel = (v: number) => LEVELS.find((l) => l.value === v)?.label ?? '–'

/** Fraco = 2, Razoável = 4, Bom = 6, Muito bom = 8, Excelente = 10; depois a média ponderada, com uma casa decimal. */
export function scoreOf(parts: RatingParts): number {
  const total = ASPECTS.reduce((sum, a) => sum + parts[a.id] * 2 * a.weight, 0)
  return Math.round(total * 10) / 10
}

export const fmtScore = (n: number) => n.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
