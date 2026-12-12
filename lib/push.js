// Turning on reminders: register the service worker, ask permission, save the subscription.
import { supabase } from './supabase';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export function pushState() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (ios && !installed) return 'install'; // iPhones only allow push for sites added to the home screen
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !VAPID || !supabase) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && localStorage.getItem('push-on') ? 'on' : 'off';
}

// The VAPID public key arrives as base64url text; the browser wants raw bytes.
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));

export async function enablePush(me) {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` });
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID) });
  const { error } = await supabase.from('push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: me.user_id, subscription: sub.toJSON() });
  if (error) throw error;
  localStorage.setItem('push-on', '1');
  return 'on';
}
