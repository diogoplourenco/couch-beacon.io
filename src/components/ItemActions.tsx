import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import {
  createList,
  markWatched,
  setInList,
  setWatchlist,
  unmarkWatched,
  snapshotOf,
  useItem,
  useLists,
  useMembership
} from '../lib/library'
import type { MediaSummary } from '../lib/tmdb'
import { ASPECTS, fmtScore, levelLabel, type RatingParts } from '../lib/rating'
import RatingWizard from './RatingWizard'
import { SOURCE_LABEL } from '../lib/importers'
import { IconCheck, IconEye, IconList, IconPlus } from './Icons'

export default function ItemActions({ media }: { media: MediaSummary }) {
  const { user, enabled } = useAuth()
  const loc = useLocation()

  if (!user) {
    return (
      <div className="actions guest">
        <p>
          {enabled ? (
            <>
              <Link to={`/login?next=${encodeURIComponent(loc.pathname)}`}>Entra</Link> para adicionar à Watchlist,
              guardar em Side-Quests, marcar como visto e dar rating.
            </>
          ) : (
            'O login ainda não está configurado nesta instalação.'
          )}
        </p>
      </div>
    )
  }
  return <SignedInActions media={media} uid={user.uid} />
}

function SignedInActions({ media, uid }: { media: MediaSummary; uid: string }) {
  const item = useItem(media.mediaType, media.id)
  const lists = useLists()
  const member = useMembership(media.mediaType, media.id, lists)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [showLists, setShowLists] = useState(false)
  const [newName, setNewName] = useState('')
  const [rating, setRatingOpen] = useState(false)
  const snap = snapshotOf(media)
  // Nas séries, vê-se e avalia-se por temporada (ver SeriesRating e a página da temporada).
  const isTv = media.mediaType === 'tv'

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const addNewList = (e: FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    run(async () => {
      const id = await createList(uid, name)
      await setInList(uid, id, snap, true)
      setNewName('')
    })
  }

  return (
    <div className="actions">
      <div className="action-buttons">
        <button
          className={`btn ${item?.inWatchlist ? 'active' : ''}`}
          disabled={busy}
          onClick={() => run(() => setWatchlist(uid, snap, !item?.inWatchlist))}
        >
          {item?.inWatchlist ? <><IconCheck width={18} height={18} /> Na Watchlist</> : <><IconPlus width={18} height={18} /> Watchlist</>}
        </button>
        {!isTv && <button
          className={`btn ${item?.watched ? 'active' : ''}`}
          disabled={busy}
          title={item?.watched ? 'Desmarcar como visto (apaga a avaliação)' : undefined}
          onClick={() => (item?.watched ? run(() => unmarkWatched(uid, snap)) : setRatingOpen(true))}
        >
          <IconEye width={18} height={18} /> {item?.watched ? 'Visto' : 'Marcar como visto'}
        </button>}
        <button className={`btn ${member.size ? 'active' : ''}`} onClick={() => setShowLists((v) => !v)}>
          <IconList width={18} height={18} /> Side-Quests{member.size ? ` (${member.size})` : ''}
        </button>
      </div>

      {!isTv && <div className="rating-box">
        <span className="label">A tua avaliação</span>
        {item?.watched && item.rating != null ? (
          <>
            <span className="rating-value">{fmtScore(item.rating)}<span className="muted">/10</span></span>
            {item.ratingParts && (
              <span className="rating-parts">
                {ASPECTS.map((a) => (
                  <span key={a.id}>
                    {a.label}: <strong>{levelLabel(item.ratingParts![a.id])}</strong>
                  </span>
                ))}
              </span>
            )}
            {item.ratingSource && !item.ratingParts && (
              <span className="muted small">Importada do {SOURCE_LABEL[item.ratingSource as keyof typeof SOURCE_LABEL] ?? item.ratingSource}.</span>
            )}
            <button className="linkish" onClick={() => setRatingOpen(true)}>{item.ratingParts ? 'Rever avaliação' : 'Avaliar por fases'}</button>
          </>
        ) : item?.watched ? (
          <button className="btn small" onClick={() => setRatingOpen(true)}>Avaliar agora</button>
        ) : (
          <span className="muted small">Só podes avaliar depois de marcares como visto.</span>
        )}
      </div>}

      {rating && (
        <RatingWizard
          title={media.title}
          initial={item?.ratingParts}
          onCancel={() => setRatingOpen(false)}
          onConfirm={(parts: RatingParts) =>
            run(async () => {
              await markWatched(uid, snap, parts, Boolean(item?.watched))
              setRatingOpen(false)
            })
          }
        />
      )}

      {showLists && (
        <div className="lists-panel">
          {lists?.length === 0 && <p className="muted">Ainda não tens Side-Quests. Cria a primeira:</p>}
          <ul>
            {lists?.map((l) => (
              <li key={l.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={member.has(l.id)}
                    disabled={busy}
                    onChange={(e) => run(() => setInList(uid, l.id, snap, e.target.checked))}
                  />
                  {l.name} <span className="muted">({l.count})</span>
                </label>
              </li>
            ))}
          </ul>
          <form onSubmit={addNewList} className="inline-form">
            <input placeholder="Nova Side-Quest…" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} />
            <button className="btn small" disabled={busy || !newName.trim()}>Criar e adicionar</button>
          </form>
        </div>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  )
}
