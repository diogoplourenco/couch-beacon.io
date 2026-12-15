/*
 * Avisos push do Couch Beacon. Corre no GitHub Actions (.github/workflows/notify.yml), algumas vezes por dia.
 *
 * Para cada utilizador com dispositivos registados (users/{uid}/devices):
 *  - episódio novo de uma série que acompanha e ainda não marcou como visto;
 *  - filme da Watchlist que estreou nos últimos dias;
 *  - título da Watchlist que chegou a uma das plataformas que escolheu.
 * O que já foi avisado fica em users/{uid}/meta/push, para não repetir.
 *
 * Variáveis: FIREBASE_SERVICE_ACCOUNT (JSON da conta de serviço), TMDB_TOKEN ou TMDB_API_KEY,
 * SITE_URL (endereço da app). DRY_RUN=1 mostra os avisos sem os enviar.
 */
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

const env = process.env
const DRY = env.DRY_RUN === '1'
const TMDB = env.TMDB_BASE || 'https://api.themoviedb.org/3'
const REGION = env.TMDB_REGION || 'PT'
const SITE = (env.SITE_URL || '').replace(/\/?$/, '/')
const DAY = 86400000
const iso = (t) => new Date(t).toISOString().slice(0, 10)

if (env.FIREBASE_SERVICE_ACCOUNT) initializeApp({ credential: cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)) })
else initializeApp({ projectId: env.GCLOUD_PROJECT || 'demo-couch-beacon' }) // emulador (FIRESTORE_EMULATOR_HOST)
const db = getFirestore()

const cache = new Map()
async function tmdb(path) {
  if (cache.has(path)) return cache.get(path)
  const url = new URL(TMDB + path)
  url.searchParams.set('language', 'pt-PT')
  if (!env.TMDB_TOKEN && env.TMDB_API_KEY) url.searchParams.set('api_key', env.TMDB_API_KEY)
  const p = fetch(url, { headers: env.TMDB_TOKEN ? { Authorization: `Bearer ${env.TMDB_TOKEN}` } : {} }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  cache.set(path, p)
  return p
}

async function eventsFor(uid, items, prefs, state) {
  const today = iso(Date.now())
  const recent = iso(Date.now() - 3 * DAY)
  const out = []
  const mine = new Set(prefs?.providers ?? [])
  const base = state.base ?? null
  const nextBase = { ...(base ?? {}) }

  for (const doc of items) {
    const i = doc.data()
    const key = doc.id
    const type = i.mediaType
    const following = type === 'tv' && (i.inWatchlist || i.watched || Object.keys(i.seen ?? {}).length > 0)
    const wanted = i.inWatchlist && !i.watched
    if (!following && !wanted) continue

    if (following) {
      const m = await tmdb(`/tv/${i.tmdbId}`)
      const l = m?.last_episode_to_air
      if (l?.air_date && l.air_date >= recent && l.air_date <= today && !(`s${l.season_number}e${l.episode_number}` in (i.seen ?? {})))
        out.push({ id: `${key}:s${l.season_number}e${l.episode_number}`, title: i.title, text: `Novo episódio: T${l.season_number} E${l.episode_number}`, path: `#/tv/${i.tmdbId}` })
    }
    if (wanted && type === 'movie') {
      const m = await tmdb(`/movie/${i.tmdbId}`)
      if (m?.release_date && m.release_date >= recent && m.release_date <= today)
        out.push({ id: `${key}:${m.release_date}`, title: i.title, text: 'Já estreou', path: `#/movie/${i.tmdbId}` })
    }
    if (wanted && mine.size) {
      const p = (await tmdb(`/${type}/${i.tmdbId}/watch/providers`))?.results?.[REGION]
      const here = [...(p?.flatrate ?? []), ...(p?.free ?? []), ...(p?.ads ?? [])].filter((x) => mine.has(x.provider_id))
      const before = new Set(nextBase[key] ?? [])
      if (base && key in base)
        for (const x of here) if (!before.has(x.provider_id)) out.push({ id: `${key}:prov:${x.provider_id}`, title: i.title, text: `Chegou à ${x.provider_name}`, path: `#/${type}/${i.tmdbId}` })
      nextBase[key] = [...new Set([...before, ...here.map((x) => x.provider_id)])]
    }
  }
  return { events: out, base: nextBase }
}

async function main() {
  const devices = await db.collectionGroup('devices').get()
  const byUser = new Map()
  for (const d of devices.docs) {
    const uid = d.ref.parent.parent?.id
    if (!uid || !d.data().token) continue
    byUser.set(uid, [...(byUser.get(uid) ?? []), d])
  }
  console.log(`${byUser.size} utilizador(es) com avisos ativos`)

  for (const [uid, devs] of byUser) {
    const user = db.collection('users').doc(uid)
    const [items, prefsDoc, stateDoc] = await Promise.all([user.collection('items').get(), user.collection('settings').doc('prefs').get(), user.collection('meta').doc('push').get()])
    const state = stateDoc.data() ?? {}
    const sent = new Set(state.sent ?? [])
    const { events, base } = await eventsFor(uid, items.docs, prefsDoc.data(), state)
    const fresh = events.filter((e) => !sent.has(e.id))
    if (fresh.length) {
      const title = fresh.length === 1 ? fresh[0].title : `${fresh.length} novidades na tua biblioteca`
      const body = fresh.length === 1 ? fresh[0].text : fresh.slice(0, 4).map((e) => `${e.title}: ${e.text}`).join('\n')
      const link = SITE + (fresh.length === 1 ? fresh[0].path : '#/upcoming')
      console.log(`${uid}: ${title} | ${body.replace(/\n/g, ' / ')} -> ${link}`)
      if (!DRY) {
        const res = await getMessaging().sendEachForMulticast({
          tokens: devs.map((d) => d.data().token),
          webpush: { notification: { title, body, icon: `${SITE}pwa-192x192.png`, tag: 'couch-beacon' }, fcmOptions: { link } }
        })
        // Tokens que já não existem (app desinstalada, avisos desligados) são apagados.
        res.responses.forEach((r, k) => {
          const code = r.error?.code ?? ''
          if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) devs[k].ref.delete()
        })
        console.log(`  enviados ${res.successCount}, falhados ${res.failureCount}`)
      }
      fresh.forEach((e) => sent.add(e.id))
    }
    await user.collection('meta').doc('push').set({ sent: [...sent].slice(-500), base, checkedAt: new Date() }, { merge: true })
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
