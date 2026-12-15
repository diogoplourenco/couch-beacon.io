/*
 * Avisos push do Couch Beacon (Firebase Cloud Messaging).
 * A configuração pública do Firebase chega no endereço deste ficheiro (?config=...),
 * por isso não há nada para editar aqui. Os scripts do Firebase são copiados para fcm/ no build.
 */
importScripts('fcm/firebase-app-compat.js', 'fcm/firebase-messaging-compat.js')

const config = JSON.parse(new URL(self.location.href).searchParams.get('config') || '{}')
firebase.initializeApp(config)
// As mensagens trazem "notification", por isso o Firebase mostra-as sozinho e abre o link ao tocar.
firebase.messaging()
