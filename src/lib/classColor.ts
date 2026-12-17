import { useEffect } from 'react'
import type { GenreId } from './classData'

/** Cor do campo (3.º género): tons sóbrios, de brasão. */
export const FIELD: Record<GenreId, string> = {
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

const hex2hsl = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

const hsl = (h: number, s: number, l: number) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`

/**
 * Cor de destaque da classe, a partir da cor do brasão (3.º género).
 * O campo do brasão é escuro; aqui sobe-se a luz para três tons legíveis sobre o fundo:
 * base (linhas e molduras), hi (texto) e lo (fundos).
 */
export function classAccent(g: GenreId) {
  const [h, s0] = hex2hsl(FIELD[g])
  const s = Math.min(0.6, Math.max(0.2, s0 * 1.5))
  return { base: hsl(h, s, 0.4), hi: hsl(h, s, 0.64), lo: hsl(h, s, 0.16), soft: hsl(h, s * 0.6, 0.82) }
}

/** Põe a cor da classe nas variáveis --cls*; sem classe fica o bronze definido em palette.css. */
export function useClassAccent(g: GenreId | undefined) {
  useEffect(() => {
    const root = document.documentElement.style
    const names = ['--cls', '--cls-hi', '--cls-lo', '--cls-soft']
    if (!g) {
      names.forEach((n) => root.removeProperty(n))
      return
    }
    const a = classAccent(g)
    ;[a.base, a.hi, a.lo, a.soft].forEach((v, i) => root.setProperty(names[i], v))
  }, [g])
}
