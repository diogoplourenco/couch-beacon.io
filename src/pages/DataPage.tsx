import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { download, letterboxdWatched, letterboxdWatchlist, makeBackup, restoreBackup, runImport, type ImportResult } from '../lib/dataio'
import { SOURCE_LABEL, parseFiles, summarize, type Parsed } from '../lib/importers'
import { useLists } from '../lib/library'
import { useTracking } from '../lib/tracking'

const today = () => new Date().toISOString().slice(0, 10)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function DataPage() {
  const { user, loading } = useAuth()
  if (loading) return <p className="muted">A carregar…</p>
  if (!user)
    return (
      <div className="empty">
        <h1>Importar e exportar</h1>
        <p>Entra para trazeres o teu histórico de outras apps ou fazeres uma cópia dos teus dados.</p>
        <Link className="btn" to="/login?next=/data">Entrar ou criar conta</Link>
      </div>
    )
  return <Data uid={user.uid} />
}

function Data({ uid }: { uid: string }) {
  const { items } = useTracking()
  const lists = useLists()
  const input = useRef<HTMLInputElement>(null)
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [restored, setRestored] = useState<{ items: number; lists: number } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (files: FileList | null) => {
    if (!files?.length) return
    setErr(null)
    setResult(null)
    setRestored(null)
    setReading(true)
    try {
      const p = await parseFiles([...files])
      if (!p.records.length && !p.backup) setErr('Não encontrei nada para importar nestes ficheiros. Confirma que são os ficheiros exportados (ZIP, CSV ou JSON).')
      setParsed(p)
    } catch (e) {
      setErr(`Não consegui ler os ficheiros: ${(e as Error).message}`)
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  const start = async () => {
    if (!parsed) return
    setBusy(true)
    setErr(null)
    try {
      if (parsed.backup) setRestored(await restoreBackup(uid, parsed.backup, lists ?? []))
      if (parsed.records.length) setResult(await runImport(uid, parsed, items ?? [], lists ?? [], (done, total) => setProgress({ done, total })))
      setParsed(null)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const backup = async () => {
    setBusy(true)
    try {
      const b = await makeBackup(uid)
      download(`couch-beacon-${today()}.json`, JSON.stringify(b, null, 2), 'application/json')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const s = parsed ? summarize(parsed.records) : null
  const movies = items?.filter((i) => i.mediaType === 'movie' && i.watched).length ?? 0
  const wl = items?.filter((i) => i.mediaType === 'movie' && i.inWatchlist && !i.watched).length ?? 0

  return (
    <div className="data-page">
      <h1 className="page-title">Importar e exportar</h1>
      <p className="lead muted">
        Traz o teu histórico do Letterboxd, do IMDb ou do Trakt, ou guarda uma cópia de tudo o que tens aqui. Nada do que já registaste é apagado:
        as avaliações que fizeste aqui ficam, e o que já viste não volta para a Watchlist.
      </p>

      <section className="data-section">
        <h2>Importar</h2>
        <div className="sources">
          <div>
            <h3>Letterboxd</h3>
            <p className="small muted">Em Settings › Data › Export your data, descarrega o ZIP e escolhe-o aqui tal como vem. Entram os filmes vistos, as notas (as estrelas passam para 0–10), o diário, a Watchlist e as tuas listas.</p>
          </div>
          <div>
            <h3>IMDb</h3>
            <p className="small muted">Na página Your Ratings, e na Watchlist ou numa lista, usa Export e descarrega o CSV na página de exportações. Entram as notas, a Watchlist e as listas, de filmes e séries.</p>
          </div>
          <div>
            <h3>Trakt</h3>
            <p className="small muted">Usa os ficheiros JSON da exportação ou da cópia de segurança do Trakt (vistos, avaliações, histórico e Watchlist), soltos ou num ZIP. Nas séries entram os episódios que viste.</p>
          </div>
          <div>
            <h3>Couch Beacon</h3>
            <p className="small muted">Uma cópia de segurança feita aqui (ficheiro JSON) repõe os teus títulos, avaliações e listas.</p>
          </div>
        </div>

        <input ref={input} type="file" accept=".zip,.csv,.json" multiple hidden onChange={(e) => pick(e.target.files)} />
        <button className="btn primary" disabled={busy || reading} onClick={() => input.current?.click()}>
          {reading ? 'A ler…' : 'Escolher ficheiros'}
        </button>

        {parsed && (parsed.records.length > 0 || parsed.backup) && s && (
          <div className="import-preview">
            <p>
              <strong>Encontrei</strong> em {[...parsed.sources].map((x) => SOURCE_LABEL[x]).join(', ')}:
            </p>
            <ul>
              {parsed.backup && <li>{plural(parsed.backup.items.length, 'título', 'títulos')} e {plural(parsed.backup.lists.length, 'lista', 'listas')} da cópia de segurança</li>}
              {s.titles > 0 && <li>{plural(s.titles, 'título', 'títulos')} para procurar</li>}
              {s.watched > 0 && <li>{plural(s.watched, 'visto', 'vistos')}</li>}
              {s.ratings > 0 && <li>{plural(s.ratings, 'avaliação', 'avaliações')}</li>}
              {s.watchlist > 0 && <li>{s.watchlist} na Watchlist</li>}
              {s.episodes > 0 && <li>{plural(s.episodes, 'episódio visto', 'episódios vistos')}</li>}
              {s.lists > 0 && <li>{plural(s.lists, 'lista', 'listas')}</li>}
            </ul>
            {parsed.skipped.length > 0 && <p className="small muted">Ignorei: {parsed.skipped.slice(0, 6).join(', ')}{parsed.skipped.length > 6 ? '…' : ''}</p>}
            <p className="small muted">As notas importadas aparecem como “importadas”. Quando quiseres, podes refazê-las aqui com a avaliação por fases.</p>
            <div className="row-actions">
              <button className="btn primary" disabled={busy} onClick={start}>{busy ? 'A importar…' : 'Importar'}</button>
              <button className="btn ghost" disabled={busy} onClick={() => setParsed(null)}>Cancelar</button>
            </div>
            {progress && (
              <div className="import-progress">
                <div className="bar" role="progressbar" aria-valuenow={progress.done} aria-valuemax={progress.total}>
                  <span style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                </div>
                <span className="small muted">A procurar títulos no TMDB: {progress.done} de {progress.total}</span>
              </div>
            )}
          </div>
        )}

        {(result || restored) && (
          <div className="import-result">
            {restored && <p>Cópia reposta: {plural(restored.items, 'título', 'títulos')} e {plural(restored.lists, 'lista', 'listas')}.</p>}
            {result && (
              <>
                <p>
                  <strong>Importação concluída.</strong> {plural(result.titles, 'título atualizado', 'títulos atualizados')}: {result.watched} vistos, {result.ratings} notas, {result.watchlist} na Watchlist
                  {result.episodes ? `, ${result.episodes} episódios` : ''}
                  {result.lists ? `, ${plural(result.lists, 'lista', 'listas')}` : ''}.
                </p>
                {result.notFound.length > 0 && (
                  <details>
                    <summary>{plural(result.notFound.length, 'título não encontrado', 'títulos não encontrados')} no TMDB</summary>
                    <ul className="small muted">
                      {result.notFound.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  </details>
                )}
              </>
            )}
            <Link to="/library">Ver a biblioteca</Link>
          </div>
        )}
        {err && <p className="error">{err}</p>}
      </section>

      <section className="data-section">
        <h2>Exportar</h2>
        <div className="sources">
          <div>
            <h3>Cópia de segurança</h3>
            <p className="small muted">Tudo: Watchlist, vistos, avaliações por fases, episódios e listas, num ficheiro JSON que podes importar aqui mais tarde.</p>
            <button className="btn" disabled={busy || !items} onClick={backup}>Descarregar cópia (JSON)</button>
          </div>
          <div>
            <h3>Para o Letterboxd</h3>
            <p className="small muted">CSV com o id do TMDB, que o importador do Letterboxd reconhece. Os filmes vistos levam a data e a nota.</p>
            <div className="row-actions">
              <button className="btn" disabled={!movies} onClick={() => download(`letterboxd-vistos-${today()}.csv`, letterboxdWatched(items ?? []), 'text/csv')}>
                Filmes vistos ({movies})
              </button>
              <button className="btn" disabled={!wl} onClick={() => download(`letterboxd-watchlist-${today()}.csv`, letterboxdWatchlist(items ?? []), 'text/csv')}>
                Watchlist ({wl})
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
