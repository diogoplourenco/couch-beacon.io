import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useOnPlatforms } from '../lib/availability'
import { usePrefs } from '../lib/prefs'
import { suggestFor } from '../lib/recommend'
import { discoverOn, type MediaSummary } from '../lib/tmdb'
import { useTracking } from '../lib/tracking'
import { useAsync } from '../lib/useAsync'
import { Row } from './Grid'
import PosterCard from './PosterCard'
import ProviderBadges from './ProviderBadges'

/** Linhas pessoais da página inicial: sugestões a partir das avaliações e o que é popular nas tuas plataformas. */
export default function ForYou() {
  const { user } = useAuth()
  const { items, metas, metasLoading } = useTracking()
  const { prefs, save, mine } = usePrefs()
  const ratedKey = items?.filter((i) => i.rating != null).map((i) => `${i.key}:${i.rating}`).join(',') ?? ''
  const ownedKey = items?.length ?? 0
  const sugg = useAsync(
    () => (items && !metasLoading ? suggestFor(items, metas) : Promise.resolve(null)),
    [ratedKey, ownedKey, metasLoading]
  )
  const list = sugg.data ?? null
  const avail = useOnPlatforms(list?.map((s) => s.media) ?? null, mine)
  const onlyMine = prefs.onlyMine && mine.size > 0
  const shown = list ? (onlyMine && avail ? list.filter((s) => avail.get(`${s.media.mediaType}_${s.media.id}`)?.length) : list) : null

  const providersKey = [...mine].sort().join('|')
  const onMine = useAsync(async () => {
    if (!providersKey) return null
    const ids = providersKey.split('|').map(Number)
    const [m, t] = await Promise.all([discoverOn('movie', ids), discoverOn('tv', ids)])
    const owned = new Set(items?.map((i) => i.key))
    const mixed: MediaSummary[] = []
    for (let i = 0; i < Math.max(m.length, t.length); i++) for (const x of [m[i], t[i]]) if (x && !owned.has(`${x.mediaType}_${x.id}`)) mixed.push(x)
    return mixed.slice(0, 20)
  }, [providersKey, ownedKey])

  if (!user) return null
  const hasRatings = Boolean(ratedKey)

  return (
    <>
      {hasRatings && mine.size > 0 && (
        <div className="filters for-you-filter">
          <button className={`chip ${onlyMine ? 'on' : ''}`} onClick={() => save({ onlyMine: !prefs.onlyMine })}>Só nas minhas plataformas</button>
        </div>
      )}
      {!hasRatings || (shown && !shown.length && (!onlyMine || avail)) ? (
        <section className="row">
          <h2>Para ti</h2>
          <p className="muted small">
            {!hasRatings ? (
              <>Avalia alguns títulos que já viste (ou importa o teu histórico em <Link to="/data">Importar e exportar</Link>) e as sugestões aparecem aqui.</>
            ) : (
              'Nenhuma sugestão está agora nas tuas plataformas.'
            )}
          </p>
        </section>
      ) : (
        <Row title="Para ti">
          {!shown || (onlyMine && !avail)
            ? Array.from({ length: 7 }, (_, i) => <div key={i} className="card skeleton"><div className="poster" /></div>)
            : shown.map((s) => (
                <div key={`${s.media.mediaType}-${s.media.id}`} className="rec">
                  <PosterCard {...s.media} sub={s.reason} />
                  <ProviderBadges providers={avail?.get(`${s.media.mediaType}_${s.media.id}`)} />
                </div>
              ))}
        </Row>
      )}
      {mine.size > 0 ? (
        <Row title="Popular nas tuas plataformas">
          {onMine.loading && Array.from({ length: 7 }, (_, i) => <div key={i} className="card skeleton"><div className="poster" /></div>)}
          {onMine.data?.map((m) => <PosterCard key={`${m.mediaType}-${m.id}`} {...m} />)}
        </Row>
      ) : (
        <p className="small muted row-note">
          <Link to="/platforms">Escolhe as plataformas que subscreves</Link> para veres o que está disponível para ti.
        </p>
      )}
    </>
  )
}
