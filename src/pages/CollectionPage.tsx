import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import SaveToLists from '../components/SaveToLists'
import { loadUniverse, universeBySlug } from '../lib/collections'
import { collection, img, type MediaSummary } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'
import { itemKey } from '../lib/library'
import { questProgress, useWatchedKeys } from '../lib/quests'
import QuestProgress from '../components/QuestProgress'
import QuestToggle from '../components/QuestToggle'

function OrderedGrid({ items, watched }: { items: MediaSummary[]; watched: Set<string> | null }) {
  const today = new Date().toISOString().slice(0, 10)
  return (
    <ol className="ordered grid">
      {items.map((m, i) => (
        <li key={`${m.mediaType}-${m.id}`} className={watched?.has(itemKey(m.mediaType, m.id)) ? 'done' : ''}>
          <span className="order-num">
            {String(i + 1).padStart(2, '0')}
            {watched?.has(itemKey(m.mediaType, m.id)) && <small>concluído</small>}
          </span>
          <PosterCard {...m} badge={!m.date || m.date > today ? 'Em breve' : undefined} />
        </li>
      ))}
    </ol>
  )
}

function Header({ title, overview, backdrop, count, eyebrow, children }: { title: string; overview?: string; backdrop?: string | null; count: number; eyebrow: string; children?: ReactNode }) {
  return (
    <header className="coll-header">
      {backdrop && <div className="backdrop" style={{ backgroundImage: `url(${backdrop})` }} />}
      <div className="coll-header-body">
        <Link to="/collections" className="back">← Quests</Link>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{count} título{count === 1 ? '' : 's'} · por ordem de estreia</p>
        {overview && <p className="overview">{overview}</p>}
        {children}
      </div>
    </header>
  )
}

export function CollectionPage() {
  const id = Number(useParams().id)
  const { data, error, loading } = useAsync(() => collection(id), [id])
  const watched = useWatchedKeys()
  if (loading) return <p className="muted">A carregar…</p>
  if (error || !data) return <p className="error">{error ?? 'Quest não encontrada.'}</p>
  return (
    <div className="collection">
      <Header eyebrow="Quest · Saga" title={data.name} overview={data.overview} backdrop={img(data.backdropPath, 'w1280')} count={data.parts.length}>
        {watched && <QuestProgress p={questProgress(data.parts, watched)} />}
        <div className="quest-actions">
          <QuestToggle questKey={`collection:${data.id}`} name={data.name} art={data.backdropPath ?? data.posterPath} items={data.parts} />
        </div>
        <SaveToLists name={data.name} items={data.parts} source={`collection:${data.id}`} />
      </Header>
      <OrderedGrid items={data.parts} watched={watched} />
    </div>
  )
}

export function UniversePage() {
  const u = universeBySlug(useParams().slug ?? '')
  const { data, error, loading } = useAsync(() => (u ? loadUniverse(u) : Promise.resolve([])), [u?.slug])
  const watched = useWatchedKeys()
  if (!u) return <p className="empty">Universo não encontrado. <Link to="/collections">Voltar</Link></p>
  const art = data?.find((m) => m.backdropPath)?.backdropPath
  return (
    <div className="collection">
      <Header eyebrow="Quest · Universo de filmes e séries" title={u.name} overview={u.blurb} backdrop={img(art, 'w1280')} count={data?.length ?? 0}>
        {watched && data && <QuestProgress p={questProgress(data, watched)} />}
        <div className="quest-actions">
          <QuestToggle questKey={`universe:${u.slug}`} name={u.name} art={art ?? null} items={data} />
        </div>
        <SaveToLists name={u.name} items={data} source={`universe:${u.slug}`} />
      </Header>
      {loading && <p className="muted">A juntar o universo…</p>}
      {error && <p className="error">{error}</p>}
      {data && data.length === 0 && <p className="empty">Não encontrei títulos para este universo.</p>}
      {data && <OrderedGrid items={data} watched={watched} />}
    </div>
  )
}
