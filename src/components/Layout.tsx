import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { tmdbConfigured } from '../lib/tmdb'
import { IconCompass, IconSearch, IconShelf, IconStack, IconUser } from './Icons'

export default function Layout() {
  const { user, enabled } = useAuth()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const nav = useNavigate()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="favicon.svg" alt="" width={30} height={30} />
          <span>Couch<em>Beacon</em></span>
        </Link>
        <form className="search" onSubmit={submit} role="search">
          <IconSearch className="search-icon" width={18} height={18} />
          <input
            type="search"
            placeholder="Procurar filmes e séries…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Procurar"
          />
        </form>
        <nav className="topnav">
          <NavLink to="/" end>Descobrir</NavLink>
          <NavLink to="/collections">Coleções</NavLink>
          <NavLink to="/library">Biblioteca</NavLink>
          {user ? (
            <NavLink to="/account" className="avatar" title={user.email ?? ''}>
              {user.photoURL ? <img src={user.photoURL} alt="" /> : (user.displayName || user.email || '?')[0].toUpperCase()}
            </NavLink>
          ) : enabled ? (
            <NavLink to="/login" className="btn small">Entrar</NavLink>
          ) : null}
        </nav>
      </header>

      {!tmdbConfigured && (
        <div className="banner">Falta configurar a chave TMDB (ver README). A app não consegue carregar conteúdos.</div>
      )}

      <main className="content">
        <Outlet />
      </main>

      <nav className="bottomnav">
        <NavLink to="/" end><IconCompass /><span>Descobrir</span></NavLink>
        <NavLink to="/search"><IconSearch /><span>Procurar</span></NavLink>
        <NavLink to="/collections"><IconStack /><span>Coleções</span></NavLink>
        <NavLink to="/library"><IconShelf /><span>Biblioteca</span></NavLink>
        <NavLink to={user ? '/account' : '/login'}><IconUser /><span>{user ? 'Conta' : 'Entrar'}</span></NavLink>
      </nav>

      <footer className="footer">
        Dados de filmes e séries fornecidos por{' '}
        <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a>. Este produto usa a API do TMDB mas
        não é endossado nem certificado pelo TMDB.
      </footer>
    </div>
  )
}
