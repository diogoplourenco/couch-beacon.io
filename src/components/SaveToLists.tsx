import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { addManyToList, createList, snapshotOf, useLists } from '../lib/library'
import type { MediaSummary } from '../lib/tmdb'
import { IconList } from './Icons'

/** Copia os títulos de uma Quest para as Side-Quests do utilizador: numa nova ou numa que já exista. */
export default function SaveToLists({ name, items, source }: { name: string; items: MediaSummary[] | null; source: string }) {
  const { user } = useAuth()
  const loc = useLocation()
  const lists = useLists()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; listId?: string } | null>(null)

  if (!user)
    return (
      <p className="small muted save-lists-guest">
        <Link to={`/login?next=${encodeURIComponent(loc.pathname)}`}>Entra</Link> para acompanhares o progresso e copiares esta Quest para as tuas Side-Quests.
      </p>
    )

  const ready = Boolean(items?.length)
  const run = async (fn: () => Promise<{ text: string; listId?: string }>) => {
    setBusy(true)
    setMsg(null)
    try {
      setMsg(await fn())
      setOpen(false)
    } catch (e) {
      setMsg({ text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const snaps = () => (items ?? []).map(snapshotOf)

  const asNew = () =>
    run(async () => {
      const id = await createList(user.uid, name, `Criada a partir da Quest ${name}.`, { ordered: true, source })
      const n = await addManyToList(user.uid, id, snaps())
      return { text: `Criei a Side-Quest “${name}” com ${n} título${n === 1 ? '' : 's'}.`, listId: id }
    })

  const intoExisting = (id: string, listName: string) =>
    run(async () => {
      const n = await addManyToList(user.uid, id, snaps())
      return {
        text: n ? `Juntei ${n} título${n === 1 ? '' : 's'} a “${listName}”.` : `Todos os títulos já estavam em “${listName}”.`,
        listId: id
      }
    })

  return (
    <div className="save-lists">
      <button className="btn" disabled={!ready || busy} onClick={() => setOpen((v) => !v)}>
        <IconList width={18} height={18} /> Copiar para uma Side-Quest
      </button>
      {open && (
        <div className="save-lists-panel">
          <button className="btn small primary" disabled={busy} onClick={asNew}>
            Criar a Side-Quest “{name}”
          </button>
          {lists && lists.length > 0 && (
            <>
              <span className="small muted">ou juntar os títulos a uma Side-Quest que já tens:</span>
              <ul>
                {lists.map((l) => (
                  <li key={l.id}>
                    <button className="linkish" disabled={busy} onClick={() => intoExisting(l.id, l.name)}>
                      {l.name}
                    </button>{' '}
                    <span className="muted small">({l.count})</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="small muted">As tuas Side-Quests são privadas: só tu as vês. A cópia não tem progresso de Quest.</p>
        </div>
      )}
      {msg && (
        <p className="small save-lists-msg">
          {msg.text} {msg.listId && <Link to={`/lists/${msg.listId}`}>Abrir Side-Quest</Link>}
        </p>
      )}
    </div>
  )
}
