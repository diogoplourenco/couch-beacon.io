import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Grid from '../components/Grid'
import PosterCard from '../components/PosterCard'
import { discoverHits, metaMany, searchHits, watchRegion, type MediaType, type SearchHit } from '../lib/tmdb'
import { GENRES, type GenreId } from '../lib/classData'
import { useAuth } from '../lib/auth'
import { useTracking } from '../lib/tracking'
import { usePrefs } from '../lib/prefs'
import { useOnPlatforms } from '../lib/availability'
import { useAsync } from '../lib/useAsync'
import '../search.css'

/*
 * Pesquisa com filtros.
 * Com texto: o TMDB não filtra a pesquisa por texto, por isso trazemos até 60 resultados e filtramos aqui.
 * Sem texto mas com filtros: passa a "Explorar" e pede ao TMDB (/discover) só o que encaixa, página a página.
 * Os filtros vivem no endereço (?tipo=…&genero=…), para o botão "voltar" e os links guardarem a escolha.
 */

/** Ids de género do TMDB para filmes e para séries (as séries juntam alguns, como Ação e Aventura). */
const TMDB_GENRE: Record<GenreId, { movie: number | null; tv: number | null }> = {
  acao: { movie: 28, tv: 10759 },
  aventura: { movie: 12, tv: 10759 },
  animacao: { movie: 16, tv: 16 },
  comedia: { movie: 35, tv: 35 },
  crime: { movie: 80, tv: 80 },
  documentario: { movie: 99, tv: 99 },
  drama: { movie: 18, tv: 18 },
  familia: { movie: 10751, tv: 10751 },
  fantasia: { movie: 14, tv: 10765 },
  historia: { movie: 36, tv: null },
  terror: { movie: 27, tv: null },
  musica: { movie: 10402, tv: null },
  misterio: { movie: 9648, tv: 9648 },
  romance: { movie: 10749, tv: null },
  scifi: { movie: 878, tv: 10765 },
  thriller: { movie: 53, tv: null },
  guerra: { movie: 10752, tv: 10768 },
  faroeste: { movie: 37, tv: 37 }
}
const GENRE_OPTIONS = (Object.keys(TMDB_GENRE) as GenreId[]).sort((a, b) => GENRES[a].label.localeCompare(GENRES[b].label, 'pt'))

const ERAS: Record<string, { label: string; from: number; to: number }> = {
  '2020': { label: 'Anos 2020', from: 2020, to: 2029 },
  '2010': { label: 'Anos 2010', from: 2010, to: 2019 },
  '2000': { label: 'Anos 2000', from: 2000, to: 2009 },
  '1990': { label: 'Anos 90', from: 1990, to: 1999 },
  '1980': { label: 'Anos 80', from: 1980, to: 1989 },
  old: { label: 'Antes de 1980', from: 1870, to: 1979 }
}

type Sort = 'rel' | 'pop' | 'rating' | 'new' | 'old'
const SORTS: { id: Sort; label: string }[] = [
  { id: 'rel', label: 'Relevância' },
  { id: 'pop', label: 'Popularidade' },
  { id: 'rating', label: 'Nota TMDB' },
  { id: 'new', label: 'Mais recentes' },
  { id: 'old', label: 'Mais antigos' }
]

/** Mínimo de votos para uma nota do TMDB contar (evita títulos com 10 de nota e 2 votos). */
const MIN_VOTES = 20

interface Filters {
  type: 'all' | MediaType
  genre: GenreId | ''
  era: string
  min: number
  sort: Sort
  hideSeen: boolean
  mine: boolean
  status: AirState | ''
}

/** Estado de emissão das séries (só se aplica a séries). */
type AirState = 'decorrer' | 'finalizada'
const AIR_STATES: Record<AirState, { label: string; tmdb: string[]; withStatus: string }> = {
  decorrer: { label: 'A decorrer', tmdb: ['Returning Series', 'In Production', 'Planned', 'Pilot'], withStatus: '0|1|2|5' },
  finalizada: { label: 'Finalizadas', tmdb: ['Ended', 'Canceled'], withStatus: '3|4' }
}

