import { useState } from 'react'
import { CollectionCard, UniverseCard } from '../components/CollectionCard'
import { IconSearch } from '../components/Icons'
import { FEATURED_COLLECTIONS, UNIVERSES } from '../lib/collections'
import { collection, searchCollections, type Collection } from '../lib/tmdb'
import { questProgress, useWatchedKeys } from '../lib/quests'
import { useAsync } from '../lib/useAsync'

export default function Collections() {
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const featured = useAsync(
    async () => (await Promise.all(FEATURED_COLLECTIONS.map((id) => collection(id).catch(() => null)))).filter(Boolean) as Collection[],
    []
  )
  const watched = useWatchedKeys()
  const found = useAsync(() => (q ? searchCollections(q) : Promise.resolve(null)), [q])

  return (
    <div>
      <p className="eyebrow">Por ordem de estreia</p>
      <h1 className="page-title">Quests</h1>
      <p className="lead">Sagas completas e universos partilhados. Vê todos os títulos que já estrearam para concluíres a Quest.</p>

      <form
        className="search big"
        onSubmit={(e) => {
          e.preventDefault()
          setQ(input.trim())
        }}
      >
        <IconSearch className="search-icon" width={18} height={18} />
        <input type="search" placeholder="Procurar uma Quest (ex: Shrek, Rocky, Alien)…" value={input} onChange={(e) => setInput(e.target.value)} />
      </form>

      {q && (
        <section className="row">
          <h2>Resultados para “{q}”</h2>
          {found.loading && <p className="muted">A procurar…</p>}
          {found.error && <p className="error">{found.error}</p>}
          {found.data?.length === 0 && <p className="muted">Nenhuma Quest encontrada.</p>}
          <div className="coll-grid">{found.data?.map((c) => <CollectionCard key={c.id} c={c} />)}</div>
        </section>
      )}

      <section className="row">
        <h2>Universos</h2>
        <div className="coll-grid">{UNIVERSES.map((u) => <UniverseCard key={u.slug} u={u} />)}</div>
      </section>

      <section className="row">
        <h2>Sagas</h2>
        {featured.loading && <div className="coll-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="coll-card skeleton" />)}</div>}
        {featured.error && <p className="error">{featured.error}</p>}
        <div className="coll-grid">
          {featured.data?.map((c) => <CollectionCard key={c.id} c={c} progress={watched ? questProgress(c.parts, watched) : null} />)}
        </div>
      </section>
    </div>
  )
}
