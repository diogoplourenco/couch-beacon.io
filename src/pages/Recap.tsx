import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { useAuth } from '../lib/auth'
import type { UserItem } from '../lib/library'
import { ASPECTS, fmtScore, type Aspect } from '../lib/rating'
import { img } from '../lib/tmdb'
import { useTracking } from '../lib/tracking'
import { MONTHS, dateOf, fmtNum, summarize, years } from './Stats'

type Stamp = { toDate?: () => Date } | null | undefined
const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ASPECT_NOUN: Record<Aspect, string> = { acting: 'a atuação', plot: 'a história', technical: 'a parte técnica' }

/** Tudo o que só a retrospetiva mostra (o resto vem das estatísticas). */
function highlights(items: UserItem[], year: number) {
  const inYear = (t: unknown) => (t ? dateOf(t as Stamp).getFullYear() === year : false)
  type Moment = { item: UserItem; date: Date; what: string }
  const moments: Moment[] = []
  const days = new Map<string, number>()
  const seasons: { item: UserItem; season: number; score: number }[] = []
  const parts: Record<Aspect, number[]> = { acting: [], plot: [], technical: [] }
  let newShows = 0

  for (const i of items) {
    if (i.watched && inYear(i.watchedAt) && i.mediaType === 'movie') moments.push({ item: i, date: dateOf(i.watchedAt as Stamp), what: 'filme' })
    const eps = Object.entries(i.seen ?? {}).filter(([, t]) => inYear(t))
    for (const [k, t] of eps) {
      const d = dateOf(t as Stamp)
      moments.push({ item: i, date: d, what: k.replace(/^s(\d+)e(\d+)$/, 'T$1 E$2') })
      const day = d.toISOString().slice(0, 10)
      days.set(day, (days.get(day) ?? 0) + 1)
    }
    // Séries começadas este ano: o primeiro episódio visto é deste ano.
    const all = Object.values(i.seen ?? {}).map((t) => dateOf(t as Stamp).getTime())
    if (all.length && new Date(Math.min(...all)).getFullYear() === year) newShows++
    for (const [k, r] of Object.entries(i.seasonRatings ?? {}))
      if (!r.ratedAt || inYear(r.ratedAt)) seasons.push({ item: i, season: Number(k.slice(1)), score: r.score })
    const p = i.ratingParts && inYear(i.watchedAt) ? [i.ratingParts] : Object.values(i.seasonRatings ?? {}).filter((r) => inYear(r.ratedAt)).map((r) => r.parts)
    for (const x of p) for (const a of ASPECTS) parts[a.id].push(x[a.id])
  }
  moments.sort((a, b) => a.date.getTime() - b.date.getTime())
  const binge = [...days.entries()].sort((a, b) => b[1] - a[1])[0]
  const avg = Object.fromEntries(ASPECTS.map((a) => [a.id, parts[a.id].length ? parts[a.id].reduce((s, x) => s + x, 0) / parts[a.id].length : null])) as Record<Aspect, number | null>
  const withAvg = ASPECTS.filter((a) => avg[a.id] != null)
  const strict = withAvg.length === 3 ? [...withAvg].sort((a, b) => avg[a.id]! - avg[b.id]!)[0] : null
  const loved = withAvg.length === 3 ? [...withAvg].sort((a, b) => avg[b.id]! - avg[a.id]!)[0] : null
  return {
    first: moments[0] ?? null,
    last: moments.length > 1 ? moments[moments.length - 1] : null,
    binge: binge && binge[1] >= 3 ? { day: binge[0], count: binge[1] } : null,
    bestSeason: seasons.sort((a, b) => b.score - a.score)[0] ?? null,
    newShows,
    critic: { avg, strict: strict && loved && avg[loved.id]! - avg[strict.id]! >= 0.3 ? strict : null, loved, n: parts.acting.length }
  }
}

const fmtDate = (d: Date) => d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })

