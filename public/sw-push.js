// PolicyGuruji CRM — Background Web Push Alarm Handler (runs even when app is closed)

self.addEventListener('push', (event) => {
  let payload = {
    title: '⏰ 5 मिनिटांत कॉल अलार्म · PolicyGuruji',
    body: 'तुमचा नियोजित लीड कॉल 5 मिनिटांत आहे. टास्क पाहण्यासाठी टॅप करा.',
    tag: 'pg_lead_alarm',
    url: '/?section=leads',
    leadId: '',
    mobileNumber: '',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const safeUrl =
    typeof payload.url === 'string' && payload.url.startsWith('/')
      ? payload.url
      : '/?section=leads';

  const options = {
    body: String(payload.body || ''),
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: String(payload.tag || 'pg_lead_alarm'),
    renotify: true,
    requireInteraction: true,
    silent: false,
    // Strong alarm-clock style vibration pattern for Android
    vibrate: [500, 200, 500, 200, 700, 200, 500, 200, 700],
    timestamp: Date.now(),
    data: {
      url: safeUrl,
      leadId: String(payload.leadId || ''),
      mobileNumber: String(payload.mobileNumber || ''),
    },
    actions: [
      { action: 'open', title: '📋 टास्क पहा' },
      { action: 'call', title: '📞 कॉल करा' },
    ],
  };

  event.waitUntil(
    self.registration.showNotification(String(payload.title || 'PolicyGuruji Alarm'), options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const baseUrl =
    typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/?section=leads';
  const targetUrl =
    event.action === 'call' && data.mobileNumber
      ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}autoCall=1`
      : baseUrl;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.postMessage({
            type: 'POLICYGURUJI_OPEN_LEAD_ALARM',
            leadId: data.leadId || '',
            autoCall: event.action === 'call',
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
