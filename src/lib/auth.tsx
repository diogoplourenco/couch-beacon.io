import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User
} from 'firebase/auth'
import { auth, firebaseConfigured } from './firebase'

interface AuthState {
  user: User | null
  loading: boolean
  enabled: boolean
  loginGoogle: () => Promise<void>
  loginEmail: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  resetPassword: (email: string) => Promise<void>
  logout: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

function need() {
  if (!auth) throw new Error('Login indisponível: Firebase não está configurado.')
  return auth
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      setLoading(false)
    })
  }, [])

  const value: AuthState = {
    user,
    loading,
    enabled: firebaseConfigured,
    loginGoogle: async () => {
      await signInWithPopup(need(), new GoogleAuthProvider())
    },
    loginEmail: async (email, password) => {
      await signInWithEmailAndPassword(need(), email, password)
    },
    register: async (name, email, password) => {
      const cred = await createUserWithEmailAndPassword(need(), email, password)
      if (name) {
        await updateProfile(cred.user, { displayName: name })
        setUser({ ...cred.user } as User)
      }
    },
    resetPassword: async (email) => {
      await sendPasswordResetEmail(need(), email)
    },
    logout: async () => {
      await signOut(need())
    }
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fora do AuthProvider')
  return v
}

export function authErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Email ou password incorretos.',
    'auth/invalid-email': 'Email inválido.',
    'auth/user-not-found': 'Não existe conta com esse email.',
    'auth/wrong-password': 'Password incorreta.',
    'auth/email-already-in-use': 'Já existe uma conta com esse email.',
    'auth/weak-password': 'A password deve ter pelo menos 6 caracteres.',
    'auth/popup-closed-by-user': 'Janela do Google fechada antes de terminar.',
    'auth/too-many-requests': 'Demasiadas tentativas. Tenta mais tarde.',
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase (Authentication > Settings > Authorized domains).'
  }
  return map[code] ?? (e as Error)?.message ?? 'Ocorreu um erro.'
}
