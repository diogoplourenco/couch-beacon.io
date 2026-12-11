import { Link, useParams } from 'react-router-dom'
import { img, season } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

export default function Season() {
  const { id, n } = useParams()
  const tvId = Number(id)
  const num = Number(n)
  const { data, error, loading } = useAsync(() => season(tvId, num), [tvId, num])

  if (loading) return <p className="muted">A carregar…</p>
  if (error || !data) return <p className="error">{error}</p>

  return (
    <div>
      <Link to={`/tv/${tvId}`} className="back">← Voltar à série</Link>
      <h1 className="page-title">{data.name}</h1>
      {data.overview && <p className="overview">{data.overview}</p>}
      <ol className="episodes">
        {data.episodes.map((e) => (
          <li key={e.id}>
            {e.still_path ? <img src={img(e.still_path, 'w185')!} alt="" loading="lazy" /> : <div className="nostill" />}
            <div>
              <strong>
                {e.episode_number}. {e.name}
              </strong>
              <div className="muted small">
                {e.air_date ?? 'Sem data'}
                {e.runtime ? ` · ${e.runtime} min` : ''}
              </div>
              {e.overview && <p className="small">{e.overview}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
