import { Link } from 'react-router-dom'
import { img, type CollectionRef } from '../lib/tmdb'
import QuestProgress from './QuestProgress'
import type { QuestProgress as P } from '../lib/quests'
import type { Universe } from '../lib/collections'
import '../collections.css'

export function CollectionCard({ c, progress }: { c: CollectionRef; progress?: P | null }) {
  const art = img(c.backdropPath, 'w780') ?? img(c.posterPath, 'w500')
  return (
    <Link to={`/collection/${c.id}`} className={`coll-card${progress?.complete ? ' complete' : ''}`}>
      {art ? <img src={art} alt="" loading="lazy" /> : <div className="coll-fallback" />}
      {progress && <span className="coll-progress"><QuestProgress p={progress} compact /></span>}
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
