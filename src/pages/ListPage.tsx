import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Grid from '../components/Grid'
import PosterCard from '../components/PosterCard'
import { useAuth } from '../lib/auth'
import { deleteList, renameList, setInList, useList } from '../lib/library'
import { seenCount, useWatchedKeys } from '../lib/quests'

export default function ListPage() {
  const id = useParams().id!
  const { user, loading } = useAuth()
  const { list, entries } = useList(id)
  const nav = useNavigate()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const watched = useWatchedKeys()

  if (loading) return <p className="muted">A carregar…</p>
  if (!user) return <p className="empty"><Link to="/login">Entra</Link> para ver as tuas Side-Quests.</p>
  if (list === undefined) return <p className="muted">A carregar…</p>
  if (list === null) return <p className="empty">Side-Quest não encontrada. <Link to="/library?tab=lists">Voltar</Link></p>

  return (
    <div>
      <Link to="/library?tab=lists" className="back">← As minhas Side-Quests</Link>
      {editing ? (
        <form
          className="edit-list"
          onSubmit={async (e) => {
            e.preventDefault()
            await renameList(user.uid, id, name || list.name, desc)
            setEditing(false)
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrição (opcional)" maxLength={500} />
          <div className="action-buttons">
            <button className="btn">Guardar</button>
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </form>
      ) : (
        <>
          <p className="eyebrow">Side-Quest</p>
          <h1 className="page-title">{list.name}</h1>
          {entries && entries.length > 0 && watched && (
            <p className="muted">
              {entries.length} título{entries.length === 1 ? '' : 's'} · já viste {seenCount(entries, watched)}
            </p>
          )}
          {list.description && <p className="overview">{list.description}</p>}
          <div className="action-buttons">
            <button className="btn small ghost" onClick={() => { setName(list.name); setDesc(list.description); setEditing(true) }}>Editar</button>
            {confirmDel ? (
              <>
                <span>Apagar a Side-Quest?</span>
                <button className="btn small danger" onClick={async () => { await deleteList(user.uid, id); nav('/library?tab=lists') }}>Sim, apagar</button>
                <button className="btn small ghost" onClick={() => setConfirmDel(false)}>Não</button>
              </>
            ) : (
              <button className="btn small ghost" onClick={() => setConfirmDel(true)}>Apagar Side-Quest</button>
            )}
          </div>
        </>
      )}
      {!entries ? (
        <p className="muted">A carregar…</p>
      ) : entries.length === 0 ? (
        <p className="empty">Esta Side-Quest está vazia. Abre um filme ou série e usa o botão “Side-Quests”.</p>
      ) : (
        <Grid>
          {entries.map((e) => (
            <div key={e.key} className="removable">
              <PosterCard id={e.tmdbId} mediaType={e.mediaType} title={e.title} posterPath={e.posterPath} year={e.year} />
              <button className="remove" title="Remover da Side-Quest" onClick={() => setInList(user.uid, id, e, false)}>✕</button>
            </div>
          ))}
        </Grid>
      )}
    </div>
  )
}
