import { useEffect, useState } from 'react'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { useAuth } from './auth'
import { demo, isDemo } from './demo'
import { db } from './firebase'

/*
 * Preferências do utilizador: as plataformas de streaming que subscreve e o histórico das classes.
 * Com sessão ficam em users/{uid}/settings/prefs (privado, como o resto);
 * sem sessão ficam só neste browser.
 */

export interface Prefs {
  /** Ids das plataformas (TMDB) que o utilizador subscreve. */
  providers: number[]
  /** Mostrar só o que está nas plataformas escolhidas, onde houver esse filtro. */
  onlyMine: boolean
  /** Classes por onde o utilizador já passou, da mais antiga para a atual. */
  classHistory?: ClassEntry[]
  /** Quests (sagas e universos) que o utilizador juntou à Biblioteca. */
  quests?: SavedQuest[]
}

export interface SavedQuest {
  /** `collection:123` ou `universe:mcu` */
  key: string
  name: string
  art: string | null
  /** Cópia dos títulos para mostrar o progresso sem ir ao TMDB; atualiza-se ao abrir a Quest. */
  parts: { id: number; mediaType: 'movie' | 'tv'; date: string }[]
  addedAt: string
}

export interface ClassEntry {
  key: string
  name: string
  since: string
}

const DEFAULTS: Prefs = { providers: [], onlyMine: true }
const LOCAL = 'cb.prefs'
const listeners = new Set<() => void>()

function readLocal(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LOCAL) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

export function usePrefs() {
  const { user } = useAuth()
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setReady(false)
    if (!user) {
      const read = () => {
        setPrefs(readLocal())
        setReady(true)
      }
      read()
      listeners.add(read)
      return () => void listeners.delete(read)
    }
    if (isDemo()) {
      const read = () => {
        setPrefs({ ...DEFAULTS, ...(demo.settings<Partial<Prefs>>() ?? {}) })
        setReady(true)
      }
      read()
      return demo.subscribe(read)
    }
    if (!db) return setReady(true)
    return onSnapshot(doc(db, 'users', user.uid, 'settings', 'prefs'), (s) => {
      setPrefs({ ...DEFAULTS, ...(s.data() as Partial<Prefs> | undefined) })
      setReady(true)
    })
  }, [user])

  const save = async (patch: Partial<Prefs>) => {
    if (!user) {
      localStorage.setItem(LOCAL, JSON.stringify({ ...readLocal(), ...patch }))
      listeners.forEach((l) => l())
      return
    }
    if (isDemo()) return demo.setSettings(patch)
    if (db) await setDoc(doc(db, 'users', user.uid, 'settings', 'prefs'), patch, { merge: true })
  }

  return { prefs, ready, save, mine: new Set(prefs.providers) }
}
