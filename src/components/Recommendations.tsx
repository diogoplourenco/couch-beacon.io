import { Link } from 'react-router-dom'
import { useOnPlatforms } from '../lib/availability'
import { usePrefs } from '../lib/prefs'
import type { MediaSummary } from '../lib/tmdb'
import PosterCard from './PosterCard'
import ProviderBadges from './ProviderBadges'

/** "Se gostaste deste", com a opção de ver só o que está nas tuas plataformas. */
export default function Recommendations({ items }: { items: MediaSummary[] }) {
  const { prefs, save, mine } = usePrefs()
  const avail = useOnPlatforms(items, mine)
  const onlyMine = prefs.onlyMine && mine.size > 0
  const shown = onlyMine && avail ? items.filter((m) => avail.get(`${m.mediaType}_${m.id}`)?.length) : items
  return (
    <section className="cast">
      <h2>Se gostaste deste</h2>
      {mine.size > 0 && (
        <div className="filters">
          <button className={`chip ${onlyMine ? 'on' : ''}`} onClick={() => save({ onlyMine: !prefs.onlyMine })}>Só nas minhas plataformas</button>
          {onlyMine && avail && <span className="small muted">{shown.length} de {items.length}</span>}
        </div>
      )}
      {onlyMine && avail && !shown.length ? (
        <p className="muted small">Nenhuma destas sugestões está nas tuas plataformas. <Link to="/platforms">Mudar plataformas</Link></p>
      ) : (
        <div className="row-scroll">
          {shown.map((r) => (
            <div key={`${r.mediaType}-${r.id}`} className="rec">
              <PosterCard {...r} />
              <ProviderBadges providers={avail?.get(`${r.mediaType}_${r.id}`)} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
