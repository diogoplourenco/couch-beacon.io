import { Link, useParams } from 'react-router-dom'
import ItemActions from '../components/ItemActions'
import Trailer from '../components/Trailer'
import WatchProviders from '../components/WatchProviders'
import ShowProgress from '../components/ShowProgress'
import SeriesRating from '../components/SeriesRating'
import { CollectionCard, UniverseCard } from '../components/CollectionCard'
import PosterCard from '../components/PosterCard'
import { universesFor } from '../lib/collections'
import { details, img, type MediaType } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

export default function Detail({ type }: { type: MediaType }) {
  const id = Number(useParams().id)
  const { data: m, error, loading } = useAsync(() => details(type, id), [type, id])

  if (loading) return <p className="muted">A carregar…</p>
  if (error || !m) return <p className="error">{error ?? 'Não encontrado.'}</p>

  const backdrop = img(m.backdropPath, 'w1280')
  const poster = img(m.posterPath, 'w500')
  const universes = universesFor(m.keywords)
  const inCollections = Boolean(m.collection) || universes.length > 0

  return (
    <article className="detail">
      {backdrop && <div className="backdrop" style={{ backgroundImage: `url(${backdrop})` }} />}
      <div className="detail-main">
        {poster ? <img className="detail-poster" src={poster} alt={m.title} /> : <div className="detail-poster noposter">{m.title}</div>}
        <div className="detail-info">
          <h1>
            {m.title} {m.year && <span className="muted">({m.year})</span>}
          </h1>
          {m.tagline && <p className="tagline">{m.tagline}</p>}
          <p className="meta">
            <span>{type === 'movie' ? 'Filme' : 'Série'}</span>
            {m.runtime ? <span>{m.runtime} min</span> : null}
            {m.numberOfSeasons ? <span>{m.numberOfSeasons} temporada{m.numberOfSeasons > 1 ? 's' : ''}</span> : null}
            {m.numberOfEpisodes ? <span>{m.numberOfEpisodes} episódios</span> : null}
            {m.voteAverage ? <span>TMDB {m.voteAverage.toFixed(1)}</span> : null}
          </p>
          <div className="chips">
            {m.genres.map((g) => (
              <span key={g.id} className="chip">{g.name}</span>
            ))}
          </div>
          <ItemActions media={m} />
          {type === 'tv' && <ShowProgress show={m} />}
          {type === 'tv' && <SeriesRating show={m} />}
          {m.overview && <p className="overview">{m.overview}</p>}
          {m.trailerKey && <Trailer youtubeKey={m.trailerKey} title={m.title} />}
        </div>
      </div>

      <WatchProviders providers={m.providers} />

      {inCollections && (
        <section className="part-of">
          <h2>Faz parte de</h2>
          <div className="coll-grid">
            {m.collection && <CollectionCard c={m.collection} />}
            {universes.map((u) => <UniverseCard key={u.slug} u={u} />)}
          </div>
        </section>
      )}

      {type === 'tv' && m.seasons.length > 0 && (
        <section className="seasons">
          <h2>Temporadas</h2>
          <div className="row-scroll">
            {m.seasons.map((s) => (
              <Link key={s.season_number} to={`/tv/${m.id}/season/${s.season_number}`} className="card">
                <div className="poster">
                  {s.poster_path ? <img src={img(s.poster_path, 'w185')!} alt={s.name} loading="lazy" /> : <div className="noposter">{s.name}</div>}
                </div>
                <div className="card-title">{s.name}</div>
                <div className="card-sub">{s.episode_count} episódios</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {m.cast.length > 0 && (
        <section className="cast">
          <h2>Elenco</h2>
          <div className="row-scroll">
            {m.cast.map((c) => (
              <Link key={c.id} to={`/person/${c.id}`} className="person card">
                <div className="poster">
                  {c.profile_path ? <img src={img(c.profile_path, 'w185')!} alt={c.name} loading="lazy" /> : <div className="noposter">{c.name}</div>}
                </div>
                <div className="card-title">{c.name}</div>
                <div className="card-sub">{c.character}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {m.recommendations.length > 0 && (
        <section className="cast">
          <h2>Se gostaste deste</h2>
          <div className="row-scroll">
            {m.recommendations.map((r) => (
              <PosterCard key={`${r.mediaType}-${r.id}`} {...r} />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
