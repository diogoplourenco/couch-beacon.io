import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Grid from '../components/Grid'
import PosterCard from '../components/PosterCard'
import { img, person, type Credit } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'
import '../person.css'

const DEPT: Record<string, string> = {
  Acting: 'Interpretação',
  Directing: 'Realização',
  Writing: 'Argumento',
  Production: 'Produção',
  Sound: 'Som',
  Camera: 'Fotografia',
  Editing: 'Montagem',
  Art: 'Direção de arte',
  'Costume & Make-Up': 'Guarda-roupa e caracterização',
  'Visual Effects': 'Efeitos visuais',
  Crew: 'Equipa',
  Lighting: 'Iluminação'
}

const fmtDate = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })

function age(birthday: string, until?: string | null) {
  const b = new Date(birthday)
  const e = until ? new Date(until) : new Date()
  let a = e.getFullYear() - b.getFullYear()
  if (e < new Date(e.getFullYear(), b.getMonth(), b.getDate())) a--
  return a
}

function roleLine(c: Credit, kind: 'cast' | 'crew') {
  const parts: string[] = []
  if (c.roles.length) parts.push(kind === 'cast' ? c.roles.join(' / ') : c.roles.join(', '))
  else if (kind === 'cast') parts.push('Participação')
  if (c.episodes && c.mediaType === 'tv') parts.push(`${c.episodes} ep.`)
  if (c.year) parts.push(c.year)
  return parts.join(' · ')
}

type Filter = 'all' | 'movie' | 'tv'

export default function PersonPage() {
  const id = Number(useParams().id)
  const { data: p, error, loading } = useAsync(() => person(id), [id])
  const [filter, setFilter] = useState<Filter>('all')
  const [tab, setTab] = useState<'cast' | 'crew' | null>(null)
  const [bioOpen, setBioOpen] = useState(false)

  if (loading) return <p className="muted">A carregar…</p>
  if (error || !p) return <p className="error">{error ?? 'Pessoa não encontrada.'}</p>

  // Abre no separador onde a pessoa é mais conhecida.
  const current = tab ?? (p.knownFor === 'Acting' || !p.crew.length ? 'cast' : 'crew')
  const credits = (current === 'cast' ? p.cast : p.crew).filter((c) => filter === 'all' || c.mediaType === filter)
  const photo = img(p.profilePath, 'w500')

  return (
    <div className="person-page">
      <header className="person-header">
        {photo ? <img className="person-photo" src={photo} alt={p.name} /> : <div className="person-photo noposter">{p.name}</div>}
        <div>
          <p className="eyebrow">{DEPT[p.knownFor] ?? p.knownFor}</p>
          <h1>{p.name}</h1>
          <p className="meta">
            {p.birthday && <span>{fmtDate(p.birthday)}{!p.deathday && ` (${age(p.birthday)} anos)`}</span>}
            {p.deathday && p.birthday && <span>† {fmtDate(p.deathday)} ({age(p.birthday, p.deathday)} anos)</span>}
            {p.placeOfBirth && <span>{p.placeOfBirth}</span>}
          </p>
          <p className="meta">
            <span>{p.cast.length} como elenco</span>
            {p.crew.length > 0 && <span>{p.crew.length} na equipa</span>}
          </p>
          {p.biography && (
            <>
              <p className={`overview bio ${bioOpen ? 'open' : ''}`}>{p.biography}</p>
              {p.biography.length > 420 && (
                <button className="linkish" onClick={() => setBioOpen((v) => !v)}>{bioOpen ? 'Ler menos' : 'Ler mais'}</button>
              )}
            </>
          )}
        </div>
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={current === 'cast'} className={current === 'cast' ? 'on' : ''} onClick={() => setTab('cast')}>
          Elenco <span className="muted">{p.cast.length}</span>
        </button>
        {p.crew.length > 0 && (
          <button role="tab" aria-selected={current === 'crew'} className={current === 'crew' ? 'on' : ''} onClick={() => setTab('crew')}>
            Equipa técnica <span className="muted">{p.crew.length}</span>
          </button>
        )}
      </div>
      <div className="filters">
        {(['all', 'movie', 'tv'] as const).map((k) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
            {k === 'all' ? 'Tudo' : k === 'movie' ? 'Filmes' : 'Séries'}
          </button>
        ))}
        <span className="muted">do mais recente para o mais antigo</span>
      </div>

      {credits.length === 0 ? (
        <p className="empty">Sem títulos neste filtro.</p>
      ) : (
        <Grid>
          {credits.map((c) => (
            <PosterCard key={`${c.mediaType}-${c.id}`} {...c} sub={roleLine(c, current)} />
          ))}
        </Grid>
      )}
    </div>
  )
}
