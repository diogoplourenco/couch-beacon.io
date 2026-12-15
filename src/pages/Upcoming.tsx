import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { img } from '../lib/tmdb'
import { fmtDay, useTracking, type TrackEvent } from '../lib/tracking'
import { disablePush, enablePush, pushConfigured, pushEnabledHere } from '../lib/push'
import { usePrefs } from '../lib/prefs'
import ProviderBadges from '../components/ProviderBadges'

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

function PushNotices({ uid }: { uid: string }) {
  const [on, setOn] = useState(() => pushEnabledHere(uid))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const toggle = async () => {
    setBusy(true)
    setErr(null)
    try {
      if (on) await disablePush(uid)
      else await enablePush(uid)
      setOn(!on)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="notice-hint">
      <button className={`btn small ${on ? 'active' : ''}`} disabled={busy} onClick={toggle}>
        {on ? 'Avisos ativos neste dispositivo' : 'Ativar avisos neste dispositivo'}
      </button>
      <span className="small muted">
        {on ? 'Recebes um aviso, mesmo com a app fechada, quando sai um episódio novo, estreia um filme da Watchlist ou um deles chega às tuas plataformas.' : 'Avisos mesmo com a app fechada: episódios novos, estreias e chegadas às tuas plataformas.'}
      </span>
      {err && <p className="error small">{err}</p>}
    </div>
  )
}

function DeviceNotices({ uid, demo }: { uid: string; demo: boolean }) {
  const supported = typeof window !== 'undefined' && 'Notification' in window
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied')
  if (pushConfigured && !demo) return <PushNotices uid={uid} />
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

function OnMyPlatforms() {
  const { items, available } = useTracking()
  const { mine } = usePrefs()
  if (!mine.size)
    return (
      <section>
        <h2>Nas tuas plataformas</h2>
        <p className="muted"><Link to="/platforms">Escolhe as plataformas que subscreves</Link> para saberes quando um título da Watchlist chega a uma delas.</p>
      </section>
    )
  const list = (items ?? []).filter((i) => i.inWatchlist && !i.watched && available?.get(i.key)?.length)
  return (
    <section>
      <h2>Nas tuas plataformas</h2>
      {!available ? (
        <p className="muted">A ver onde está a tua Watchlist…</p>
      ) : list.length ? (
        <ul className="events">
          {list.map((i) => (
            <li key={i.key}>
              <Link to={`/${i.mediaType}/${i.tmdbId}`} className="event">
                {i.posterPath ? <img src={img(i.posterPath, 'w92')!} alt="" loading="lazy" /> : <div className="nostill" />}
                <div>
                  <strong>{i.title}</strong>
                  <span className="muted small">{available.get(i.key)!.map((p) => p.name).join(', ')}</span>
                </div>
                <ProviderBadges providers={available.get(i.key)} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nada da tua Watchlist está agora nas tuas plataformas.</p>
      )}
    </section>
  )
}

export default function Upcoming() {
  const { user, loading, demo } = useAuth()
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
      <p className="muted lead">Estreias dos filmes na tua Watchlist, episódios novos das séries que acompanhas e o que chega às tuas plataformas.</p>
      <DeviceNotices uid={user.uid} demo={Boolean(demo)} />
      {!items || (metasLoading && !events.length) ? (
        <p className="muted">A ver o que há de novo…</p>
      ) : (
        <>
          <section>
            <h2>Novidades</h2>
            {news.length ? <ul className="events">{news.map((e) => <EventRow key={e.id} e={e} />)}</ul> : <p className="muted">Nada de novo nas últimas semanas.</p>}
          </section>
          <OnMyPlatforms />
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
