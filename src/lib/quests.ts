import { useMemo } from 'react'
import { itemKey, useItems } from './library'
import type { MediaType } from './tmdb'

/** Chaves (`movie_123`, `tv_45`) dos títulos que o utilizador marcou como vistos. null = sem sessão ou a carregar. */
export function useWatchedKeys(): Set<string> | null {
  const items = useItems()
  return useMemo(() => (items ? new Set(items.filter((i) => i.watched).map((i) => i.key)) : null), [items])
}

export interface QuestProgress {
  done: number
  /** Títulos já estreados: são estes que contam para concluir a Quest. */
  total: number
  /** Ainda por estrear: aparecem mas não contam. */
  upcoming: number
  complete: boolean
}

type Part = { id: number; mediaType: MediaType; date?: string | null }

export function questProgress(parts: Part[], watched: Set<string>): QuestProgress {
  const today = new Date().toISOString().slice(0, 10)
  const released = parts.filter((p) => p.date && p.date <= today)
  const done = released.filter((p) => watched.has(itemKey(p.mediaType, p.id))).length
  return { done, total: released.length, upcoming: parts.length - released.length, complete: released.length > 0 && done === released.length }
}

/** Quantos títulos de uma lista já foram vistos (Side-Quests: só indicação, sem progresso). */
export const seenCount = (entries: { tmdbId: number; mediaType: MediaType }[], watched: Set<string>) =>
  entries.filter((e) => watched.has(itemKey(e.mediaType, e.tmdbId))).length
