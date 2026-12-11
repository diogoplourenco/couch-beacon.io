import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Grid from '../components/Grid'
import PosterCard from '../components/PosterCard'
import { search } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

export default function Search() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const [input, setInput] = useState(q)
  const nav = useNavigate()
  const { data, error, loading } = useAsync(
    () => (q ? search(q) : Promise.resolve({ results: [], totalPages: 0 })),
    [q]
  )

  return (
    <div>
      <form
        className="search big"
        onSubmit={(e) => {
          e.preventDefault()
          if (input.trim()) nav(`/search?q=${encodeURIComponent(input.trim())}`)
        }}
      >
        <input
          type="search"
          autoFocus
          placeholder="Procurar filmes e séries…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </form>
      {q && <h1 className="page-title">Resultados para “{q}”</h1>}
      {loading && q && <p className="muted">A procurar…</p>}
      {error && <p className="error">{error}</p>}
      {data && q && data.results.length === 0 && <p className="empty">Sem resultados.</p>}
      <Grid>
        {data?.results.map((m) => <PosterCard key={`${m.mediaType}-${m.id}`} {...m} />)}
      </Grid>
    </div>
  )
}
