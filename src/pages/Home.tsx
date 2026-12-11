import PosterCard from '../components/PosterCard'
import { Row } from '../components/Grid'
import { popular, tmdbConfigured, trending, type MediaSummary } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

function Section({ title, load }: { title: string; load: () => Promise<MediaSummary[]> }) {
  const { data, error, loading } = useAsync(load, [])
  return (
    <Row title={title}>
      {loading && <div className="muted">A carregar…</div>}
      {error && <div className="error">{error}</div>}
      {data?.map((m) => <PosterCard key={`${m.mediaType}-${m.id}`} {...m} />)}
    </Row>
  )
}

export default function Home() {
  if (!tmdbConfigured) return <p className="empty">Configura a chave TMDB para começar.</p>
  return (
    <>
      <Section title="Em tendência esta semana" load={() => trending('all', 'week')} />
      <Section title="Filmes populares" load={() => popular('movie')} />
      <Section title="Séries populares" load={() => popular('tv')} />
    </>
  )
}
