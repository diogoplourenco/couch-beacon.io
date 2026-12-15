import { useEffect, useState } from 'react'
import { streamIds, titleProviders, type MediaType, type Provider } from './tmdb'

/*
 * Em que plataformas do utilizador está cada título (incluído na subscrição, grátis ou com anúncios).
 * Os resultados ficam em cache 12 horas, por isso repetir é barato.
 */

export type Ref = { mediaType: MediaType; id: number }
export const refKeyOf = (r: Ref) => `${r.mediaType}_${r.id}`

export async function onPlatforms(refs: Ref[], mine: Set<number>): Promise<Map<string, Provider[]>> {
  const out = new Map<string, Provider[]>()
  let i = 0
  const worker = async () => {
    while (i < refs.length) {
      const r = refs[i++]
      try {
        const p = await titleProviders(r.mediaType, r.id)
        const ids = streamIds(p)
        const all = [...(p?.flatrate ?? []), ...(p?.free ?? []), ...(p?.ads ?? [])]
        const seen = new Set<number>()
        out.set(
          refKeyOf(r),
          all.filter((x) => mine.has(x.id) && ids.has(x.id) && !seen.has(x.id) && seen.add(x.id))
        )
      } catch {
        out.set(refKeyOf(r), [])
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  return out
}

/** Hook: mapa título -> plataformas do utilizador onde está. null enquanto carrega ou se não houver plataformas. */
export function useOnPlatforms(refs: Ref[] | null, mine: Set<number>) {
  const [map, setMap] = useState<Map<string, Provider[]> | null>(null)
  const key = refs?.map(refKeyOf).join(',') ?? ''
  const mineKey = [...mine].sort().join(',')
  useEffect(() => {
    if (!refs || !mine.size) return setMap(null)
    let alive = true
    setMap(null)
    onPlatforms(refs, mine).then((m) => alive && setMap(m))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mineKey])
  return map
}
