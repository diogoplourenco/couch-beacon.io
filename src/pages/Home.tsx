import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { Row } from '../components/Grid'
import { IconArrow } from '../components/Icons'
import { img, popular, tmdbConfigured, trending, type MediaSummary } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'
import ForYou from '../components/ForYou'

function Hero({ items }: { items: MediaSummary[] }) {
  // Escolhe um dos cinco primeiros com imagem de fundo, para a capa variar entre visitas.
  const pick = useMemo(() => {
    const withArt = items.slice(0, 5).filter((m) => m.backdropPath)
    return withArt[Math.floor(Math.random() * withArt.length)] ?? null
  }, [items])
  if (!pick) return null
  return (
    <section className="hero">
      <div className="hero-art" style={{ backgroundImage: `url(${img(pick.backdropPath, 'w1280')})` }} />
      <div className="hero-body">
        <p className="eyebrow">Em destaque esta semana</p>
        <h1 className="hero-title">{pick.title}</h1>
        <p className="hero-meta">
          {pick.mediaType === 'movie' ? 'Filme' : 'Série'}
          {pick.year && <> · {pick.year}</>}
          {pick.voteAverage ? <> · TMDB {pick.voteAverage.toFixed(1)}</> : null}
        </p>
        {pick.overview && <p className="hero-overview">{pick.overview}</p>}
        <Link to={`/${pick.mediaType}/${pick.id}`} className="btn primary lg">
          Ver detalhes <IconArrow width={18} height={18} />
        </Link>
      </div>
    </section>
  )
}

function Section({ title, load }: { title: string; load: () => Promise<MediaSummary[]> }) {
  const { data, error, loading } = useAsync(load, [])
  return <RowOf title={title} data={data} error={error} loading={loading} />
}

function RowOf({ title, data, error, loading }: { title: string; data: MediaSummary[] | null; error: string | null; loading: boolean }) {
  return (
    <Row title={title}>
      {loading && Array.from({ length: 7 }, (_, i) => <div key={i} className="card skeleton"><div className="poster" /></div>)}
      {error && <div className="error">{error}</div>}
      {data?.map((m) => <PosterCard key={`${m.mediaType}-${m.id}`} {...m} />)}
    </Row>
  )
}

export default function Home() {
  const trend = useAsync(() => (tmdbConfigured ? trending('all', 'week') : Promise.resolve([])), [])
  if (!tmdbConfigured) return <p className="empty">Configura a chave TMDB para começar.</p>
  return (
    <>
      {trend.data && <Hero items={trend.data} />}
      <div className="rows">
        <ForYou />
        <RowOf title="Em tendência" {...trend} />
        <Section title="Filmes populares" load={() => popular('movie')} />
        <Section title="Séries populares" load={() => popular('tv')} />
      </div>
    </>
  )
}
