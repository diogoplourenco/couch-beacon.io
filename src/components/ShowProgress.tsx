import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { setEpisodesSeen, snapshotOf, useItem } from '../lib/library'
import { epLabel, progressOf } from '../lib/progress'
import type { MediaDetail } from '../lib/tmdb'

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })

export default function ShowProgress({ show }: { show: MediaDetail }) {
  const { user } = useAuth()
  const item = useItem('tv', show.id)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const p = progressOf(show.seasons, show.lastEpisode, item?.seen)
  if (!p.airedCount) return null
  const pct = Math.round((p.seenCount / p.airedCount) * 100)

  const markNext = async () => {
    if (!p.next) return
    setBusy(true)
    try {
      await setEpisodesSeen(user.uid, snapshotOf(show), [p.next], true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="progress-box">
      <div className="progress-head">
        <span className="label">O teu progresso</span>
        <span className="muted small">
          {p.seenCount} de {p.airedCount} episódios
        </span>
      </div>
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      {p.next ? (
        <div className="next-up">
          <div>
            <span className="muted small">{p.seenCount ? 'Próximo episódio' : 'Começa aqui'}</span>
            <Link to={`/tv/${show.id}/season/${p.next.season}`}>
              <strong>{epLabel(p.next.season, p.next.episode)}</strong>
            </Link>
          </div>
          <button className="btn small" disabled={busy} onClick={markNext}>
            Vi este episódio
          </button>
        </div>
      ) : (
        <p className="next-up done">
          Estás em dia.
          {show.nextEpisode?.airDate && (
            <span className="muted"> {epLabel(show.nextEpisode.season, show.nextEpisode.episode)} estreia a {fmt(show.nextEpisode.airDate)}.</span>
          )}
        </p>
      )}
    </div>
  )
}
