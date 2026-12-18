const scope=self.registration.scope;
const prefix='cubiio-studio:'+scope+':';
const current=prefix+'0.9.12-e4dbd76123bff3b2f59a';
const assets=['index.html','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'].map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(current);
  await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==current);
  await Promise.all(old.map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const path=url.origin+url.pathname;
  const asset=path===scope?assets[0]:path;
  if(!assets.includes(asset))return;
  event.respondWith((async()=>{
    const cache=await caches.open(current);
    return (await cache.match(asset)) || fetch(event.request);
  })());
});
