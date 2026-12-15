import { useId } from 'react'
import { GENRE_ORDER, type GenreId } from '../lib/classData'

/*
 * Emblema da classe, gerado em SVG por camadas:
 *  - o género n.º 1 (arquétipo) dá a forma do brasão: 6 formas x 3 remates do topo = 18 silhuetas;
 *  - o 2.º género dá o símbolo ao centro;
 *  - o 3.º dá a cor do campo e o padrão.
 * O emblema ganha detalhe com o nível de classe: orla interior (5), moldura dourada (10),
 * coroa (15) e moldura dupla com coroa cheia (20).
 */

const VB = '-12 -26 124 156'
const GOLD = '#e9a83d'
const INK = '#f3ead8'

/** Remate do topo: termina sempre em (90, y). */
const TOPS = [
  { y0: 10, d: 'M10,10 L90,10' },
  { y0: 16, d: 'M10,16 Q50,-2 90,16' },
  { y0: 6, d: 'M10,6 L34,6 L34,13 L66,13 L66,6 L90,6' }
]

/** Laterais e base: partem de (90, y) e fecham no lado esquerdo. */
const BODIES = [
  'L90,56 Q90,96 50,116 Q10,96 10,56 Z', // clássico
  'L90,78 A40,38 0 0 1 10,78 Z', // base redonda
  'L90,42 L50,118 L10,42 Z', // amêndoa
  'L90,112 L50,96 L10,112 Z', // estandarte
  'L90,90 Q90,104 64,106 L50,118 L36,106 Q10,104 10,90 Z', // francês
  'L98,44 Q92,100 50,118 Q8,100 2,44 Z' // abaulado
]

const shapeOf = (g: GenreId) => {
  const i = GENRE_ORDER.indexOf(g)
  return TOPS[Math.floor(i / 6) % 3].d + ' ' + BODIES[i % 6]
}

/** Cor do campo (3.º género): tons sóbrios, de brasão. */
const FIELD: Record<GenreId, string> = {
  drama: '#7a2e2e',
  comedia: '#9a6b1f',
  acao: '#8c3b1f',
  thriller: '#2f4a3a',
  aventura: '#46613c',
  crime: '#3a3a44',
  scifi: '#2c4a5c',
  fantasia: '#4d4a2a',
  terror: '#2a2424',
  misterio: '#34405a',
  romance: '#8a3a4e',
  animacao: '#a0562a',
  familia: '#5a6a3a',
  documentario: '#5a5246',
  historia: '#6b5a3a',
  guerra: '#4a4e3a',
  musica: '#6a3a2a',
  faroeste: '#8a5a32'
}

/** Padrões sobre o campo (também do 3.º género). */
const PATTERNS = [
  '', // liso
  'M50,-10 H120 V140 H50 Z', // partido
  'M-10,-10 L120,120 L120,-10 Z', // em banda
  'M-10,62 H120 V140 H-10 Z', // cortado
  'M-10,120 L50,52 L120,120 L120,140 L-10,140 Z', // asna
  'M-10,30 H120 V44 H-10 Z M-10,66 H120 V80 H-10 Z M-10,102 H120 V116 H-10 Z' // faixas
]

