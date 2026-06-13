// ── Service Worker ───────────────────────────────────────────────────────────
// ทำงานเบื้องหลังแยกจากหน้าเว็บ — รับ event 'push' ได้แม้ปิดแท็บไปแล้ว

// อัปเดต SW ให้มีผลทันทีตอน dev (ไม่ต้องรอแท็บเก่าปิด)
self.addEventListener('install', (event) => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// ── รับ push จาก server แล้วเด้งแจ้งเตือน ─────────────────────────────────────
self.addEventListener('push', (event) => {
  let data = { title: 'แจ้งเตือน', body: '', url: '/' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    if (event.data) data.body = event.data.text();
  }

  const options = {
    body: data.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [120, 60, 120],
    data: { url: data.url || '/' },
  };

  // ต้องครอบด้วย waitUntil ไม่งั้น SW อาจถูกปิดก่อนแสดงเสร็จ
  event.waitUntil(self.registration.showNotification(data.title, options));
});

// ── คลิกแจ้งเตือน → เปิด/โฟกัสหน้าเว็บ ────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // ถ้ามีแท็บเปิดอยู่แล้ว → โฟกัสแท็บนั้น
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      // ไม่มี → เปิดใหม่
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
