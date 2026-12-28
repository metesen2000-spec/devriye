import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const script = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/)?.[1];

assert.ok(script, 'Uygulama JavaScript bloğu bulunamadı.');
new vm.Script(script, { filename: 'index.html:inline-script' });

assert.equal(manifest.name, 'Devriye Kontrol Sistemi');
assert.equal(manifest.display, 'standalone');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'PWA ikonu tanımlı olmalı.');

const assets = [
  'Arkaplan.PNG',
  'Devriyetuşu.PNG',
  'harita.PNG',
  'harita2.PNG',
  'harita3.PNG',
  'içkuşak.PNG',
  'dışkuşak.PNG',
  'icon.png.PNG'
];
for (const asset of assets) {
  assert.ok(fs.existsSync(asset), `Eksik görsel dosyası: ${asset}`);
}

const requiredIds = [
  'appMain',
  'bottomNav',
  'exitBtn',
  'tourOverlay',
  'tourBarracks',
  'gpsToggle',
  'tourNote',
  'confirmStart',
  'toast'
];
for (const id of requiredIds) {
  assert.ok(html.includes(`id="${id}"`), `Eksik arayüz bileşeni: #${id}`);
}

for (const feature of [
  "function welcomeView()",
  "function historicalView(t)",
  "function bindHistorical()",
  "function safePercent(v)",
  "function codeExists(b,code,exceptId)",
  "if(activeTour())return notify(",
  "new Set(pointKeys).size!==pointKeys.length",
  "window.addEventListener('storage'",
  "if(!save()){db.tours.pop();return}",
  "if(!save()){delete current.checks[code];render();return}"
]) {
  assert.ok(script.includes(feature), `Kritik işlev eksik: ${feature}`);
}

assert.ok(!/dışa\s*aktar|export\s+data/i.test(html), 'İstenmeyen dışa aktarma arayüzü bulundu.');
console.log('Devriye Kontrol Sistemi smoke testleri başarılı.');
