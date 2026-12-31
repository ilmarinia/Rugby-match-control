const CACHE = 'rmc-shell-v4.4-public';
const FILES = ['./','./index.html','./report-catalog.js','./report.js','./fir-ocr.js','./fir-paddle.mjs','./roster-import.js','./ocr-tesseract-6.0.1.min.js','./ocr-worker-6.0.1.min.js','./ocr-core-lstm-6.0.0.wasm.js','./ita.traineddata.gz','./style.css?v=4.5.2','./manifest.webmanifest','./mc-rugby-180.png','./mc-rugby-192.png','./mc-rugby-512.png','./BarlowCondensed-ExtraBold.ttf'];
const LOGOS = [];
const OCR_ASSETS=new Set(['paddle-fir.mjs','PP-OCRv5_mobile_det.tar','latin_PP-OCRv5_mobile_rec.tar','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c=>{await c.addAll(FILES.map(f=>new Request(new URL(f,self.location.href),{cache:'reload'})));await Promise.all(LOGOS.map(async file=>{try{await c.add(file)}catch(_){/* logo fallback remains usable */}}))}).then(()=>self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rmc-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  // External OCR libraries continue to use their normal network flow; only cache the app shell.
  if(u.origin!==self.location.origin || !u.pathname.startsWith(new URL('./',self.location.href).pathname))return;
  if(OCR_ASSETS.has(u.pathname.split('/').pop())){e.respondWith(caches.open(CACHE).then(async c=>{let cached=await c.match(e.request);if(cached)return cached;let fresh=await fetch(e.request);if(fresh.ok)e.waitUntil(c.put(e.request,fresh.clone()).catch(()=>{}));return fresh}));return;}
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){let copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}return r}).catch(async()=>await caches.match(e.request)||(e.request.mode==='navigate'?await caches.match('./index.html'):Response.error())));
});
