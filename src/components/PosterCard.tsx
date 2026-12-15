import { Link } from 'react-router-dom'
import { img, type MediaType } from '../lib/tmdb'

interface Props {
  id: number
  mediaType: MediaType
  title: string
  posterPath: string | null
  year?: string
  badge?: string
  rating?: number | null
  sub?: string
}

export default function PosterCard({ id, mediaType, title, posterPath, year, badge, rating, sub }: Props) {
  const src = img(posterPath, 'w342')
  return (
    <Link to={`/${mediaType}/${id}`} className="card">
      <div className="poster">
        {src ? <img src={src} alt={title} loading="lazy" /> : <div className="noposter">{title}</div>}
        <span className="type">{mediaType === 'movie' ? 'Filme' : 'Série'}</span>
        {rating != null && <span className="myrating">★ {rating.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}</span>}
        {badge && <span className="badge">{badge}</span>}
      </div>
      <div className="card-title">{title}</div>
      {sub ? <div className="card-sub" title={sub}>{sub}</div> : year && <div className="card-sub">{year}</div>}
    </Link>
  )
}
