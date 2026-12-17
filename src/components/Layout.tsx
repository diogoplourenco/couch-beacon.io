import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { tmdbConfigured } from '../lib/tmdb'
import { TrackingProvider, useTracking } from '../lib/tracking'
import { useClassHistory, useHero } from '../lib/hero'
import { useClassAccent } from '../lib/classColor'
import UserBadge from './UserBadge'
import '../search.css'
import { IconBell, IconCompass, IconDice, IconSearch, IconShelf, IconSliders, IconStack, IconUser } from './Icons'

function Bell() {
  const { unread } = useTracking()
  const n = unread.length
  return (
    <NavLink to="/upcoming" className="bell" title={n ? `${n} novidade${n === 1 ? '' : 's'}` : 'Agenda'} aria-label={`Agenda${n ? `, ${n} novidades` : ''}`}>
      <IconBell />
      {n > 0 && <span className="dot">{n > 9 ? '9+' : n}</span>}
    </NavLink>
  )
}

/** Guarda no histórico a classe atual quando muda (não mostra nada). */
function ClassHistory() {
  useClassHistory()
  return null
}

/** Pinta os estandartes da app com a cor da classe (não mostra nada). */
function ClassAccent() {
  const hero = useHero()
  useClassAccent(hero?.heroClass?.genres[2])
  return null
}

export default function Layout() {
  return (
    <TrackingProvider>
      <Shell />
    </TrackingProvider>
  )
}

function Shell() {
  const { user, enabled, demo, logout } = useAuth()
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
          <img src="pwa-64x64.png" alt="" width={30} height={30} />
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
          <button
            type="button"
            className="search-filter-btn"
            title="Filtros e explorar"
            aria-label="Filtros e explorar"
            onClick={() => nav(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search?explorar=1')}
          >
            <IconSliders width={18} height={18} />
          </button>
        </form>
        <nav className="topnav">
          <NavLink to="/" end>Descobrir</NavLink>
          <NavLink to="/search?explorar=1">Explorar</NavLink>
          <NavLink to="/tonight">O que vejo hoje?</NavLink>
          <NavLink to="/collections">Quests</NavLink>
          <NavLink to="/library">Biblioteca</NavLink>
          {user && <Bell />}
          {user ? (
            <NavLink to="/account" className="avatar-link" title={user.email ?? ''} aria-label="Conta">
              <UserBadge user={user} size={32} />
            </NavLink>
          ) : enabled ? (
            <NavLink to="/login" className="btn small">Entrar</NavLink>
          ) : null}
        </nav>
        {user && <span className="bell-mobile"><Bell /></span>}
      </header>
      {user && <ClassHistory />}
      <ClassAccent />

      {!tmdbConfigured && (
        <div className="banner">Falta configurar a chave TMDB (ver README). A app não consegue carregar conteúdos.</div>
      )}

      {demo && (
        <div className="banner demo-banner">
          Modo de teste: estás com o utilizador de teste e os dados ficam só neste browser.{' '}
          <button className="linkish" onClick={logout}>Sair do modo de teste</button>
        </div>
      )}

      <main className="content">
        <Outlet />
      </main>

      <nav className="bottomnav">
        <NavLink to="/" end><IconCompass /><span>Descobrir</span></NavLink>
        <NavLink to="/tonight"><IconDice /><span>Hoje</span></NavLink>
        <NavLink to="/collections"><IconStack /><span>Quests</span></NavLink>
        <NavLink to="/library"><IconShelf /><span>Biblioteca</span></NavLink>
        <NavLink to={user ? '/account' : '/login'}>{user ? <UserBadge user={user} size={22} /> : <IconUser />}<span>{user ? 'Conta' : 'Entrar'}</span></NavLink>
      </nav>

      <footer className="footer">
        Dados de filmes e séries fornecidos por{' '}
        <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a>. Este produto usa a API do TMDB mas
        não é endossado nem certificado pelo TMDB.
      </footer>
    </div>
  )
}
