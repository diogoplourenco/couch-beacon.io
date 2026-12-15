import { useEffect, useState } from 'react'
import { ASPECTS, LEVELS, fmtScore, levelLabel, scoreOf, type Aspect, type Level, type RatingParts } from '../lib/rating'

interface Props {
  title: string
  /** Texto antes do título, por omissão "Avaliar". */
  eyebrow?: string
  /** Vertentes a perguntar (nas séries a história passa a "Arco da temporada"). */
  aspects?: typeof ASPECTS
  confirmLabel?: string
  initial?: Partial<RatingParts>
  onCancel: () => void
  onConfirm: (parts: RatingParts) => Promise<void> | void
}

/** Janela de avaliação em fases: uma pergunta por vertente, depois o resumo com a nota. */
export default function RatingWizard({ title, eyebrow = 'Avaliar', aspects = ASPECTS, confirmLabel = 'Guardar como visto', initial, onCancel, onConfirm }: Props) {
  const [parts, setParts] = useState<Partial<RatingParts>>(initial ?? {})
  const [step, setStep] = useState(0) // 0..2 perguntas, 3 resumo
  const [busy, setBusy] = useState(false)
  const done = step >= aspects.length

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onCancel])

  const pick = (id: Aspect, v: Level) => {
    setParts((p) => ({ ...p, [id]: v }))
    setStep((s) => s + 1)
  }

  const full = parts as RatingParts
  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm(full)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal" role="dialog" aria-label={`Avaliar ${title}`} onClick={onCancel}>
      <div className="wizard" onClick={(e) => e.stopPropagation()}>
        <div className="wizard-head">
          <span className="eyebrow">{eyebrow} · {title}</span>
          <ol className="wizard-steps" aria-label="Progresso">
            {aspects.map((a, i) => (
              <li key={a.id} className={i === step ? 'now' : parts[a.id] ? 'ok' : ''}>
                <button type="button" disabled={!parts[a.id] && i > step} onClick={() => setStep(i)}>
                  {a.label}
                </button>
              </li>
            ))}
          </ol>
        </div>

        {!done ? (
          (() => {
            const a = aspects[step]
            return (
              <div className="wizard-body" key={a.id}>
                <p className="wizard-count">Pergunta {step + 1} de {aspects.length}</p>
                <h2>{a.question}</h2>
                <p className="muted">{a.hint}</p>
                <div className="levels">
                  {LEVELS.map((l) => (
                    <button key={l.value} type="button" className={`level ${parts[a.id] === l.value ? 'on' : ''}`} onClick={() => pick(a.id, l.value)}>
                      <span className="pips" aria-hidden="true">
                        {LEVELS.map((x) => <i key={x.value} className={x.value <= l.value ? 'f' : ''} />)}
                      </span>
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          })()
        ) : (
          <div className="wizard-body">
            <p className="wizard-count">Resumo</p>
            <div className="score">
              <strong>{fmtScore(scoreOf(full))}</strong>
              <span>/10</span>
            </div>
            <ul className="breakdown">
              {aspects.map((a) => (
                <li key={a.id}>
                  <span>{a.label}</span>
                  <span className="muted small">peso {Math.round(a.weight * 100)}%</span>
                  <button type="button" className="linkish" onClick={() => setStep(aspects.indexOf(a))}>
                    {levelLabel(full[a.id])}
                  </button>
                </li>
              ))}
            </ul>
            <p className="small muted">Fraco vale 2, Razoável 4, Bom 6, Muito bom 8 e Excelente 10. A nota é a média ponderada das três vertentes.</p>
          </div>
        )}

        <div className="wizard-foot">
          <button type="button" className="btn ghost" onClick={step === 0 ? onCancel : () => setStep((s) => s - 1)}>
            {step === 0 ? 'Cancelar' : 'Voltar'}
          </button>
          {done && (
            <button type="button" className="btn primary" disabled={busy} onClick={confirm}>
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
