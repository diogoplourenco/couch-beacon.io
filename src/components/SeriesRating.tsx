import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { adjustSeries, snapshotOf, useItem } from '../lib/library'
import { progressOf } from '../lib/progress'
import { fmtScore, seriesAuto } from '../lib/rating'
import { seasonComplete, seasonKey } from '../lib/series'
import type { MediaDetail } from '../lib/tmdb'
import { SOURCE_LABEL } from '../lib/importers'

/**
 * Avaliação de uma série: a nota é a média das temporadas avaliadas.
 * Quando tiveres visto tudo o que já estreou, podes ajustá-la à mão.
 */
export default function SeriesRating({ show }: { show: MediaDetail }) {
  const { user } = useAuth()
  const item = useItem('tv', show.id)
  const [editing, setEditing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null

  const ratings = item?.seasonRatings ?? {}
  const seasons = show.seasons.filter((s) => s.season_number > 0).sort((a, b) => a.season_number - b.season_number)
  const rated = seasons.filter((s) => ratings[seasonKey(s.season_number)])
  const toRate = seasons.filter((s) => !ratings[seasonKey(s.season_number)] && seasonComplete(show, s.season_number, item?.seen))
  const auto = seriesAuto(ratings)
  const adjusted = item?.seriesAdjusted
  const prog = progressOf(show.seasons, show.lastEpisode, item?.seen)
  // Ajustar só quando viste tudo o que já estreou.
  const caughtUp = prog.airedCount > 0 && prog.seenCount === prog.airedCount
  const score = adjusted ?? auto

  const save = async (v: number | null) => {
    setBusy(true)
    try {
      await adjustSeries(user.uid, snapshotOf(show), item, v)
      setEditing(null)
    } finally {
      setBusy(false)
    }
  }
  const step = (d: number) => setEditing((v) => Math.round(Math.min(10, Math.max(1, (v ?? 0) + d)) * 10) / 10)

  return (
    <div className="rating-box series-rating">
      <span className="label">A tua avaliação da série</span>
      {score != null ? (
        <>
          <span className="rating-value">{fmtScore(score)}<span className="muted">/10</span></span>
          <span className="muted small">
            {item?.ratingSource && adjusted != null
              ? `Importada do ${SOURCE_LABEL[item.ratingSource as keyof typeof SOURCE_LABEL] ?? item.ratingSource}.`
              : adjusted != null
              ? `Ajustada por ti (a média das temporadas é ${auto != null ? fmtScore(auto) : '–'}).`
              : `Média de ${rated.length} temporada${rated.length === 1 ? '' : 's'}.`}
          </span>
        </>
      ) : (
        <span className="muted small">Avalias cada temporada quando a acabares de ver. A nota da série é a média das temporadas.</span>
      )}

      {rated.length > 0 && (
        <ul className="season-scores">
          {rated.map((s) => (
            <li key={s.season_number}>
              <Link to={`/tv/${show.id}/season/${s.season_number}`}>T{s.season_number}</Link>{' '}
              <strong>{fmtScore(ratings[seasonKey(s.season_number)].score)}</strong>
            </li>
          ))}
        </ul>
      )}

      {toRate.length > 0 && (
        <p className="small to-rate">
          Por avaliar:{' '}
          {toRate.map((s, i) => (
            <span key={s.season_number}>
              {i > 0 && ', '}
              <Link to={`/tv/${show.id}/season/${s.season_number}`}>{s.name}</Link>
            </span>
          ))}
        </p>
      )}

      {caughtUp && score != null && editing == null && (
        <button className="linkish" onClick={() => setEditing(score)}>Ajustar nota da série</button>
      )}
      {editing != null && (
        <div className="adjust">
          <button className="btn small ghost" disabled={busy || editing <= 1} onClick={() => step(-0.5)} aria-label="Menos meio ponto">−</button>
          <strong className="adjust-value">{fmtScore(editing)}</strong>
          <button className="btn small ghost" disabled={busy || editing >= 10} onClick={() => step(0.5)} aria-label="Mais meio ponto">+</button>
          <button className="btn small primary" disabled={busy} onClick={() => save(editing)}>Guardar</button>
          {adjusted != null && (
            <button className="linkish" disabled={busy} onClick={() => save(null)}>Voltar à média</button>
          )}
          <button className="linkish" disabled={busy} onClick={() => setEditing(null)}>Cancelar</button>
        </div>
      )}
    </div>
  )
}
