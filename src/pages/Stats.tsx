import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { useAuth } from '../lib/auth'
import type { UserItem } from '../lib/library'
import type { MediaMeta } from '../lib/tmdb'
import { useTracking } from '../lib/tracking'

type Stamp = { toDate?: () => Date } | null | undefined
export const dateOf = (t: Stamp) => (t?.toDate ? t.toDate() : new Date()) // marcação ainda a sincronizar = agora
export const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

interface Summary {
  hours: number
  movies: number
  episodes: number
  shows: number
  avg: number | null
  rated: number
  ratingDist: number[] // índice 0 = rating 1
  genres: [string, number][]
  months: number[] // horas por mês
  top: UserItem[]
}

export function summarize(items: UserItem[], metas: Map<string, MediaMeta>, year: number | null): Summary {
  const inPeriod = (d: Date) => year == null || d.getFullYear() === year
  const runtimeOf = (i: UserItem) => i.runtime ?? metas.get(i.key)?.runtime ?? (i.mediaType === 'movie' ? 100 : 40)
  const genresOf = (i: UserItem) => i.genres ?? metas.get(i.key)?.genres ?? []
  const s: Summary = { hours: 0, movies: 0, episodes: 0, shows: 0, avg: null, rated: 0, ratingDist: Array(10).fill(0), genres: [], months: Array(12).fill(0), top: [] }
  const genreCount = new Map<string, number>()
  const showsActive = new Set<string>()
  const addTime = (min: number, d: Date) => {
    s.hours += min / 60
    s.months[d.getMonth()] += min / 60
  }
  const rated: UserItem[] = []

  for (const i of items) {
    const watchedAt = i.watched ? dateOf(i.watchedAt as Stamp) : null
    let counted = false
    if (i.mediaType === 'movie' && watchedAt && inPeriod(watchedAt)) {
      s.movies++
      addTime(runtimeOf(i), watchedAt)
      counted = true
    }
    if (i.mediaType === 'tv') {
      const eps = Object.values(i.seen ?? {}).map((t) => dateOf(t as Stamp)).filter(inPeriod)
      eps.forEach((d) => addTime(runtimeOf(i), d))
      s.episodes += eps.length
      if (eps.length) counted = true
      // Série marcada como vista sem episódios registados: conta a série inteira.
      if (!Object.keys(i.seen ?? {}).length && watchedAt && inPeriod(watchedAt)) {
        const n = i.totalEpisodes ?? metas.get(i.key)?.numberOfEpisodes ?? 0
        s.episodes += n
        addTime(n * runtimeOf(i), watchedAt)
        counted = true
      }
      if (counted) showsActive.add(i.key)
    }
    if (counted) genresOf(i).forEach((g) => genreCount.set(g, (genreCount.get(g) ?? 0) + 1))
    if (i.rating != null && watchedAt && inPeriod(watchedAt)) {
      rated.push(i)
      s.ratingDist[Math.min(10, Math.max(1, Math.round(i.rating))) - 1]++
    }
  }
  s.shows = showsActive.size
  s.rated = rated.length
  s.avg = rated.length ? rated.reduce((a, i) => a + (i.rating ?? 0), 0) / rated.length : null
  s.genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  s.top = rated.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 6)
  return s
}

export function years(items: UserItem[]) {
  const ys = new Set<number>()
  for (const i of items) {
    if (i.watched) ys.add(dateOf(i.watchedAt as Stamp).getFullYear())
    Object.values(i.seen ?? {}).forEach((t) => ys.add(dateOf(t as Stamp).getFullYear()))
  }
  return [...ys].sort((a, b) => b - a)
}

export const fmtNum = (n: number, d = 0) => n.toLocaleString('pt-PT', { maximumFractionDigits: d, minimumFractionDigits: d })

