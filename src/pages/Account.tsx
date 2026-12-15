import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useItems, useLists } from '../lib/library'
import { demo as demoStore } from '../lib/demo'
import { useHero } from '../lib/hero'
import { ClassSigil } from './HeroPage'

export default function Account() {
  const { user, loading, logout, demo } = useAuth()
  const items = useItems()
  const lists = useLists()
  const nav = useNavigate()
  const hero = useHero()

  if (loading) return <p className="muted">A carregar…</p>
  if (!user) return <p className="empty"><Link to="/login">Entrar</Link></p>

  const watched = items?.filter((i) => i.watched) ?? []
  const rated = watched.filter((i) => i.rating != null)
  const avg = rated.length ? rated.reduce((s, i) => s + (i.rating ?? 0), 0) / rated.length : null

  return (
    <div className="account">
      <div className="profile">
        {user.photoURL ? <img src={user.photoURL} alt="" className="avatar big" /> : <div className="avatar big">{(user.displayName || user.email || '?')[0].toUpperCase()}</div>}
        <div>
          <h1>{user.displayName || 'Sem nome'}</h1>
          <p className="muted">{user.email}</p>
        </div>
      </div>
      {hero && (
        <Link to="/classe" className="class-mini">
          <ClassSigil hero={hero} size="sm" />
          <span>
            <strong>{hero.heroClass?.name ?? 'Aprendiz'}</strong>
            <span className="muted small">
              {hero.heroClass ? `Nível ${hero.classLevel.level} de classe · ` : ''}Nível {hero.userLevel.level} de espectador · {hero.userTitle}
            </span>
          </span>
        </Link>
      )}
      <div className="stats">
        <div><strong>{items?.filter((i) => i.inWatchlist).length ?? '…'}</strong><span>na Watchlist</span></div>
        <div><strong>{watched.length}</strong><span>vistos</span></div>
        <div><strong>{rated.length}</strong><span>com rating</span></div>
        <div><strong>{avg != null ? avg.toFixed(1) : '–'}</strong><span>rating médio</span></div>
        <div><strong>{lists?.length ?? '…'}</strong><span>listas</span></div>
      </div>
      <Link to="/stats" className="btn">Ver estatísticas e resumo do ano</Link>
      <Link to="/recap" className="btn ghost">Retrospetiva do ano</Link>
      <Link to="/platforms" className="btn ghost">As minhas plataformas</Link>
      <Link to="/data" className="btn ghost">Importar e exportar dados</Link>
      {demo && (
        <button className="btn ghost" onClick={() => demoStore.reset()}>Apagar dados de teste</button>
      )}
      <button className="btn ghost" onClick={async () => { await logout(); nav('/') }}>{demo ? 'Sair do modo de teste' : 'Terminar sessão'}</button>
    </div>
  )
}
