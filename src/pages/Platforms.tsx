import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconCheck } from '../components/Icons'
import { usePrefs } from '../lib/prefs'
import { img, providerCatalog } from '../lib/tmdb'
import { useAsync } from '../lib/useAsync'

/** Escolher as plataformas de streaming que subscreves. */
export default function Platforms() {
  const { prefs, save, mine } = usePrefs()
  const { data, error, loading } = useAsync(() => providerCatalog(), [])
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)

  const shown = useMemo(() => {
    const list = data ?? []
    const term = q.trim().toLowerCase()
    if (term) return list.filter((p) => p.name.toLowerCase().includes(term))
    // As mais comuns primeiro; as que escolheste aparecem sempre.
    return all ? list : list.filter((p, i) => i < 24 || mine.has(p.id))
  }, [data, q, all, mine])

  const toggle = (id: number) => save({ providers: mine.has(id) ? prefs.providers.filter((x) => x !== id) : [...prefs.providers, id] })
  const chosen = (data ?? []).filter((p) => mine.has(p.id))

  return (
    <div className="platforms">
      <h1 className="page-title">As minhas plataformas</h1>
      <p className="lead muted">
        Escolhe os serviços que subscreves. O “O que vejo hoje?”, as sugestões e os avisos passam a dar prioridade ao que consegues ver sem pagar à parte.
      </p>
      <p className="small">
        {chosen.length ? <>Escolhidas: <strong>{chosen.map((p) => p.name).join(', ')}</strong></> : <span className="muted">Ainda não escolheste nenhuma.</span>}
      </p>
      <input className="platform-search" placeholder="Procurar plataforma…" value={q} onChange={(e) => setQ(e.target.value)} />
      {loading && <p className="muted">A carregar…</p>}
      {error && <p className="error">{error}</p>}
      <ul className="platform-grid">
        {shown.map((p) => (
          <li key={p.id}>
            <button className={`platform ${mine.has(p.id) ? 'on' : ''}`} aria-pressed={mine.has(p.id)} onClick={() => toggle(p.id)}>
              {p.logoPath ? <img src={img(p.logoPath, 'w92')!} alt="" loading="lazy" /> : <span className="noprov" />}
              <span className="platform-name">{p.name}</span>
              {mine.has(p.id) && <IconCheck className="platform-check" width={16} height={16} />}
            </button>
          </li>
        ))}
      </ul>
      {!q && data && data.length > 24 && !all && (
        <button className="linkish" onClick={() => setAll(true)}>Mostrar todas ({data.length})</button>
      )}
      <p className="small muted attribution">Dados de disponibilidade da JustWatch, através do TMDB. <Link to="/tonight">Ir para “O que vejo hoje?”</Link></p>
    </div>
  )
}