export default function Recap() {
  const { user, loading } = useAuth()
  const { items, metas } = useTracking()
  const nav = useNavigate()
  const ys = useMemo(() => (items ? years(items) : []), [items])
  const param = Number(useParams().year)
  const year = param || ys[0] || new Date().getFullYear()
  const s = useMemo(() => (items ? summarize(items, metas, year) : null), [items, metas, year])
  const h = useMemo(() => (items ? highlights(items, year) : null), [items, year])
  const [copied, setCopied] = useState(false)

  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>A tua retrospetiva</h1>
        <p>Entra e marca o que vês para teres a tua retrospetiva do ano.</p>
        <Link className="btn" to="/login?next=/recap">Entrar</Link>
      </div>
    )
  if (!items || !s || !h) return <p className="muted">A carregar…</p>

  const hours = Math.round(s.hours)
  const busiest = s.months.indexOf(Math.max(...s.months))
  const top5 = s.top.filter((i) => (i.rating ?? 0) >= 6).slice(0, 5)
  const genre = s.genres[0] && s.genres[0][1] > (s.genres[1]?.[1] ?? 0) ? s.genres[0] : null
  const empty = !s.movies && !s.episodes

  const text = [
    `O meu ${year} no Couch Beacon:`,
    `${fmtNum(hours)} horas, ${s.movies} filmes e ${s.episodes} episódios.`,
    top5[0] ? `Favorito: ${top5[0].title} (${fmtScore(top5[0].rating!)}).` : '',
    genre ? `Género: ${genre[0]}.` : ''
  ]
    .filter(Boolean)
    .join(' ')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sem acesso à área de transferência */
    }
  }

  return (
    <div className="recap-page">
      <div className="filters">
        {ys.map((y) => (
          <button key={y} className={`chip ${y === year ? 'on' : ''}`} onClick={() => nav(`/recap/${y}`)}>{y}</button>
        ))}
      </div>

      <section className="recap-hero">
        <p className="eyebrow">Retrospetiva</p>
        <h1>{year}</h1>
        {empty ? (
          <p className="lead">Ainda não registaste nada em {year}.</p>
        ) : (
          <p className="lead">
            Passaste <strong>{fmtNum(hours)} horas</strong> a ver {s.movies ? <><strong>{s.movies}</strong> filme{s.movies === 1 ? '' : 's'}</> : null}
            {s.movies && s.episodes ? ' e ' : ''}
            {s.episodes ? <><strong>{s.episodes}</strong> episódio{s.episodes === 1 ? '' : 's'} de {s.shows} série{s.shows === 1 ? '' : 's'}</> : null}.
            {hours >= 24 ? ` São ${fmtNum(s.hours / 24, 1)} dias seguidos.` : ''}
          </p>
        )}
      </section>

      {!empty && (
        <>
          {top5.length > 0 && (
            <section className="recap-block">
              <h2>O teu top {top5.length}</h2>
              <ol className="recap-top">
                {top5.map((i, n) => (
                  <li key={i.key}>
                    <span className="order-num">{n + 1}</span>
                    <PosterCard id={i.tmdbId} mediaType={i.mediaType} title={i.title} posterPath={i.posterPath} year={i.year} rating={i.rating} />
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="recap-facts">
            {genre && (
              <div>
                <span className="label">Género do ano</span>
                <strong>{genre[0]}</strong>
                <span className="muted small">{genre[1]} títulos</span>
              </div>
            )}
            {s.months[busiest] > 0 && (
              <div>
                <span className="label">Mês mais preenchido</span>
                <strong>{MONTH_NAMES[busiest]}</strong>
                <span className="muted small">{fmtNum(s.months[busiest])} horas</span>
              </div>
            )}
            {h.binge && (
              <div>
                <span className="label">Maratona</span>
                <strong>{h.binge.count} episódios</strong>
                <span className="muted small">num só dia, a {fmtDate(new Date(h.binge.day + 'T12:00:00'))}</span>
              </div>
            )}
            {h.newShows > 0 && (
              <div>
                <span className="label">Séries novas</span>
                <strong>{h.newShows}</strong>
                <span className="muted small">começadas este ano</span>
              </div>
            )}
            {s.avg != null && (
              <div>
                <span className="label">Nota média</span>
                <strong>{fmtScore(s.avg)}</strong>
                <span className="muted small">em {s.rated} avaliações</span>
              </div>
            )}
          </section>

          {h.critic.n > 0 && (
            <section className="recap-block">
              <h2>O teu perfil de crítico</h2>
              <ul className="critic">
                {ASPECTS.map((a) => (
                  <li key={a.id}>
                    <span>{a.label}</span>
                    <span className="hbar-track"><span className="hbar" style={{ width: `${((h.critic.avg[a.id] ?? 0) / 5) * 100}%` }} /></span>
                    <span className="muted small">{h.critic.avg[a.id] != null ? fmtScore(h.critic.avg[a.id]! * 2) : '–'}</span>
                  </li>
                ))}
              </ul>
              <p className="small muted">
                Média de cada vertente em {h.critic.n} {h.critic.n === 1 ? 'avaliação' : 'avaliações'} por fases, de 0 a 10.
                {h.critic.strict && h.critic.loved ? ` És mais exigente com ${ASPECT_NOUN[h.critic.strict.id]} e mais generoso com ${ASPECT_NOUN[h.critic.loved.id]}.` : ''}
              </p>
            </section>
          )}

          {h.bestSeason && (
            <section className="recap-block recap-season">
              <h2>A temporada do ano</h2>
              <Link to={`/tv/${h.bestSeason.item.tmdbId}/season/${h.bestSeason.season}`} className="event">
                {h.bestSeason.item.posterPath ? <img src={img(h.bestSeason.item.posterPath, 'w92')!} alt="" /> : <div className="nostill" />}
                <div>
                  <strong>{h.bestSeason.item.title}</strong>
                  <span className="muted small">Temporada {h.bestSeason.season}</span>
                </div>
                <time>{fmtScore(h.bestSeason.score)}</time>
              </Link>
            </section>
          )}

          {(h.first || h.last) && (
            <section className="recap-block">
              <h2>Do primeiro ao último</h2>
              <ul className="events">
                {[h.first, h.last].filter(Boolean).map((m, k) => (
                  <li key={k}>
                    <Link to={`/${m!.item.mediaType}/${m!.item.tmdbId}`} className="event">
                      {m!.item.posterPath ? <img src={img(m!.item.posterPath, 'w92')!} alt="" /> : <div className="nostill" />}
                      <div>
                        <strong>{m!.item.title}</strong>
                        <span className="muted small">{k === 0 ? 'O primeiro do ano' : 'O mais recente'}{m!.what !== 'filme' ? ` · ${m!.what}` : ''}</span>
                      </div>
                      <time>{fmtDate(m!.date)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="recap-block">
            <h2>Horas por mês</h2>
            <div className="columns">
              {s.months.map((v, i) => (
                <div key={i} className="col" title={`${MONTHS[i]}: ${fmtNum(v)}h`}>
                  <span className="col-value">{v ? `${fmtNum(v)}h` : ''}</span>
                  <span className="col-bar" style={{ height: `${(v / Math.max(1, ...s.months)) * 100}%` }} />
                  <span className="col-label">{MONTHS[i]}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="row-actions recap-share">
            <button className="btn" onClick={copy}>{copied ? 'Copiado' : 'Copiar resumo'}</button>
            <Link to="/stats" className="btn ghost">Todas as estatísticas</Link>
          </div>
        </>
      )}
    </div>
  )
}
