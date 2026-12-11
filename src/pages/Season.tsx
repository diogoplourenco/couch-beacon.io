import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { IconCheck } from '../components/Icons'
import { useAuth } from '../lib/auth'
import { epKey, setEpisodesSeen, snapshotOf, useItem } from '../lib/library'
import { img, meta, season } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

const today = () => new Date().toISOString().slice(0, 10)

export default function Season() {
  const { id, n } = useParams()
  const tvId = Number(id)
  const num = Number(n)
  const { user } = useAuth()
  const { data, error, loading } = useAsync(() => Promise.all([season(tvId, num), meta('tv', tvId)]), [tvId, num])
  const item = useItem('tv', tvId)
  const [busy, setBusy] = useState(false)

  if (loading) return <p className="muted">A carregar…</p>
  if (error || !data) return <p className="error">{error}</p>
  const [s, show] = data

  const aired = s.episodes.filter((e) => e.air_date && e.air_date <= today())
  const isSeen = (ep: number) => Boolean(item?.seen && epKey(num, ep) in item.seen)
  const allSeen = aired.length > 0 && aired.every((e) => isSeen(e.episode_number))

  const toggle = async (eps: number[], on: boolean) => {
    if (!user) return
    setBusy(true)
    try {
      await setEpisodesSeen(user.uid, snapshotOf(show), eps.map((episode) => ({ season: num, episode })), on)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Link to={`/tv/${tvId}`} className="back">← {show.title}</Link>
      <div className="season-head">
        <h1 className="page-title">{s.name}</h1>
        {user && aired.length > 0 && (
          <button className={`btn small ${allSeen ? 'active' : ''}`} disabled={busy} onClick={() => toggle(aired.map((e) => e.episode_number), !allSeen)}>
            <IconCheck width={16} height={16} /> {allSeen ? 'Temporada vista' : 'Marcar temporada como vista'}
          </button>
        )}
      </div>
      {s.overview && <p className="overview">{s.overview}</p>}
      <ol className="episodes">
        {s.episodes.map((e) => {
          const out = Boolean(e.air_date && e.air_date <= today())
          const seen = isSeen(e.episode_number)
          return (
            <li key={e.id} className={seen ? 'seen' : ''}>
              {e.still_path ? <img src={img(e.still_path, 'w185')!} alt="" loading="lazy" /> : <div className="nostill" />}
              <div>
                <div className="ep-title">
                  <strong>
                    {e.episode_number}. {e.name}
                  </strong>
                  {user && (
                    <button
                      className={`ep-check ${seen ? 'on' : ''}`}
                      disabled={busy || !out}
                      onClick={() => toggle([e.episode_number], !seen)}
                      aria-pressed={seen}
                      title={out ? (seen ? 'Desmarcar' : 'Marcar como visto') : 'Ainda não estreou'}
                    >
                      <IconCheck width={16} height={16} />
                    </button>
                  )}
                </div>
                <div className="muted small">
                  {e.air_date ? new Date(e.air_date + 'T00:00:00').toLocaleDateString('pt-PT') : 'Sem data'}
                  {e.runtime ? ` · ${e.runtime} min` : ''}
                  {!out && ' · por estrear'}
                </div>
                {e.overview && <p className="small">{e.overview}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
