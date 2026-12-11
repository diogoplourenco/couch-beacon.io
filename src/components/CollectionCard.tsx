import { Link } from 'react-router-dom'
import { img, type CollectionRef } from '../lib/tmdb'
import type { Universe } from '../lib/collections'
import '../collections.css'

export function CollectionCard({ c }: { c: CollectionRef }) {
  const art = img(c.backdropPath, 'w780') ?? img(c.posterPath, 'w500')
  return (
    <Link to={`/collection/${c.id}`} className="coll-card">
      {art ? <img src={art} alt="" loading="lazy" /> : <div className="coll-fallback" />}
      <span className="coll-name">{c.name}</span>
    </Link>
  )
}

export function UniverseCard({ u }: { u: Universe }) {
  return (
    <Link to={`/universe/${u.slug}`} className="coll-card universe">
      <span className="eyebrow">Universo</span>
      <span className="coll-name">{u.name}</span>
      <span className="coll-blurb">{u.blurb}</span>
    </Link>
  )
}
