// Flotte BF service worker. De versie wordt gezet door tools/publish.mjs.
const VERSION='1.2.0';
const CACHE='flotte-bf-'+VERSION;
const SHELL=['./','./index.html','./guide.html','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const save=(r,res)=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res};
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  if(/version\.json$/.test(new URL(r.url).pathname))return; // updatecheck altijd via internet
  // pagina's: eerst internet (zo komt een update meteen binnen), zonder internet de opgeslagen versie
  if(r.mode==='navigate'||/\.html$|\/$/.test(new URL(r.url).pathname)){
    e.respondWith(Promise.race([fetch(r,{cache:'no-cache'}).then(res=>save(r,res)),new Promise((_,no)=>setTimeout(no,5000))])
      .catch(()=>caches.match(r,{ignoreSearch:true}).then(hit=>hit||caches.match('./index.html'))));
    return;
  }
  // iconen en manifest: eerst uit de cache
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(res=>save(r,res))));
});