/** Barras horizontais de uma série: o valor vai escrito ao lado de cada barra. */
function HBars({ rows, unit }: { rows: [string, number][]; unit: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <ul className="hbars">
      {rows.map(([label, v]) => (
        <li key={label} title={`${label}: ${unit(v)}`}>
          <span className="hbar-label">{label}</span>
          <span className="hbar-track"><span className="hbar" style={{ width: `${(v / max) * 100}%` }} /></span>
          <span className="hbar-value">{unit(v)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Colunas verticais com rótulo por baixo; o valor aparece ao passar o rato. */
function Columns({ cols, unit }: { cols: [string, number][]; unit: (n: number) => string }) {
  const max = Math.max(1, ...cols.map((c) => c[1]))
  return (
    <div className="columns" role="img" aria-label={cols.map(([l, v]) => `${l}: ${unit(v)}`).join(', ')}>
      {cols.map(([label, v]) => (
        <div key={label} className="col" title={`${label}: ${unit(v)}`}>
          <span className="col-value">{v ? unit(v) : ''}</span>
          <span className="col-bar" style={{ height: `${(v / max) * 100}%` }} />
          <span className="col-label">{label}</span>
        </div>
      ))}
    </div>
  )
}

export default function Stats() {
  const { user, loading } = useAuth()
  const { items, metas, metasLoading } = useTracking()
  const ys = useMemo(() => (items ? years(items) : []), [items])
  const [year, setYear] = useState<number | null | undefined>(undefined)
  const current = year === undefined ? (ys[0] ?? null) : year
  const s = useMemo(() => (items ? summarize(items, metas, current) : null), [items, metas, current])

  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>As tuas estatísticas</h1>
        <p>Entra e marca o que vês para teres horas vistas, géneros favoritos e o teu resumo do ano.</p>
        <Link className="btn" to="/login?next=/stats">Entrar</Link>
      </div>
    )
  if (!items || !s) return <p className="muted">A carregar…</p>
  if (!ys.length)
    return (
      <div className="empty">
        <h1>As tuas estatísticas</h1>
        <p>Ainda não marcaste nada como visto. Quando o fizeres, o teu resumo aparece aqui.</p>
      </div>
    )

  const h = Math.round(s.hours)
  return (
    <div className="stats-page">
      <div className="filters">
        {ys.map((y) => (
          <button key={y} className={`chip ${current === y ? 'on' : ''}`} onClick={() => setYear(y)}>{y}</button>
        ))}
        <button className={`chip ${current == null ? 'on' : ''}`} onClick={() => setYear(null)}>Desde sempre</button>
        {metasLoading && <span className="small muted">a completar dados…</span>}
      </div>

      {current != null && (
        <Link to={`/recap/${current}`} className="btn small recap-link">Ver a retrospetiva de {current}</Link>
      )}
      <header className="recap">
        <p className="eyebrow">{current ? `O teu ${current} em frente ao ecrã` : 'Tudo o que já registaste'}</p>
        <h1>
          {fmtNum(h)} <em>hora{h === 1 ? '' : 's'}</em>
        </h1>
        <p className="lead">
          {h >= 24 ? `Mais ou menos ${fmtNum(s.hours / 24, 1)} dias seguidos. ` : ''}
          {s.genres[0] && s.genres[0][1] > (s.genres[1]?.[1] ?? 0) ? `O teu género é ${s.genres[0][0].toLowerCase()}.` : ''}
        </p>
      </header>

      <div className="stats">
        <div><strong>{s.movies}</strong><span>filmes</span></div>
        <div><strong>{s.shows}</strong><span>séries</span></div>
        <div><strong>{s.episodes}</strong><span>episódios</span></div>
        <div><strong>{s.avg != null ? fmtNum(s.avg, 1) : '–'}</strong><span>rating médio (de 10)</span></div>
      </div>

      <div className="stats-grid">
        {s.genres.length > 0 && (
          <section>
            <h2>Géneros favoritos</h2>
            <HBars rows={s.genres} unit={(n) => `${n} título${n === 1 ? '' : 's'}`} />
          </section>
        )}
        {s.rated > 0 && (
          <section>
            <h2>Como classificas</h2>
            <Columns cols={s.ratingDist.map((v, i) => [`${i + 1}`, v] as [string, number])} unit={(n) => String(n)} />
            <p className="small muted">Quantos títulos receberam cada rating, de 1 a 10.</p>
          </section>
        )}
        {current != null && (
          <section className="wide">
            <h2>Horas por mês</h2>
            <Columns cols={s.months.map((v, i) => [MONTHS[i], v] as [string, number])} unit={(n) => `${fmtNum(n)}h`} />
          </section>
        )}
      </div>

      {s.top.length > 0 && (
        <section className="row">
          <h2>Os que mais gostaste</h2>
          <div className="row-scroll">
            {s.top.map((i) => (
              <PosterCard key={i.key} id={i.tmdbId} mediaType={i.mediaType} title={i.title} posterPath={i.posterPath} year={i.year} rating={i.rating} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
