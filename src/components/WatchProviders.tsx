import { img, type Provider, type WatchProviders as WP } from '../lib/tmdb'

const GROUPS: { key: keyof Omit<WP, 'link'>; label: string }[] = [
  { key: 'flatrate', label: 'Incluído na subscrição' },
  { key: 'free', label: 'Grátis' },
  { key: 'ads', label: 'Grátis com anúncios' },
  { key: 'rent', label: 'Alugar' },
  { key: 'buy', label: 'Comprar' }
]

function Logo({ p, href }: { p: Provider; href: string }) {
  const src = img(p.logoPath, 'w92')
  return (
    <a className="provider" href={href || undefined} target="_blank" rel="noreferrer" title={p.name}>
      {src ? <img src={src} alt={p.name} loading="lazy" /> : <span>{p.name}</span>}
    </a>
  )
}

export default function WatchProviders({ providers }: { providers: WP | null }) {
  const groups = providers ? GROUPS.filter((g) => providers[g.key].length) : []
  return (
    <section className="where">
      <h2>Onde ver em Portugal</h2>
      {groups.length === 0 ? (
        <p className="muted">Não está disponível em streaming, aluguer ou compra em Portugal neste momento.</p>
      ) : (
        <div className="where-groups">
          {groups.map((g) => (
            <div key={g.key} className="where-group">
              <span className="label">{g.label}</span>
              <div className="providers">
                {providers![g.key].map((p) => <Logo key={p.id} p={p} href={providers!.link} />)}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="small muted attribution">Disponibilidade fornecida pela JustWatch.</p>
    </section>
  )
}
