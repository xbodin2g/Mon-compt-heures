/* Réseau en priorité, cache en repli hors-ligne.
   + réception des fichiers partagés (Excel ou CSV) via Web Share Target. */

const CACHE_NAME   = 'compt-heures-v6';
const SHARED_CACHE = 'compt-heures-shared-v1';

const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './vendor/xlsx.full.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(APP_SHELL.map((url) => cache.add(url).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SHARED_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if(event.request.method === 'POST' && url.pathname.endsWith('/share-target')){
    event.respondWith(handleSharedFile(event));
    return;
  }

  if(event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request).then((resp) => {
      if(resp && resp.status === 200){
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(()=>{});
      }
      return resp;
    }).catch(() => caches.match(event.request))
  );
});

async function handleSharedFile(event){
  try{
    const formData = await event.request.formData();

    let file = formData.get('planning');

    if(!file){
      for(const value of formData.values()){
        if(value instanceof File){ file = value; break; }
      }
    }

    if(file){
      const cache = await caches.open(SHARED_CACHE);
      await cache.delete('./shared/file');

      const headers = new Headers();
      headers.set('Content-Type', file.type || 'application/octet-stream');

      try{
        headers.set('X-File-Name', encodeURIComponent(file.name || ''));
      }catch(e){}

      await cache.put('./shared/file', new Response(file, { headers }));
    }
  }catch(err){
    console.error('Erreur share target :', err);
  }

  const target = new URL('./index.html?import=shared', event.request.url);
  return Response.redirect(target.toString(), 303);
}