const CACHE = "devriye-phase2-v1";
const CORE = [
 "./","./index.html","./legacy.html","./manifest.webmanifest",
 "./src/app.js","./src/db.js","./src/repository.js","./src/field-rules.js","./src/field-services.js","./src/styles.css",
 "./vendor/mgrs.min.js","./vendor/qrcode.js","./vendor/qrcode_UTF8.js","./vendor/THIRD-PARTY-NOTICES.md",
 "./Arkaplan.PNG","./harita.PNG","./harita2.PNG","./harita3.PNG","./içkuşak.PNG","./dışkuşak.PNG","./icon.png.PNG"
];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin)return;
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
  if(response&&response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}
  return response;
 }).catch(()=>caches.match("./index.html"))));
});
