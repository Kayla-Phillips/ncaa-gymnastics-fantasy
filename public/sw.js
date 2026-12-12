// Service worker: a small script the browser keeps around even when the site is closed,
// so it can show reminders. Files in public/ are served as-is (no Next.js processing).
self.addEventListener('push', (event) => {
  const { title = 'Gym fantasy', body = '', url = './' } = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', data: { url } }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? './', self.registration.scope).href;
  event.waitUntil(clients.matchAll({ type: 'window' }).then((tabs) => {
    const open = tabs.find((t) => t.url.startsWith(self.registration.scope));
    return open ? open.focus().then((t) => t.navigate(url)) : clients.openWindow(url);
  }));
});
