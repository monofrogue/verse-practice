const cacheName='verse-practice-1.9.0:'+self.registration.scope;
const paths=['./','index.html','lomov.html','chubukov.html','gutenberg-license.txt','app.js','engine.js','records.js','listening.js','quatrains.js','typos.js','continued.js','lomov-text.js','lomov-acting.js','catalog.js','plays.js','collections.js','library.js','poems.js','vendor/fsrs.js','style.css','app.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(paths))));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  if(event.request.method==='GET' && event.request.url.startsWith(self.registration.scope)){
    event.respondWith(caches.open(cacheName).then(async cache=>{
      const cached=await cache.match(event.request.url);
      return cached||fetch(event.request);
    }));
  }
});
