/**
 * Notificaciones Web Push SÓLO para el panel del dueño.
 * Notification.requestPermission() se llama únicamente desde enablePush(), que sólo usa el botón
 * "Activar notificaciones en este teléfono / computador" del panel (misma lógica en celular y PC). La vista pública nunca importa este módulo.
 */
import { deletePushSubscription, getVapidPublicKey, remoteEnabled, savePushSubscription, sendTestPush } from './remote';

export type PushState = 'checking' | 'no-server' | 'insecure' | 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register('./sw.js');
  return navigator.serviceWorker.ready;
}

export async function getPushState(): Promise<PushState> {
  if (!remoteEnabled) return 'no-server';
  if (!window.isSecureContext) return 'insecure'; // push exige HTTPS (o localhost)
  if (!supported()) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Llamar SÓLO dentro del toque del dueño en el botón (los navegadores lo exigen) */
export async function enablePush(): Promise<void> {
  if (!supported()) throw new Error('Este navegador no permite notificaciones');
  const perm = await Notification.requestPermission(); // primero, para no perder el gesto del usuario
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Bloqueaste las notificaciones: actívalas en los ajustes del sitio' : 'No se dio permiso');
  const key = await getVapidPublicKey();
  if (!key) throw new Error('Falta publicar la Edge Function "notify-new-order" con sus claves (ver README)');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await savePushSubscription(j);
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await deletePushSubscription(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
}

export const testPush = sendTestPush;
