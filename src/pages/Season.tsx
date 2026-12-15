import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { IconCheck, IconThumbDown, IconThumbUp } from '../components/Icons'
import RatingWizard from '../components/RatingWizard'
import { useAuth } from '../lib/auth'
import { epKey, markEpisodes, rateSeason, setEpisodeLike, snapshotOf, useItem } from '../lib/library'
import { SEASON_ASPECTS, fmtScore, levelLabel } from '../lib/rating'
import { seasonComplete, seasonFullyAired, seasonKey, seasonsCompletedBy } from '../lib/series'
import { img, meta, season } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

const today = () => new Date().toISOString().slice(0, 10)
type Ep = { season: number; episode: number }

export default function Season() {
  const { id, n } = useParams()
  const tvId = Number(id)
  const num = Number(n)
  const { user } = useAuth()
  const { data, error, loading } = useAsync(() => Promise.all([season(tvId, num), meta('tv', tvId)]), [tvId, num])
  const item = useItem('tv', tvId)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Episódios à espera da avaliação da temporada (marcar o último obriga a avaliar).
  const [pending, setPending] = useState<Ep[] | null>(null)
  const [reviewing, setReviewing] = useState(false)

  if (loading) return <p className="muted">A carregar…</p>
  if (error || !data) return <p className="error">{error}</p>
  const [s, show] = data
  const snap = snapshotOf(show)

  const aired = s.episodes.filter((e) => e.air_date && e.air_date <= today())
  const isSeen = (ep: number) => Boolean(item?.seen && epKey(num, ep) in item.seen)
  const allSeen = aired.length > 0 && aired.every((e) => isSeen(e.episode_number))
  const rated = item?.seasonRatings?.[seasonKey(num)]
  const fullyAired = seasonFullyAired(show, num)
  const complete = seasonComplete(show, num, item?.seen)

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const toggle = (eps: number[], on: boolean) => {
    if (!user) return
    const list = eps.map((episode) => ({ season: num, episode }))
    if (on && seasonsCompletedBy(show, item?.seen, item?.seasonRatings, list).length) return setPending(list)
    run(() => markEpisodes(user.uid, snap, item, show, list, on))
  }

  const like = (ep: number, v: 1 | -1) => {
    if (!user) return
    const cur = item?.epLikes?.[epKey(num, ep)]
    run(() => setEpisodeLike(user.uid, snap, num, ep, cur === v ? null : v))
  }

  return (
    <div>
      <Link to={`/tv/${tvId}`} className="back">← {show.title}</Link>
      <div className="season-head">
        <h1 className="page-title">{s.name}</h1>
        {user && aired.length > 0 && (
          <button
            className={`btn small ${allSeen ? 'active' : ''}`}
            disabled={busy}
            title={allSeen && rated ? 'Desmarcar apaga a avaliação da temporada' : undefined}
            onClick={() => toggle(aired.map((e) => e.episode_number), !allSeen)}
          >
            <IconCheck width={16} height={16} /> {allSeen ? 'Temporada vista' : 'Marcar temporada como vista'}
          </button>
        )}
      </div>
      {s.overview && <p className="overview">{s.overview}</p>}

      {user && (
        <div className="rating-box season-rating">
          <span className="label">A tua avaliação da temporada</span>
          {rated ? (
            <>
              <span className="rating-value">{fmtScore(rated.score)}<span className="muted">/10</span></span>
              <span className="rating-parts">
                {SEASON_ASPECTS.map((a) => (
                  <span key={a.id}>
                    {a.label}: <strong>{levelLabel(rated.parts[a.id])}</strong>
                  </span>
                ))}
              </span>
              <button className="linkish" onClick={() => setReviewing(true)}>Rever avaliação</button>
            </>
          ) : complete ? (
            <button className="btn small primary" onClick={() => setReviewing(true)}>Avaliar temporada</button>
          ) : !fullyAired ? (
            <span className="muted small">Ainda há episódios por estrear. Avalias a temporada quando ela acabar e a tiveres visto toda.</span>
          ) : (
            <span className="muted small">Quando marcares o último episódio, avalias a temporada em três passos: atuação, arco da temporada e técnica.</span>
          )}
        </div>
      )}
      {err && <p className="error">{err}</p>}

      <ol className="episodes">
        {s.episodes.map((e) => {
          const out = Boolean(e.air_date && e.air_date <= today())
          const seen = isSeen(e.episode_number)
          const liked = item?.epLikes?.[epKey(num, e.episode_number)]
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
                      title={out ? (seen ? (rated ? 'Desmarcar (apaga a avaliação da temporada)' : 'Desmarcar') : 'Marcar como visto') : 'Ainda não estreou'}
                    >
                      <IconCheck width={16} height={16} />
                    </button>
                  )}
                </div>
                <div className="muted small ep-meta">
                  <span>
                    {e.air_date ? new Date(e.air_date + 'T00:00:00').toLocaleDateString('pt-PT') : 'Sem data'}
                    {e.runtime ? ` · ${e.runtime} min` : ''}
                    {!out && ' · por estrear'}
                  </span>
                  {user && seen && (
                    <span className="ep-likes">
                      <button className={`ep-like ${liked === 1 ? 'on' : ''}`} disabled={busy} aria-pressed={liked === 1} title="Gostei" onClick={() => like(e.episode_number, 1)}>
                        <IconThumbUp width={15} height={15} />
                      </button>
                      <button className={`ep-like down ${liked === -1 ? 'on' : ''}`} disabled={busy} aria-pressed={liked === -1} title="Não gostei" onClick={() => like(e.episode_number, -1)}>
                        <IconThumbDown width={15} height={15} />
                      </button>
                    </span>
                  )}
                </div>
                {e.overview && <p className="small">{e.overview}</p>}
              </div>
            </li>
          )
        })}
      </ol>

      {user && (pending || reviewing) && (
        <RatingWizard
          title={`${show.title}, ${s.name}`}
          eyebrow="Avaliar temporada"
          aspects={SEASON_ASPECTS}
          confirmLabel={pending ? 'Guardar e marcar como vista' : 'Guardar avaliação'}
          initial={rated?.parts}
          onCancel={() => {
            setPending(null)
            setReviewing(false)
          }}
          onConfirm={(parts) =>
            run(async () => {
              await rateSeason(user.uid, snap, item, show, num, parts, pending ?? [])
              setPending(null)
              setReviewing(false)
            })
          }
        />
      )}
    </div>
  )
}
