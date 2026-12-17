import { Link } from 'react-router-dom'
import { epLabel } from '../lib/progress'
import type { EpisodeRef, MediaDetail } from '../lib/tmdb'

const day = (d: string) => new Date(d + 'T00:00:00')
const fmt = (d: string) => day(d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })

/** Dias de hoje até à data (0 = hoje, negativo = já passou). */
function daysUntil(d: string) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((day(d).getTime() - today.getTime()) / 86_400_000)
}

function when(d: string) {
  const n = daysUntil(d)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n > 1 && n < 7) return `daqui a ${n} dias`
  if (n >= 7 && n < 60) return `daqui a ${Math.round(n / 7)} semana${Math.round(n / 7) > 1 ? 's' : ''}`
  return null
}

function EpLink({ showId, ep }: { showId: number; ep: EpisodeRef }) {
  return (
    <Link to={`/tv/${showId}/season/${ep.season}`}>
      <strong>{epLabel(ep.season, ep.episode)}</strong>
      {ep.name && <span className="air-ep-name"> {ep.name}</span>}
    </Link>
  )
}

type Kind = 'next' | 'ended' | 'canceled' | 'waiting' | 'production'

/** Zona na página da série: quando sai o próximo episódio, ou se a série já terminou. */
export default function AirStatus({ show }: { show: MediaDetail }) {
  const next = show.nextEpisode?.airDate && daysUntil(show.nextEpisode.airDate) >= 0 ? show.nextEpisode : null
  const last = show.lastEpisode
  const s = show.status

  let kind: Kind
  if (next) kind = 'next'
  else if (s === 'Ended') kind = 'ended'
  else if (s === 'Canceled') kind = 'canceled'
  else if (!last && (s === 'In Production' || s === 'Planned' || s === 'Pilot')) kind = 'production'
  else if (s === 'Returning Series' || s === 'In Production' || s === 'Planned' || s === 'Pilot') kind = 'waiting'
  else return null

  const label = {
    next: next?.episode === 1 ? `Estreia da temporada ${next.season}` : 'Próximo episódio',
    ended: 'Finalizada',
    canceled: 'Cancelada',
    waiting: 'Em curso',
    production: 'Em produção'
  }[kind]

  return (
    <div className={`air-status air-${kind}`}>
      <span className="air-badge">{label}</span>
      <div className="air-body">
        {kind === 'next' && next && (
          <>
            <EpLink showId={show.id} ep={next} />
            <span className="air-date">
              Sai a {fmt(next.airDate!)}
              {when(next.airDate!) && <span className="muted"> · {when(next.airDate!)}</span>}
            </span>
          </>
        )}
        {(kind === 'ended' || kind === 'canceled') && (
          <span className="air-date">
            {kind === 'ended' ? 'A série terminou' : 'A série foi cancelada'}
            {last?.airDate && <> com o {epLabel(last.season, last.episode)}, emitido a {fmt(last.airDate)}</>}.
          </span>
        )}
        {kind === 'waiting' && (
          <span className="air-date">
            Ainda sem data para o próximo episódio.
            {last?.airDate && <span className="muted"> O último ({epLabel(last.season, last.episode)}) saiu a {fmt(last.airDate)}.</span>}
          </span>
        )}
        {kind === 'production' && <span className="air-date">Ainda sem data de estreia.</span>}
      </div>
    </div>
  )
}
