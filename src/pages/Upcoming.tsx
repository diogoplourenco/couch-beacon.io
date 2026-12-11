import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { img } from '../lib/tmdb'
import { fmtDay, useTracking, type TrackEvent } from '../lib/tracking'

function EventRow({ e }: { e: TrackEvent }) {
  const poster = img(e.item.posterPath, 'w92')
  return (
    <li>
      <Link to={`/${e.item.mediaType}/${e.item.tmdbId}`} className="event">
        {poster ? <img src={poster} alt="" loading="lazy" /> : <div className="nostill" />}
        <div>
          <strong>{e.item.title}</strong>
          <span className="muted small">{e.text}</span>
        </div>
        <time dateTime={e.date}>{fmtDay(e.date)}</time>
      </Link>
    </li>
  )
}

function DeviceNotices() {
  const supported = typeof window !== 'undefined' && 'Notification' in window
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied')
  if (!supported) return null
  if (perm === 'granted')
    return <p className="small muted notice-hint">Avisos no dispositivo ativos. Aparecem quando abres a app e há novidades.</p>
  if (perm === 'denied') return <p className="small muted notice-hint">Os avisos estão bloqueados nas definições do browser.</p>
  return (
    <p className="notice-hint">
      <button className="btn small" onClick={async () => setPerm(await Notification.requestPermission())}>Ativar avisos no dispositivo</button>
      <span className="small muted"> Aparecem quando abres a app e há novidades.</span>
    </p>
  )
}

export default function Upcoming() {
  const { user, loading } = useAuth()
  const { items, events, metasLoading, markAllRead } = useTracking()

  // Abrir a agenda marca as novidades como lidas.
  useEffect(() => {
    if (events.length) markAllRead()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.length])

  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>Agenda</h1>
        <p>Entra para veres quando estreiam os filmes da tua Watchlist e os novos episódios das séries que acompanhas.</p>
        <Link className="btn" to="/login?next=/upcoming">Entrar</Link>
      </div>
    )

  const news = events.filter((e) => e.kind !== 'upcoming').sort((a, b) => b.date.localeCompare(a.date))
  const soon = events.filter((e) => e.kind === 'upcoming').sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="agenda">
      <h1 className="page-title">Agenda</h1>
      <p className="muted lead">Estreias dos filmes na tua Watchlist e episódios novos das séries que acompanhas.</p>
      <DeviceNotices />
      {!items || (metasLoading && !events.length) ? (
        <p className="muted">A ver o que há de novo…</p>
      ) : (
        <>
          <section>
            <h2>Novidades</h2>
            {news.length ? <ul className="events">{news.map((e) => <EventRow key={e.id} e={e} />)}</ul> : <p className="muted">Nada de novo nas últimas semanas.</p>}
          </section>
          <section>
            <h2>Em breve</h2>
            {soon.length ? (
              <ul className="events">{soon.map((e) => <EventRow key={e.id} e={e} />)}</ul>
            ) : (
              <p className="muted">Sem estreias marcadas. Adiciona filmes por estrear à Watchlist ou marca episódios das séries que estás a ver.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