/** Estado de cada série da lista, lido dos metadados (com cache) para a pesquisa por texto. */
function useAirStatus(hits: SearchHit[] | null) {
  const [map, setMap] = useState<Map<string, string> | null>(null)
  const refs = (hits ?? []).filter((h) => h.mediaType === 'tv')
  const key = hits ? refs.map((h) => h.id).join(',') : ''
  useEffect(() => {
    if (!hits) return setMap(null)
    let alive = true
    setMap(null)
    metaMany(refs.map((h) => ({ type: 'tv' as const, id: h.id }))).then((m) => {
      if (alive) setMap(new Map([...m].map(([k, v]) => [k, v.status])))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return map
}

function readFilters(p: URLSearchParams, hasQuery: boolean): Filters {
  const type = p.get('tipo')
  const genre = p.get('genero') as GenreId | null
  const era = p.get('epoca') ?? ''
  const sort = p.get('ordem') as Sort | null
  return {
    type: type === 'movie' || type === 'tv' ? type : 'all',
    genre: genre && genre in TMDB_GENRE ? genre : '',
    era: era in ERAS ? era : '',
    min: Number(p.get('nota')) || 0,
    sort: sort && SORTS.some((s) => s.id === sort) && (hasQuery || sort !== 'rel') ? sort : hasQuery ? 'rel' : 'pop',
    hideSeen: p.get('vistos') === 'esconder',
    mine: p.get('plataformas') === 'minhas',
    status: (p.get('estado') ?? '') in AIR_STATES ? (p.get('estado') as AirState) : ''
  }
}

const byDate = (a: SearchHit, b: SearchHit) => (a.date || '0').localeCompare(b.date || '0')
const rated = (h: SearchHit) => (h.voteCount >= MIN_VOTES ? h.voteAverage : -1)

function sortHits(list: SearchHit[], sort: Sort) {
  const out = [...list]
  if (sort === 'pop') out.sort((a, b) => b.popularity - a.popularity)
  if (sort === 'rating') out.sort((a, b) => rated(b) - rated(a))
  if (sort === 'new') out.sort((a, b) => byDate(b, a))
  if (sort === 'old') out.sort((a, b) => (!a.date ? 1 : !b.date ? -1 : byDate(a, b)))
  return out
}

const genreIdFor = (g: GenreId, t: MediaType) => TMDB_GENRE[g][t]

/** Filtros que o TMDB não aplica na pesquisa por texto (e que no Explorar servem de rede de segurança). */
function matches(h: SearchHit, f: Filters) {
  if (f.type !== 'all' && h.mediaType !== f.type) return false
  if (f.status && h.mediaType !== 'tv') return false
  if (f.genre) {
    const id = genreIdFor(f.genre, h.mediaType)
    if (id == null || !h.genreIds.includes(id)) return false
  }
  if (f.era) {
    const y = Number(h.year)
    if (!y || y < ERAS[f.era].from || y > ERAS[f.era].to) return false
  }
  if (f.min && (h.voteCount < MIN_VOTES || h.voteAverage < f.min)) return false
  return true
}

/** Parâmetros do /discover para um tipo; null se o filtro de género não existir nesse tipo. */
function discoverParams(t: MediaType, f: Filters, providers: number[]): Record<string, string | number> | null {
  const p: Record<string, string | number> = {}
  const dateKey = t === 'movie' ? 'primary_release_date' : 'first_air_date'
  if (f.genre) {
    const id = genreIdFor(f.genre, t)
    if (id == null) return null
    p.with_genres = id
  }
  const today = new Date().toISOString().slice(0, 10)
  if (f.era) {
    const end = `${ERAS[f.era].to}-12-31`
    p[`${dateKey}.gte`] = `${ERAS[f.era].from}-01-01`
    p[`${dateKey}.lte`] = end < today ? end : today
  } else if (f.sort === 'new') p[`${dateKey}.lte`] = today
  if (f.status && t === 'tv') p.with_status = AIR_STATES[f.status].withStatus
  if (f.min) {
    p['vote_average.gte'] = f.min
    p['vote_count.gte'] = 100
  }
  p.sort_by =
    f.sort === 'rating' ? 'vote_average.desc' : f.sort === 'new' ? `${dateKey}.desc` : f.sort === 'old' ? `${dateKey}.asc` : 'popularity.desc'
  if (f.sort === 'rating') p['vote_count.gte'] = Math.max(Number(p['vote_count.gte'] ?? 0), 300)
  if (f.sort === 'old' || f.sort === 'new') p['vote_count.gte'] = Math.max(Number(p['vote_count.gte'] ?? 0), 20)
  if (providers.length) {
    p.watch_region = watchRegion
    p.with_watch_providers = providers.join('|')
    p.with_watch_monetization_types = 'flatrate|free|ads'
  }
  return p
}

interface ExploreState {
  hits: SearchHit[]
  page: number
  more: boolean
  loading: boolean
  error: string | null
}
const EMPTY: ExploreState = { hits: [], page: 0, more: false, loading: false, error: null }

/** Explorar: junta filmes e séries do /discover, com "Carregar mais". */
function useExplore(f: Filters | null, providers: number[]) {
  const [state, setState] = useState<ExploreState>(EMPTY)
  const key = f ? JSON.stringify([f.type, f.genre, f.era, f.min, f.sort, f.status, providers]) : ''

  const load = async (page: number, reset: boolean, alive: () => boolean = () => true) => {
    if (!f) return
    setState((s) => ({ ...(reset ? EMPTY : s), loading: true, error: null }))
    try {
      const types: MediaType[] = f.status ? ['tv'] : f.type === 'all' ? ['movie', 'tv'] : [f.type]
      const res = await Promise.all(
        types.map((t) => {
          const p = discoverParams(t, f, providers)
          return p ? discoverHits(t, p, page) : Promise.resolve({ results: [] as SearchHit[], totalPages: 0 })
        })
      )
      if (!alive()) return
      const got = res.flatMap((r) => r.results)
      setState((s) => {
        const prev = reset ? [] : s.hits
        const seen = new Set(prev.map((h) => `${h.mediaType}_${h.id}`))
        const merged = [...prev, ...sortHits(got.filter((h) => !seen.has(`${h.mediaType}_${h.id}`)), f.sort)]
        return { hits: merged, page, more: res.some((r) => r.totalPages > page), loading: false, error: null }
      })
    } catch (e) {
      if (alive()) setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : String(e) }))
    }
  }

  useEffect(() => {
    let on = true
    if (f) load(1, true, () => on)
    else setState(EMPTY)
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return { ...state, loadMore: () => load(state.page + 1, false) }
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const [input, setInput] = useState(q)
  const nav = useNavigate()
  const { user } = useAuth()
  const { items } = useTracking()
  const { mine } = usePrefs()
  const f = readFilters(params, !!q)
  const anyFilter = f.type !== 'all' || !!f.genre || !!f.era || !!f.min || !!f.status || f.hideSeen || f.mine || (!!q && f.sort !== 'rel')
  const exploring = !q && (anyFilter || params.has('explorar') || params.has('ordem'))
  const providers = f.mine ? [...mine].sort((a, b) => a - b) : []

  useEffect(() => setInput(q), [q])

  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params)
    if (v == null || v === '') next.delete(k)
    else next.set(k, v)
    setParams(next, { replace: true })
  }
  const clear = () => setParams(q ? { q } : { explorar: '1' }, { replace: true })

  const searched = useAsync(() => (q ? searchHits(q) : Promise.resolve([] as SearchHit[])), [q])
  const explore = useExplore(exploring ? f : null, providers)

  const seenKeys = useMemo(() => new Set((items ?? []).filter((i) => i.watched).map((i) => i.key)), [items])
  const myRating = useMemo(() => new Map((items ?? []).filter((i) => i.watched).map((i) => [i.key, i.rating])), [items])

  const base = q ? sortHits((searched.data ?? []).filter((h) => matches(h, f)), f.sort) : explore.hits.filter((h) => matches(h, f))
  const unseen = f.hideSeen ? base.filter((h) => !seenKeys.has(`${h.mediaType}_${h.id}`)) : base

  // Na pesquisa por texto, o estado da série (a decorrer / finalizada) vem dos metadados de cada série.
  const checkStatus = !!q && !!f.status
  const airStatus = useAirStatus(checkStatus ? unseen : null)
  const checkingStatus = checkStatus && airStatus == null && unseen.length > 0
  const visible = checkStatus
    ? airStatus
      ? unseen.filter((h) => AIR_STATES[f.status as AirState].tmdb.includes(airStatus.get(`tv_${h.id}`) ?? ''))
      : []
    : unseen

  // Na pesquisa por texto, "só nas minhas plataformas" precisa de saber onde está cada título.
  const checkPlatforms = !!q && f.mine && mine.size > 0
  const avail = useOnPlatforms(checkPlatforms ? visible : null, mine)
  const checking = checkingStatus || (checkPlatforms && avail == null && visible.length > 0)
  const shown = checkPlatforms ? (avail ? visible.filter((h) => avail.get(`${h.mediaType}_${h.id}`)?.length) : []) : visible

  const loading = q ? searched.loading : explore.loading && !explore.hits.length
  const error = q ? searched.error : explore.error
  const found = searched.data?.length ?? 0

  return (
    <div className="search-page">
      <form
        className="search big"
        onSubmit={(e) => {
          e.preventDefault()
          const next = new URLSearchParams(params)
          next.delete('explorar')
          if (input.trim()) next.set('q', input.trim())
          else next.delete('q')
          nav(`/search?${next.toString()}`)
        }}
      >
        <input type="search" autoFocus={!exploring} placeholder="Procurar filmes e séries…" value={input} onChange={(e) => setInput(e.target.value)} />
      </form>

      <section className="search-filters" aria-label="Filtros">
        <div className="filters">
          {(['all', 'movie', 'tv'] as const).map((t) => (
            <button key={t} type="button" className={`chip ${f.type === t ? 'on' : ''}`} onClick={() => set('tipo', t === 'all' ? null : t)}>
              {t === 'all' ? 'Filmes e séries' : t === 'movie' ? 'Filmes' : 'Séries'}
            </button>
          ))}
        </div>

        <div className="filter-selects">
          <label>
            <span>Género</span>
            <select value={f.genre} onChange={(e) => set('genero', e.target.value)}>
              <option value="">Todos</option>
              {GENRE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {GENRES[g].label}
                  {f.type === 'tv' && TMDB_GENRE[g].tv == null ? ' (só filmes)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Época</span>
            <select value={f.era} onChange={(e) => set('epoca', e.target.value)}>
              <option value="">Qualquer</option>
              {Object.entries(ERAS).map(([k, e]) => (
                <option key={k} value={k}>{e.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Nota TMDB</span>
            <select value={f.min || ''} onChange={(e) => set('nota', e.target.value)}>
              <option value="">Qualquer</option>
              <option value="6">6 ou mais</option>
              <option value="7">7 ou mais</option>
              <option value="8">8 ou mais</option>
            </select>
          </label>
          <label>
            <span>Estado (séries)</span>
            <select value={f.status} onChange={(e) => set('estado', e.target.value)}>
              <option value="">Qualquer</option>
              {(Object.keys(AIR_STATES) as AirState[]).map((k) => (
                <option key={k} value={k}>{AIR_STATES[k].label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Ordenar</span>
            <select value={f.sort} onChange={(e) => set('ordem', e.target.value === 'rel' ? null : e.target.value)}>
              {SORTS.filter((s) => q || s.id !== 'rel').map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="filters">
          {user && (
            <button type="button" className={`chip ${f.hideSeen ? 'on' : ''}`} onClick={() => set('vistos', f.hideSeen ? null : 'esconder')}>
              Esconder o que já vi
            </button>
          )}
          {mine.size > 0 && (
            <button type="button" className={`chip ${f.mine ? 'on' : ''}`} onClick={() => set('plataformas', f.mine ? null : 'minhas')}>
              Só nas minhas plataformas
            </button>
          )}
          {anyFilter && (
            <button type="button" className="linkish small" onClick={clear}>
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {q && <h1 className="page-title">Resultados para “{q}”</h1>}
      {exploring && <h1 className="page-title">Explorar</h1>}
      {!q && !exploring && (
        <p className="muted">
          Escreve um título, ou escolhe filtros para explorar sem pesquisar.{' '}
          <button type="button" className="linkish" onClick={() => set('explorar', '1')}>Ver os mais populares</button>
        </p>
      )}

      {loading && <p className="muted">A procurar…</p>}
      {checking && <p className="muted">{checkingStatus ? 'A ver o estado de cada série…' : 'A ver onde está cada título…'}</p>}
      {error && <p className="error">{error}</p>}
      {(q || exploring) && !loading && !checking && !error && (
        <p className="muted small results-count">
          {shown.length === 0
            ? f.status && f.type === 'movie'
              ? 'O estado (a decorrer ou finalizada) só se aplica a séries. Experimenta em Séries.'
              : f.genre && (f.type === 'tv' || f.status) && TMDB_GENRE[f.genre].tv == null
              ? `O TMDB não tem ${GENRES[f.genre].label} como género de séries. Experimenta em Filmes.`
              : q && found > 0
              ? 'Nenhum resultado com estes filtros.'
              : 'Sem resultados.'
            : q
              ? `${shown.length} ${shown.length === 1 ? 'título' : 'títulos'}${shown.length < found ? ` de ${found} encontrados` : ''}`
              : null}
        </p>
      )}

      <Grid>
        {shown.map((m) => {
          const k = `${m.mediaType}_${m.id}`
          return <PosterCard key={k} {...m} rating={myRating.get(k) ?? null} badge={seenKeys.has(k) ? 'Visto' : undefined} />
        })}
      </Grid>

      {exploring && explore.more && !error && (
        <div className="load-more">
          <button className="btn" disabled={explore.loading} onClick={explore.loadMore}>
            {explore.loading ? 'A carregar…' : 'Carregar mais'}
          </button>
        </div>
      )}
    </div>
  )
}
