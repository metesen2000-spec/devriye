const CACHE = "devriye-phase3-v14";
const CORE = [
 "./","./index.html","./legacy.html","./manifest.webmanifest","./src/app.js","./src/db.js","./src/repository.js","./src/geo.js","./src/field-rules.js","./src/field-services.js","./src/vendor/jsQR.js","./src/vendor/mgrs.esm.js","./src/vendor/qrcode.js","./src/vendor/qrcode_UTF8.js","./src/styles.css",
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
