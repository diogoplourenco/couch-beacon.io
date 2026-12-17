import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Grid from '../components/Grid'
import PosterCard from '../components/PosterCard'
import { useAuth } from '../lib/auth'
import { IconChart } from '../components/Icons'
import { createList, useList, useLists, type UserList } from '../lib/library'
import { questProgress, seenCount, useSavedQuests, useWatchedKeys } from '../lib/quests'
import QuestProgress from '../components/QuestProgress'
import { img } from '../lib/tmdb'
import '../collections.css'
import { epLabel, progressOf } from '../lib/progress'
import { isFollowing, useTracking } from '../lib/tracking'

const TABS = [
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'following', label: 'A acompanhar' },
  { id: 'watched', label: 'Vistos' },
  { id: 'quests', label: 'Quests' },
  { id: 'lists', label: 'Side-Quests' }
] as const
type Tab = (typeof TABS)[number]['id']

export default function Library() {
  const { user, loading } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'watchlist'

  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>A tua biblioteca</h1>
        <p>Entra para teres uma Watchlist, Side-Quests próprias e o registo do que já viste.</p>
        <Link className="btn" to="/login?next=/library">Entrar ou criar conta</Link>
      </div>
    )

  return (
    <div>
      <div className="page-head">
        <h1 className="page-title">A minha biblioteca</h1>
        <Link to="/stats" className="btn small ghost"><IconChart width={16} height={16} /> Estatísticas</Link>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setParams({ tab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'lists' ? <Lists uid={user.uid} /> : tab === 'quests' ? <Quests /> : tab === 'following' ? <Following /> : <Items tab={tab} />}
    </div>
  )
}

function Following() {
  const { items, metas, metasLoading } = useTracking()
  if (!items) return <p className="muted">A carregar…</p>
  const rows = items
    .filter(isFollowing)
    .map((i) => {
      const m = metas.get(i.key)
      return { i, p: m ? progressOf(m.seasons, m.lastEpisode, i.seen) : null }
    })
    // Por ver primeiro; as séries em dia vão para o fim.
    .sort((a, b) => Number(Boolean(a.p?.caughtUp)) - Number(Boolean(b.p?.caughtUp)))
  if (!rows.length)
    return <p className="empty">Ainda não acompanhas nenhuma série. Marca episódios como vistos na página de uma série, ou adiciona-a à Watchlist.</p>
  return (
    <>
      {metasLoading && <p className="small muted">A atualizar episódios…</p>}
      <Grid>
        {rows.map(({ i, p }) => (
          <PosterCard
            key={i.key}
            id={i.tmdbId}
            mediaType="tv"
            title={i.title}
            posterPath={i.posterPath}
            sub={!p ? i.year : p.next ? `${p.seenCount ? 'Próximo' : 'Começar'}: ${epLabel(p.next.season, p.next.episode)}` : 'Em dia'}
            badge={p && p.airedCount ? `${p.seenCount}/${p.airedCount}` : undefined}
          />
        ))}
      </Grid>
    </>
  )
}

function Items({ tab }: { tab: Exclude<Tab, 'lists' | 'following' | 'quests'> }) {
  const { items } = useTracking()
  const [kind, setKind] = useState<'all' | 'movie' | 'tv'>('all')
  if (!items) return <p className="muted">A carregar…</p>
  const shown = items
    .filter((i) => (tab === 'watchlist' ? i.inWatchlist : i.watched))
    .filter((i) => kind === 'all' || i.mediaType === kind)

  const emptyMsg = {
    watchlist: 'A tua Watchlist está vazia. Procura um filme ou série e carrega em “+ Watchlist”.',
    watched: 'Ainda não marcaste nada como visto.'
  }[tab]

  return (
    <>
      <div className="filters">
        {(['all', 'movie', 'tv'] as const).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {k === 'all' ? 'Tudo' : k === 'movie' ? 'Filmes' : 'Séries'}
          </button>
        ))}
        <span className="muted">{shown.length} título{shown.length === 1 ? '' : 's'}</span>
      </div>
      {shown.length === 0 ? (
        <p className="empty">{emptyMsg}</p>
      ) : (
        <Grid>
          {shown.map((i) => (
            <PosterCard key={i.key} id={i.tmdbId} mediaType={i.mediaType} title={i.title} posterPath={i.posterPath} year={i.year} rating={i.rating} />
          ))}
        </Grid>
      )}
    </>
  )
}

/** Quests aceites: só se acompanham, o conteúdo não se edita. */
function Quests() {
  const { quests, ready } = useSavedQuests()
  const watched = useWatchedKeys()
  if (!ready || !watched) return <p className="muted">A carregar…</p>
  if (!quests.length)
    return (
      <p className="empty">
        Ainda não aceitaste nenhuma Quest. Abre uma saga ou universo em <Link to="/collections">Quests</Link> e carrega em “Aceitar Quest”.
      </p>
    )
  const rows = quests.map((q) => ({ q, p: questProgress(q.parts, watched) }))
  // Em curso primeiro, concluídas no fim.
  rows.sort((a, b) => Number(a.p.complete) - Number(b.p.complete))
  const done = rows.filter((r) => r.p.complete).length
  return (
    <>
      <p className="muted">
        {quests.length} Quest{quests.length === 1 ? '' : 's'} · {done} concluída{done === 1 ? '' : 's'}. O conteúdo das Quests é fixo: só acompanhas o progresso.
      </p>
      <div className="coll-grid">
        {rows.map(({ q, p }) => {
          const [kind, ref] = q.key.split(':')
          const art = img(q.art, 'w780')
          return (
            <Link key={q.key} to={`/${kind}/${ref}`} className={`coll-card${p.complete ? ' complete' : ''}`}>
              {art ? <img src={art} alt="" loading="lazy" /> : <div className="coll-fallback" />}
              <span className="coll-progress"><QuestProgress p={p} compact /></span>
              <span className="eyebrow">{kind === 'universe' ? 'Universo' : 'Saga'}</span>
              <span className="coll-name">{q.name}</span>
              {p.total > 0 && (
                <span className="quest-mini-bar"><i style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} /></span>
              )}
            </Link>
          )
        })}
      </div>
    </>
  )
}

/** Nas Side-Quests só se indica quantos já foram vistos, sem progresso. */
function SideQuestCount({ l }: { l: UserList }) {
  const { entries } = useList(l.id)
  const watched = useWatchedKeys()
  const seen = entries && watched ? seenCount(entries, watched) : null
  return (
    <span className="muted">
      {l.count} título{l.count === 1 ? '' : 's'}
      {seen != null && l.count > 0 ? ` · ${seen} já visto${seen === 1 ? '' : 's'}` : ''}
    </span>
  )
}

function Lists({ uid }: { uid: string }) {
  const lists = useLists()
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await createList(uid, name)
      setName('')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <>
      <form className="inline-form" onSubmit={submit}>
        <input placeholder="Nome da nova Side-Quest (ex: Maratona de Natal)" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <button className="btn" disabled={!name.trim()}>Criar Side-Quest</button>
      </form>
      {err && <p className="error">{err}</p>}
      {!lists ? (
        <p className="muted">A carregar…</p>
      ) : lists.length === 0 ? (
        <p className="empty">Ainda não tens Side-Quests. São listas tuas, onde juntas o que quiseres.</p>
      ) : (
        <ul className="list-cards">
          {lists.map((l) => (
            <li key={l.id}>
              <Link to={`/lists/${l.id}`}>
                <strong>{l.name}</strong>
                <SideQuestCount l={l} />
                {l.description && <p className="small muted">{l.description}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
