import { useMemo } from 'react'
import { itemKey, useItems } from './library'
import type { MediaType } from './tmdb'
import { usePrefs, type SavedQuest } from './prefs'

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

/** Quests guardadas na Biblioteca (ficam nas preferências do utilizador). */
export function useSavedQuests() {
  const { prefs, ready, save } = usePrefs()
  const quests = prefs.quests ?? []
  return {
    quests,
    ready,
    has: (key: string) => quests.some((q) => q.key === key),
    add: (q: Omit<SavedQuest, 'addedAt'>) => save({ quests: [{ ...q, addedAt: new Date().toISOString() }, ...quests.filter((x) => x.key !== q.key)] }),
    remove: (key: string) => save({ quests: quests.filter((q) => q.key !== key) }),
    /** Atualiza a cópia dos títulos se a Quest mudou no TMDB (ex.: estreou mais um filme). */
    refresh: (key: string, parts: SavedQuest['parts']) => {
      const cur = quests.find((q) => q.key === key)
      if (!cur || JSON.stringify(cur.parts) === JSON.stringify(parts)) return
      return save({ quests: quests.map((q) => (q.key === key ? { ...q, parts } : q)) })
    }
  }
}

export const questParts = (items: { id: number; mediaType: MediaType; date?: string | null }[]): SavedQuest['parts'] =>
  items.map((m) => ({ id: m.id, mediaType: m.mediaType, date: m.date ?? '' }))
