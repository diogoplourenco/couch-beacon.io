/*
 * Utilizador de teste: permite experimentar tudo o que precisa de sessão
 * sem Firebase. Os dados ficam só no localStorage deste browser.
 *
 * Para desligar no site: cria a variável de repositório VITE_DEMO_LOGIN=0
 * (GitHub > Settings > Secrets and variables > Actions > Variables) e volta a publicar.
 * Para remover de vez: apaga este ficheiro e os sítios que importam './demo'.
 */

export const DEMO_ALLOWED = import.meta.env.VITE_DEMO_LOGIN !== '0'

const FLAG = 'cb.demo'
const DB = 'cb.demo.db'

export const isDemo = () => DEMO_ALLOWED && localStorage.getItem(FLAG) === '1'
export const setDemo = (on: boolean) => (on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG))

export const demoUser = {
  uid: 'demo',
  displayName: 'Utilizador de teste',
  email: 'teste@couch-beacon.local',
  photoURL: null as string | null
}

/* ---------- valores especiais, equivalentes aos do Firestore ---------- */

const NOW = { __demo: 'now' } as const
const DEL = { __demo: 'delete' } as const
export const demoNow = () => NOW
export const demoDelete = () => DEL

/** Imita um Timestamp do Firestore (só o que a app usa). */
export interface DemoTimestamp {
  toDate: () => Date
  toMillis: () => number
}
const stamp = (ms: number): DemoTimestamp => ({ toDate: () => new Date(ms), toMillis: () => ms })

/* ---------- armazenamento ---------- */

type Doc = Record<string, unknown>
interface Store {
  items: Record<string, Doc>
  lists: Record<string, Doc & { entries: Record<string, Doc> }>
  settings?: Doc
}

const listeners = new Set<() => void>()

function load(): Store {
  try {
    return { items: {}, lists: {}, ...JSON.parse(localStorage.getItem(DB) ?? '{}') }
  } catch {
    return { items: {}, lists: {} }
  }
}

function save(s: Store) {
  localStorage.setItem(DB, JSON.stringify(s))
  listeners.forEach((l) => l())
}

/** Aplica um patch como o setDoc(..., { merge: true }), incluindo mapas aninhados. */
function merge(target: Doc, patch: Doc): Doc {
  const out: Doc = { ...target }
  for (const [k, v] of Object.entries(patch)) {
    if (v === DEL) delete out[k]
    else if (v === NOW) out[k] = { __ts: Date.now() }
    else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = merge((out[k] as Doc) ?? {}, v as Doc)
    else out[k] = v
  }
  return out
}

/** Converte os { __ts } guardados em objetos com toDate(). */
function revive<T>(v: unknown): T {
  if (Array.isArray(v)) return v.map(revive) as T
  if (v && typeof v === 'object') {
    const o = v as Doc
    if (typeof o.__ts === 'number') return stamp(o.__ts) as T
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, revive(x)])) as T
  }
  return v as T
}

const ms = (t: unknown) => (t && typeof t === 'object' && typeof (t as { __ts?: number }).__ts === 'number' ? (t as { __ts: number }).__ts : 0)

export const demo = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    const onStorage = (e: StorageEvent) => e.key === DB && fn()
    window.addEventListener('storage', onStorage) // outros separadores
    return () => {
      listeners.delete(fn)
      window.removeEventListener('storage', onStorage)
    }
  },

  upsertItem(key: string, patch: Doc) {
    const s = load()
    s.items[key] = merge(s.items[key] ?? {}, patch)
    save(s)
  },
  /** Vários itens de uma vez (importações), com uma só escrita no armazenamento. */
  upsertMany(entries: [string, Doc][]) {
    const s = load()
    for (const [key, patch] of entries) s.items[key] = merge(s.items[key] ?? {}, patch)
    save(s)
  },
  removeItem(key: string) {
    const s = load()
    delete s.items[key]
    save(s)
  },
  item<T>(key: string): T | null {
    const d = load().items[key]
    return d ? revive<T>({ key, ...d }) : null
  },
  items<T>(): T[] {
    return Object.entries(load().items)
      .sort((a, b) => ms(b[1].updatedAt) - ms(a[1].updatedAt))
      .map(([key, d]) => revive<T>({ key, ...d }))
  },

  createList(name: string, description: string) {
    const s = load()
    const id = Math.random().toString(36).slice(2, 10)
    s.lists[id] = { name, description, count: 0, createdAt: { __ts: Date.now() }, entries: {} }
    save(s)
    return id
  },
  updateList(id: string, patch: Doc) {
    const s = load()
    if (s.lists[id]) s.lists[id] = { ...s.lists[id], ...patch }
    save(s)
  },
  deleteList(id: string) {
    const s = load()
    delete s.lists[id]
    save(s)
  },
  setInList(id: string, key: string, data: Doc | null) {
    const s = load()
    const l = s.lists[id]
    if (!l) return
    if (data) l.entries[key] = merge({}, data)
    else delete l.entries[key]
    l.count = Object.keys(l.entries).length
    save(s)
  },
  lists<T>(): T[] {
    return Object.entries(load().lists)
      .sort((a, b) => ms(b[1].createdAt) - ms(a[1].createdAt))
      .map(([id, { entries: _e, ...d }]) => revive<T>({ id, ...d }))
  },
  list<T>(id: string): T | null {
    const l = load().lists[id]
    if (!l) return null
    const { entries: _e, ...d } = l
    return revive<T>({ id, ...d })
  },
  entries<T>(id: string): T[] {
    const l = load().lists[id]
    return l
      ? Object.entries(l.entries)
          .sort((a, b) => ms(b[1].addedAt) - ms(a[1].addedAt))
          .map(([key, d]) => revive<T>({ key, ...d }))
      : []
  },
  listsWith(key: string): Set<string> {
    return new Set(Object.entries(load().lists).filter(([, l]) => key in l.entries).map(([id]) => id))
  },

  settings<T>(): T | null {
    const d = load().settings
    return d ? revive<T>(d) : null
  },
  setSettings(patch: Doc) {
    const s = load()
    s.settings = merge(s.settings ?? {}, patch)
    save(s)
  },

  /** Apaga todos os dados de teste deste browser. */
  reset() {
    localStorage.removeItem(DB)
    listeners.forEach((l) => l())
  }
}
