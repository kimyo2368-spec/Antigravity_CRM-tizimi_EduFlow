const CACHE_NAME = 'eduflow-cache-v6';
const ASSETS = [
  'index.html',
  'styles.css',
  'app.js',
  'firebase_sync.js',
  'manifest.json',
  'src/config.js',
  'src/types/index.js',
  'src/utils/helpers.js',
  'src/utils/i18n.js',
  'src/services/db.js',
  'src/services/auth.js',
  'src/modules/admins.js',
  'src/modules/aiCommandCenter.js',
  'src/modules/attendance.js',
  'src/modules/branches.js',
  'src/modules/calendar.js',
  'src/modules/certificates.js',
  'src/modules/dashboard.js',
  'src/modules/employeeAttendance.js',
  'src/modules/finance.js',
  'src/modules/groups.js',
  'src/modules/homework.js',
  'src/modules/leads.js',
  'src/modules/monitoring.js',
  'src/modules/payments.js',
  'src/modules/reports.js',
  'src/modules/settings.js',
  'src/modules/students.js',
  'src/modules/teachers.js',
  'src/modules/telegramBot.js'
];

self.addEventListener('install', event => {
  // Do not force skipWaiting during install when an old controller exists; app.js prompts user via SKIP_WAITING
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS);
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  // Only handle GET requests on same origin; network-first keeps ES modules consistent and falls back to cache offline
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }
  event.respondWith(
    fetch(event.request).then(networkResponse => {
      if (networkResponse && networkResponse.status === 200) {
        const responseClone = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
      }
      return networkResponse;
    }).catch(() => {
      return caches.match(event.request, { ignoreSearch: true });
    })
  );
});

// FIX: Listen for SKIP_WAITING message to trigger self.skipWaiting() (v2.4.0 Option B)
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
