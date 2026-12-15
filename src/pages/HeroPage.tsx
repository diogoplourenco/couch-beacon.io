import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { GENRES, MAX_CLASS_LEVEL, XP, classLevelNeeds } from '../lib/classData'
import { useClassHistory, useHero, type Hero, type Progress } from '../lib/hero'
import { fmtNum } from './Stats'

/** Marcador simples da classe: a inicial do arquétipo num escudo. Os ícones a sério ficam para uma fase seguinte. */
export function ClassSigil({ hero, size = 'md' }: { hero: Hero; size?: 'sm' | 'md' | 'lg' }) {
  const a = hero.heroClass ? GENRES[hero.heroClass.archetype].archetype : '?'
  return (
    <span className={`sigil sigil-${size}`} aria-hidden="true">
      <span>{a[0]}</span>
    </span>
  )
}

function Bar({ p, label }: { p: Progress; label: string }) {
  return (
    <div className="lvl-bar" role="progressbar" aria-label={label} aria-valuenow={p.into} aria-valuemax={p.span}>
      <span style={{ width: `${Math.min(100, (p.into / p.span) * 100)}%` }} />
    </div>
  )
}

const listGenres = (ids: string[]) => ids.slice(0, -1).join(', ') + (ids.length > 1 ? ' ou ' : '') + ids[ids.length - 1]
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })

export default function HeroPage() {
  const { user, loading } = useAuth()
  const hero = useHero()
  const history = useClassHistory()

  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>A tua classe</h1>
        <p>Entra e marca o que vês para descobrires a tua classe e subires de nível.</p>
        <Link className="btn" to="/login?next=/classe">Entrar</Link>
      </div>
    )
  if (!hero) return <p className="muted">A calcular a tua classe…</p>

  const c = hero.heroClass
  const top = hero.counts.slice(0, 3)
  const challenger = hero.counts[3]
  const third = hero.counts[2]
  const cl = hero.classLevel
  const ul = hero.userLevel
  const past = [...history].reverse().slice(1)

  return (
    <div className="hero-page">
      <section className="class-card">
        <ClassSigil hero={hero} size="lg" />
        <div>
          <p className="eyebrow">A tua classe</p>
          {c ? (
            <>
              <h1>{c.name}</h1>
              <p className="lead">{GENRES[c.archetype].lore}</p>
            </>
          ) : (
            <>
              <h1>Aprendiz</h1>
              <p className="lead">
                A tua classe aparece quando tiveres visto títulos de pelo menos três géneros.
                {hero.counts.length ? ` Por agora tens ${hero.counts.length === 1 ? 'um género' : 'dois géneros'}.` : ''}
              </p>
            </>
          )}
        </div>
      </section>

      <div className="levels-grid">
        <section className="level-box">
          <span className="label">Nível de classe</span>
          <strong className="level-num">{c ? cl.level : '–'}<span className="muted"> / {MAX_CLASS_LEVEL}</span></strong>
          {c && <Bar p={cl} label="Progresso no nível de classe" />}
          <span className="small muted">
            {!c
              ? 'Começa no nível 1 quando descobrires a classe.'
              : cl.left
              ? `Mais ${cl.left} título${cl.left === 1 ? '' : 's'} de ${listGenres(c.genres.map((g) => GENRES[g].label))} para o nível ${cl.level + 1}.`
              : 'Chegaste ao nível máximo desta classe.'}
          </span>
        </section>
        <section className="level-box">
          <span className="label">Nível de espectador</span>
          <strong className="level-num">{ul.level}</strong>
          <Bar p={ul} label="Progresso no nível de espectador" />
          <span className="small muted">
            <strong className="user-title">{hero.userTitle}</strong> · {fmtNum(hero.xp)} pontos. Faltam {fmtNum(ul.left)} pontos para o nível {ul.level + 1}
            {hero.nextTitle ? `; no nível ${hero.nextTitle[0]} passas a ${hero.nextTitle[1]}` : ''}.
          </span>
        </section>
      </div>

      {top.length > 0 && (
        <section className="hero-block">
          <h2>Os teus géneros</h2>
          <ul className="hbars">
            {hero.counts.slice(0, 6).map((g, i) => (
              <li key={g.id} className={i < 3 ? 'in-class' : ''}>
                <span className="hbar-label">{GENRES[g.id].label}</span>
                <span className="hbar-track"><span className="hbar" style={{ width: `${(g.count / hero.counts[0].count) * 100}%` }} /></span>
                <span className="hbar-value">{g.count} título{g.count === 1 ? '' : 's'}</span>
              </li>
            ))}
          </ul>
          {c && challenger && third && third.count - challenger.count <= 2 && (
            <p className="small muted">
              {third.count === challenger.count
                ? `${GENRES[challenger.id].label} está empatado com ${GENRES[third.id].label}.`
                : `${GENRES[challenger.id].label} está a ${third.count - challenger.count} título${third.count - challenger.count === 1 ? '' : 's'} de ${GENRES[third.id].label}.`}{' '}
              Se o ultrapassar, mudas de classe.
            </p>
          )}
        </section>
      )}

      {history.length > 0 && (
        <section className="hero-block">
          <h2>Histórico de classes</h2>
          <ul className="class-history">
            <li>
              <strong>{history[history.length - 1].name}</strong>
              <span className="muted small">desde {fmtDate(history[history.length - 1].since)}</span>
            </li>
            {past.map((h, i) => (
              <li key={`${h.key}-${i}`} className="past">
                <span>{h.name}</span>
                <span className="muted small">desde {fmtDate(h.since)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hero-block how">
        <h2>Como funciona</h2>
        <ul className="small muted">
          <li>A classe vem dos três géneros com mais títulos vistos (filmes e séries). O primeiro dá o arquétipo e os outros dois completam o nome.</li>
          <li>O nível de classe vai de 1 a {MAX_CLASS_LEVEL} e conta os títulos de qualquer um dos três géneros. Cada nível pede mais um título do que o anterior: o nível 5 pede {classLevelNeeds(5)}, o nível 10 pede {classLevelNeeds(10)} e o {MAX_CLASS_LEVEL} pede {classLevelNeeds(MAX_CLASS_LEVEL)}.</li>
          <li>Se o teu top 3 mudar, mudas de classe e o nível é calculado de novo. As classes antigas ficam no histórico.</li>
          <li>O nível de espectador não tem limite: cada filme vale {XP.movie} pontos e cada episódio {XP.episode}.</li>
          <li>Só tu vês a tua classe.</li>
        </ul>
      </section>
    </div>
  )
}