/** Símbolo do 2.º género, desenhado a traço numa grelha de 24x24. */
const SYMBOL: Record<GenreId, string> = {
  drama: 'M12 3C12 3 5 11 5 15a7 7 0 0 0 14 0C19 11 12 3 12 3Z',
  comedia: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M7.5 13.5q4.5 5 9 0M9 9.5v.5M15 9.5v.5',
  acao: 'M13 2L4 14h7l-1 8 9-12h-7l1-8Z',
  thriller: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 1v6M12 17v6M1 12h6M17 12h6',
  aventura: 'M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z',
  crime: 'M3 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10 12L20 2M16 6l3 3M18.5 3.5l2 2',
  scifi: 'M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M2 15.5c-1-2 8-7 16-8.5c3-.5 4.5 0 4 1.5',
  fantasia: 'M15 3a9 9 0 1 0 6 15a7 7 0 1 1-6-15Z',
  terror: 'M5 11a7 7 0 1 1 14 0v4h-3v4H8v-4H5ZM8 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M13 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  misterio: 'M9 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M10.5 10.5L9 20h6l-1.5-9.5',
  romance: 'M12 20C4 14 3 10 3 8a4.5 4.5 0 0 1 9-1a4.5 4.5 0 0 1 9 1c0 2-1 6-9 12Z',
  animacao: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8Z',
  familia: 'M3 11L12 3l9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
  documentario: 'M3 5c3-1 6-1 9 1c3-2 6-2 9-1v14c-3-1-6-1-9 1c-3-2-6-2-9-1ZM12 6v14',
  historia: 'M4 5h16M5 3h14M7 5v14M12 5v14M17 5v14M4 19h16M3 21h18',
  guerra: 'M4 4l14 14M20 4L6 18M15 21l6-6M3 15l6 6',
  musica: 'M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M9 18V5l11-2v12M20 15a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  faroeste: 'M6 21V11a6 6 0 0 1 12 0v10M4 21h4M16 21h4'
}

/** Patamares em que o emblema muda. */
export const EMBLEM_TIERS = [1, 5, 10, 15, 20]

export default function ClassEmblem({
  genres,
  level = 1,
  size = 72,
  title
}: {
  /** Arquétipo, símbolo, cor. null = ainda sem classe. */
  genres: [GenreId, GenreId, GenreId] | null
  level?: number
  size?: number
  title?: string
}) {
  const id = useId().replace(/:/g, '')
  const h = (size * 156) / 124
  if (!genres)
    return (
      <svg viewBox={VB} width={size} height={h} role="img" aria-label={title ?? 'Ainda sem classe'} className="emblem" style={{ display: 'block', flex: 'none' }}>
        <path d={TOPS[0].d + ' ' + BODIES[0]} fill="none" stroke="#6b6358" strokeWidth="2.5" strokeDasharray="6 5" />
      </svg>
    )

  const [a, b, c] = genres
  const shape = shapeOf(a)
  const pattern = PATTERNS[GENRE_ORDER.indexOf(c) % PATTERNS.length]
  const frame = level >= 10 ? GOLD : '#6b6358'

  return (
    <svg viewBox={VB} width={size} height={h} role="img" aria-label={title} className="emblem" style={{ display: 'block', flex: 'none' }}>
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={`c${id}`}>
          <path d={shape} />
        </clipPath>
      </defs>

      {/* Nível 20: moldura exterior dupla. */}
      {level >= 20 && <path d={shape} fill="none" stroke={GOLD} strokeWidth="2" transform="translate(50 60) scale(1.12) translate(-50 -60)" />}

      {/* Campo e padrão. */}
      <path d={shape} fill={FIELD[c]} />
      {pattern && <path d={pattern} fill="#000" fillOpacity=".28" clipPath={`url(#c${id})`} />}

      {/* Nível 5: orla interior. */}
      {level >= 5 && (
        <path d={shape} fill="none" stroke={INK} strokeOpacity=".6" strokeWidth="2" transform="translate(50 60) scale(.86) translate(-50 -60)" />
      )}

      {/* Símbolo. */}
      <g transform="translate(24.8 34) scale(2.1)">
        <path d={SYMBOL[b]} fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Moldura: dourada a partir do nível 10. */}
      <path d={shape} fill="none" stroke={frame} strokeWidth={level >= 10 ? 4 : 2.5} strokeLinejoin="round" />

      {/* Nível 15: coroa (cheia no nível 20). */}
      {level >= 15 && (
        <path
          d="M30,-4 L34,-20 L42,-9 L50,-24 L58,-9 L66,-20 L70,-4 Z"
          fill={level >= 20 ? GOLD : 'none'}
          stroke={GOLD}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
