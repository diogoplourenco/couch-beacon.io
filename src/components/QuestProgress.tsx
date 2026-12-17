import type { QuestProgress as P } from '../lib/quests'

/** Barra de progresso de uma Quest, com o selo de concluída. */
export default function QuestProgress({ p, compact = false }: { p: P; compact?: boolean }) {
  if (!p.total) return null
  const pct = Math.round((p.done / p.total) * 100)
  if (compact)
    return (
      <span className={`quest-chip${p.complete ? ' complete' : ''}`}>
        {p.complete ? 'Concluída' : `${p.done}/${p.total}`}
      </span>
    )
  return (
    <div className={`quest-progress${p.complete ? ' complete' : ''}`}>
      {p.complete ? (
        <p className="quest-seal"><span>Quest concluída</span></p>
      ) : (
        <p className="small">
          <strong>{p.done}</strong> de {p.total} concluídos · {pct}%
        </p>
      )}
      <div className="lvl-bar" role="progressbar" aria-label="Progresso da Quest" aria-valuenow={p.done} aria-valuemax={p.total}>
        <span style={{ width: `${pct}%` }} />
      </div>
      {p.upcoming > 0 && (
        <p className="small muted">
          {p.upcoming === 1 ? 'Há 1 título por estrear, que' : `Há ${p.upcoming} títulos por estrear, que`} só conta{p.upcoming === 1 ? '' : 'm'} quando sair{p.upcoming === 1 ? '' : 'em'}.
        </p>
      )}
    </div>
  )
}
