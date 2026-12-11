import type { ReactNode } from 'react'

export default function Grid({ children }: { children: ReactNode }) {
  return <div className="grid">{children}</div>
}

export function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="row">
      <h2>{title}</h2>
      <div className="row-scroll">{children}</div>
    </section>
  )
}
