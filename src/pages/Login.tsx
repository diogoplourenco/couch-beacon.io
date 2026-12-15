import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { authErrorMessage, useAuth } from '../lib/auth'
import { firebaseConfigured } from '../lib/firebase'

export default function Login() {
  const { user, enabled, demoAllowed, loginDemo, loginGoogle, loginEmail, register, resetPassword } = useAuth()
  const [params] = useSearchParams()
  const next = params.get('next') || '/library'
  const nav = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (user) nav(next, { replace: true })
  }, [user, next, nav])

  if (!enabled) return <p className="empty">O login ainda não está configurado (faltam as variáveis do Firebase).</p>

  const demoBox = demoAllowed && (
    <div className="demo-box">
      <strong>Só queres experimentar?</strong>
      <p className="small muted">Entra como utilizador de teste. Tudo funciona, mas os dados ficam guardados apenas neste browser.</p>
      <button className="btn" onClick={loginDemo}>Entrar como utilizador de teste</button>
    </div>
  )

  if (!firebaseConfigured)
    return (
      <div className="auth">
        <h1>Entrar</h1>
        <p className="muted">O login com Google e email ainda não está ligado nesta instalação.</p>
        {demoBox}
      </div>
    )

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ ok: false, text: authErrorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(() => (mode === 'login' ? loginEmail(email, password) : register(name, email, password)))
  }

  return (
    <div className="auth">
      <h1>{mode === 'login' ? 'Entrar' : 'Criar conta'}</h1>
      <button className="btn google" disabled={busy} onClick={() => run(loginGoogle)}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Continuar com Google
      </button>
      <div className="divider"><span>ou com email</span></div>
      <form onSubmit={submit} className="auth-form">
        {mode === 'register' && (
          <label>
            Nome
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        <button className="btn primary" disabled={busy}>{mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
      </form>
      {mode === 'login' && (
        <button
          className="linkish"
          disabled={busy}
          onClick={() =>
            email
              ? run(async () => {
                  await resetPassword(email)
                  setMsg({ ok: true, text: 'Enviámos um email para recuperares a password.' })
                })
              : setMsg({ ok: false, text: 'Escreve primeiro o teu email.' })
          }
        >
          Esqueci-me da password
        </button>
      )}
      {msg && <p className={msg.ok ? 'success' : 'error'}>{msg.text}</p>}
      <p className="muted">
        {mode === 'login' ? 'Ainda não tens conta?' : 'Já tens conta?'}{' '}
        <button className="linkish" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Criar conta' : 'Entrar'}
        </button>
      </p>
      {demoBox}
      <p className="muted small">Sem conta podes explorar e procurar à vontade; a conta só serve para guardares a tua biblioteca.</p>
    </div>
  )
}
