import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import {
  createList,
  setInList,
  setRating,
  setWatched,
  setWatchlist,
  snapshotOf,
  useItem,
  useLists,
  useMembership
} from '../lib/library'
import type { MediaSummary } from '../lib/tmdb'
import RatingInput from './RatingInput'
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
              guardar em listas, marcar como visto e dar rating.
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
  const snap = snapshotOf(media)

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
        <button
          className={`btn ${item?.watched ? 'active' : ''}`}
          disabled={busy}
          onClick={() => run(() => setWatched(uid, snap, !item?.watched))}
        >
          <IconEye width={18} height={18} /> {item?.watched ? 'Visto' : 'Marcar como visto'}
        </button>
        <button className={`btn ${member.size ? 'active' : ''}`} onClick={() => setShowLists((v) => !v)}>
          <IconList width={18} height={18} /> Listas{member.size ? ` (${member.size})` : ''}
        </button>
      </div>

      <div className="rating-box">
        <span className="label">O teu rating</span>
        <RatingInput value={item?.rating ?? null} disabled={busy} onChange={(v) => run(() => setRating(uid, snap, v))} />
      </div>

      {showLists && (
        <div className="lists-panel">
          {lists?.length === 0 && <p className="muted">Ainda não tens listas. Cria a primeira:</p>}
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
            <input placeholder="Nova lista…" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} />
            <button className="btn small" disabled={busy || !newName.trim()}>Criar e adicionar</button>
          </form>
        </div>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  )
}
