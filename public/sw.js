// public/sw.js — Service Worker for Miorița Offline PWA
const CACHE_NAME = 'miorita-cache-v8';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/art/mascot.jpg',
  '/art/icon-192.png',
  '/art/icon-512.png',
  '/art/moodboard.jpg',
  '/art/village.jpg',
  '/art/romania_map.jpg',
  '/art/stations/atelierul_culori.jpg',
  '/art/stations/ecoul_munte.jpg',
  '/art/stations/fantana_posesivelor.jpg',
  '/art/stations/gradina_genuri.jpg',
  '/art/stations/moara_articole.jpg',
  '/art/stations/podul_cui.jpg',
  '/art/stations/poteca_sa.jpg',
  '/art/stations/stana_mioritei.jpg',
  '/art/stations/targul_numere.jpg',
  '/art/stations/vanatorul_englezisme.jpg',
  '/audio/word_casa.mp3',
  '/audio/phrase_casa.mp3',
  '/audio/word_tren.mp3',
  '/audio/phrase_tren.mp3',
  '/audio/word_caine.mp3',
  '/audio/phrase_caine.mp3',
  '/audio/word_scaun.mp3',
  '/audio/phrase_scaun.mp3',
  '/audio/word_carte.mp3',
  '/audio/phrase_carte.mp3',
  '/audio/word_pom.mp3',
  '/audio/phrase_pom.mp3',
  '/audio/cas_casa_bunicii.mp3',
  '/audio/cas_mamei.mp3',
  '/audio/cas_fetei.mp3',
  '/audio/cas_baiatului.mp3',
  '/audio/clq_am_8_ani.mp3',
  '/audio/clq_are_sens.mp3',
  '/audio/clq_mi_e_frig.mp3',
  '/audio/clq_dus.mp3',
  '/audio/art_cainele.mp3',
  '/audio/art_pe_masa.mp3',
  '/audio/art_baiatul.mp3',
  '/audio/art_cartea.mp3',
  '/audio/sub_vreau_sa_merg.mp3',
  '/audio/sub_trebuie_sa_mananc.mp3',
  '/audio/sub_pot_sa_ajut.mp3',
  '/audio/sub_place_sa_desenez.mp3',
  '/audio/pos_prieten_al_meu.mp3',
  '/audio/pos_carte_a_mea.mp3',
  '/audio/pos_niste_colegi_ai_mei.mp3',
  '/audio/pos_niste_jucarii_ale_mele.mp3',
  '/audio/pos_caine_al_tau.mp3',
  '/audio/num_20_de_mere.mp3',
  '/audio/num_5_carti.mp3',
  '/audio/num_35_de_oite.mp3',
  '/audio/num_12_prieteni.mp3',
  '/audio/cli_pe_ion.mp3',
  '/audio/cli_pe_maria.mp3',
  '/audio/cli_pe_tata.mp3',
  '/audio/cli_pe_bunica.mp3',
  '/audio/cli_pe_baieti.mp3',
  '/audio/agr_masina_rosie.mp3',
  '/audio/agr_caini_albi.mp3',
  '/audio/ord_creionul_albastru.mp3',
  '/audio/agr_mere_verzi.mp3',
  '/audio/ord_casa_frumoasa.mp3',
  '/audio/greet_mascot.mp3',
  '/audio/bravo.mp3',
  '/audio/minunat.mp3',
  '/audio/incearca.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      let buildAssets = [];
      try {
        const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
        if (res.ok) {
          const parsed = await res.json();
          if (Array.isArray(parsed)) {
            buildAssets = parsed.filter((item) => typeof item === 'string' && item.startsWith('/assets/'));
          }
        }
      } catch {
        // Manifest is only generated on production builds
      }
      const urlsToCache = Array.from(new Set([...STATIC_ASSETS, ...buildAssets]));
      return Promise.allSettled(urlsToCache.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET, non-HTTP(S), and all API requests (never cache auth/sync/tutor APIs)
  if (
    event.request.method !== 'GET' ||
    !url.protocol.startsWith('http') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Audio & Images: Cache-first with offline fallback
  if (url.pathname.startsWith('/audio/') || url.pathname.startsWith('/art/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        }).catch(() => new Response('Offline', { status: 503, statusText: 'Service Unavailable' }));
      })
    );
    return;
  }

  // HTML navigation & entry shell: Network-first so fresh deployments render immediately
  if (
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html'
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes.ok) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(event.request).then(
            (cached) =>
              cached ||
              caches.match('/index.html') ||
              new Response('Offline', { status: 503, statusText: 'Service Unavailable' })
          )
        )
    );
    return;
  }

  // Application code: Stale-while-revalidate with guaranteed Response fallback
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((networkRes) => {
        if (networkRes.ok) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkRes;
      }).catch(() => {
        return cached || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
      });

      return cached || fetchPromise;
    })
  );
});
