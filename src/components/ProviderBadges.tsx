import { img, type Provider } from '../lib/tmdb'

/** Logótipos pequenos das plataformas onde o título está. */
export default function ProviderBadges({ providers, max = 3 }: { providers: Provider[] | undefined; max?: number }) {
  if (!providers?.length) return null
  return (
    <span className="prov-badges" title={`Na ${providers.map((p) => p.name).join(', ')}`}>
      {providers.slice(0, max).map((p) => (p.logoPath ? <img key={p.id} src={img(p.logoPath, 'w92')!} alt={p.name} /> : null))}
    </span>
  )
}
