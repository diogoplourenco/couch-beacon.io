import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconArrow, IconDice } from '../components/Icons'
import { useAuth } from '../lib/auth'
import { img, metaMany, trending, type MediaMeta } from '../lib/tmdb'
import { useTracking } from '../lib/tracking'
import { usePrefs } from '../lib/prefs'
import { useOnPlatforms } from '../lib/availability'
import ProviderBadges from '../components/ProviderBadges'
import { useAsync } from '../lib/useAsync'

type Kind = 'all' | 'movie' | 'tv'
type Len = 'any' | 'short' | 'mid' | 'long'
const LENS: { id: Len; label: string; ok: (m: number | null) => boolean }[] = [
  { id: 'any', label: 'Qualquer duração', ok: () => true },
  { id: 'short', label: 'Até 1h30', ok: (m) => m != null && m <= 90 },
  { id: 'mid', label: 'Até 2h', ok: (m) => m != null && m <= 120 },
  { id: 'long', label: 'Mais de 2h', ok: (m) => m != null && m > 120 }
]

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`)

function usePool(): { pool: MediaMeta[] | null; fromWatchlist: boolean } {
  const { user } = useAuth()
  const { items, metas, metasLoading } = useTracking()
  const guest = useAsync(async () => {
    if (user) return null
    const t = await trending('all', 'week')
    const m = await metaMany(t.map((x) => ({ type: x.mediaType, id: x.id })))
    return [...m.values()]
  }, [user?.uid])
  if (!user) return { pool: guest.data, fromWatchlist: false }
  if (!items || (metasLoading && !metas.size)) return { pool: null, fromWatchlist: true }
  return {
    pool: items.filter((i) => i.inWatchlist).map((i) => metas.get(i.key)).filter(Boolean) as MediaMeta[],
    fromWatchlist: true
  }
}

export default function Tonight() {
  const { pool, fromWatchlist } = usePool()
  const [kind, setKind] = useState<Kind>('all')
  const [len, setLen] = useState<Len>('any')
  const [genre, setGenre] = useState<string | null>(null)
  const [pick, setPick] = useState<MediaMeta | null>(null)
  const { prefs, save, mine } = usePrefs()
  const avail = useOnPlatforms(pool, mine)
  const onlyMine = prefs.onlyMine && mine.size > 0
  const onMine = (m: MediaMeta) => !onlyMine || Boolean(avail?.get(`${m.mediaType}_${m.id}`)?.length)

  const genres = useMemo(() => {
    const c = new Map<string, number>()
    pool?.forEach((m) => m.genres.forEach((g) => c.set(g, (c.get(g) ?? 0) + 1)))
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g)
  }, [pool])

  const matches = (pool ?? []).filter(
    (m) => (kind === 'all' || m.mediaType === kind) && LENS.find((l) => l.id === len)!.ok(m.runtime) && (!genre || m.genres.includes(genre)) && onMine(m)
  )
  const checking = onlyMine && pool != null && avail == null

  const roll = () => {
    const options = matches.length > 1 && pick ? matches.filter((m) => m.id !== pick.id || m.mediaType !== pick.mediaType) : matches
    setPick(options[Math.floor(Math.random() * options.length)] ?? null)
  }

  return (
    <div className="tonight">
      <p className="eyebrow">Sem saber o que ver?</p>
      <h1 className="page-title">O que vejo hoje?</h1>
      <p className="muted lead">
        {fromWatchlist ? 'Escolho um título da tua Watchlist ao calhas. Afina primeiro, se quiseres.' : 'Escolho um título em tendência esta semana. Entra para sortear a partir da tua Watchlist.'}
      </p>

      <div className="filters">
        {(['all', 'movie', 'tv'] as const).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {k === 'all' ? 'Filme ou série' : k === 'movie' ? 'Filme' : 'Série'}
          </button>
        ))}
      </div>
      <div className="filters">
        {LENS.map((l) => (
          <button key={l.id} className={`chip ${len === l.id ? 'on' : ''}`} onClick={() => setLen(l.id)}>
            {l.label}
          </button>
        ))}
        {kind !== 'movie' && len !== 'any' && <span className="small muted">nas séries conta a duração de um episódio</span>}
      </div>
      <div className="filters">
        {mine.size > 0 ? (
          <>
            <button className={`chip ${onlyMine ? 'on' : ''}`} onClick={() => save({ onlyMine: !prefs.onlyMine })}>Só nas minhas plataformas</button>
            <Link to="/platforms" className="small">Mudar plataformas</Link>
          </>
        ) : (
          <span className="small muted"><Link to="/platforms">Escolhe as tuas plataformas</Link> para sortear só o que consegues ver.</span>
        )}
      </div>
      {genres.length > 0 && (
        <div className="filters">
          <button className={`chip ${!genre ? 'on' : ''}`} onClick={() => setGenre(null)}>Todos os géneros</button>
          {genres.map((g) => (
            <button key={g} className={`chip ${genre === g ? 'on' : ''}`} onClick={() => setGenre(g)}>{g}</button>
          ))}
        </div>
      )}

      <div className="roll">
        <button className="btn primary lg" disabled={!matches.length || checking} onClick={roll}>
          <IconDice width={20} height={20} /> {pick ? 'Outra sugestão' : 'Sortear'}
        </button>
        <span className="muted small">
          {pool == null ? 'A preparar…' : checking ? 'A ver onde está cada título…' : matches.length ? `${matches.length} título${matches.length === 1 ? '' : 's'} possíve${matches.length === 1 ? 'l' : 'is'}` : fromWatchlist && !pool.length ? 'A tua Watchlist está vazia.' : 'Nada com estes filtros.'}
        </span>
      </div>

      {pick && (
        <article className="pick" key={`${pick.mediaType}-${pick.id}`}>
          {pick.backdropPath && <div className="pick-art" style={{ backgroundImage: `url(${img(pick.backdropPath, 'w1280')})` }} />}
          <div className="pick-body">
            {pick.posterPath && <img className="pick-poster" src={img(pick.posterPath, 'w342')!} alt="" />}
            <div>
              <h2>{pick.title}</h2>
              <p className="meta">
                <span>{pick.mediaType === 'movie' ? 'Filme' : 'Série'}</span>
                {pick.year && <span>{pick.year}</span>}
                {pick.runtime ? <span>{pick.mediaType === 'movie' ? hm(pick.runtime) : `${pick.runtime} min por episódio`}</span> : null}
                {pick.genres.length > 0 && <span>{pick.genres.slice(0, 3).join(', ')}</span>}
              </p>
              {avail?.get(`${pick.mediaType}_${pick.id}`)?.length ? (
                <p className="small">Está na <ProviderBadges providers={avail.get(`${pick.mediaType}_${pick.id}`)} /> {avail.get(`${pick.mediaType}_${pick.id}`)!.map((p) => p.name).join(', ')}</p>
              ) : null}
              {pick.overview && <p className="overview">{pick.overview}</p>}
              <Link to={`/${pick.mediaType}/${pick.id}`} className="btn">
                Ver detalhes <IconArrow width={16} height={16} />
              </Link>
            </div>
          </div>
        </article>
      )}
    </div>
  )
}
