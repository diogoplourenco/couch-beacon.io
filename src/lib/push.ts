import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { app, config, db, firebaseConfigured } from './firebase'
import { isDemo } from './demo'

/*
 * Avisos push, mesmo com a app fechada.
 * Cada dispositivo que ativa os avisos guarda o seu token em users/{uid}/devices/{id}.
 * Um trabalho agendado no GitHub (.github/workflows/notify.yml) vê as novidades e envia os avisos.
 * Precisa de VITE_FIREBASE_VAPID_KEY (chave Web Push do Firebase) no build.
 */

const VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
export const pushConfigured = firebaseConfigured && Boolean(VAPID)
const flag = (uid: string) => `cb.push.${uid}`

export const pushEnabledHere = (uid: string) => localStorage.getItem(flag(uid)) != null

async function deviceId(token: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function registration() {
  const base = import.meta.env.BASE_URL
  return navigator.serviceWorker.register(`${base}firebase-messaging-sw.js?config=${encodeURIComponent(JSON.stringify(config))}`, { scope: `${base}fcm/` })
}

export async function enablePush(uid: string) {
  if (isDemo()) throw new Error('Os avisos push precisam de uma conta a sério (não funcionam no modo de teste).')
  if (!pushConfigured || !app || !db) throw new Error('Os avisos push ainda não estão configurados nesta instalação.')
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging')
  if (!(await isSupported())) throw new Error('Este browser não suporta avisos push. No iPhone, adiciona primeiro a app ao ecrã principal.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Os avisos ficaram bloqueados. Podes autorizá-los nas definições do browser.')
  const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: await registration() })
  const id = await deviceId(token)
  await setDoc(doc(db, 'users', uid, 'devices', id), {
    token,
    createdAt: serverTimestamp(),
    agent: navigator.userAgent.slice(0, 160),
    site: location.origin + import.meta.env.BASE_URL
  })
  localStorage.setItem(flag(uid), id)
}

export async function disablePush(uid: string) {
  const id = localStorage.getItem(flag(uid))
  localStorage.removeItem(flag(uid))
  if (!app || !db) return
  try {
    const { getMessaging, deleteToken } = await import('firebase/messaging')
    await deleteToken(getMessaging(app))
  } catch {
    /* já não havia token */
  }
  if (id) await deleteDoc(doc(db, 'users', uid, 'devices', id))
}
