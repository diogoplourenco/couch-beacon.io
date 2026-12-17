import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Gera os ícones (favicon, PWA, maskable, apple-touch) a partir de public/icon.webp durante o build.
// O maskable e o apple-touch precisam de fundo cheio: usa-se o castanho do tema em vez do branco.
const bg = { background: '#140f0a', fit: 'contain' } as const

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.1, resizeOptions: bg },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: bg }
  },
  images: ['public/icon.webp']
})
