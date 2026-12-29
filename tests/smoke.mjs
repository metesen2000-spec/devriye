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

assert.ok(script.includes('function normalizeBarracks(saved)'), 'Mevcut kışla verilerini koruyan geçiş eksik.');
assert.ok(script.includes('function barracksMapSrc(b)'), 'Kışla haritası eşlemesi eksik.');
assert.ok(script.includes('function markerSrc(z)'), 'İç/dış işaret görseli eşlemesi eksik.');
assert.ok(!script.includes('function zoneMapSrc(z)'), 'İşaret PNG dosyaları harita kaynağı olarak kullanılmamalı.');
assert.ok(script.includes('barracksMapSrc(b)'), 'Personel ve yönetici haritası kışla PNG kaynağını kullanmalı.');
assert.ok(script.includes("src=\"'+markerSrc(z)+'\""), 'Nöbet noktalarında kuşak işaret görseli kullanılmalı.');
assert.ok(script.includes('function pointerPercent(e,stage)'), 'Yakınlaştırma altında yüzde koordinat hesabı eksik.');
assert.ok(script.includes('id="zoomIn"') && script.includes('id="zoomOut"'), 'Harita yakınlaştırma kontrolleri eksik.');
assert.ok(script.includes('gps:null') && script.includes('GPS enlemi (opsiyonel)'), 'GPS koordinatı yüzde konumdan ayrı saklanmalı.');
assert.ok(!/dışa\s*aktar|export\s+data/i.test(html), 'İstenmeyen dışa aktarma arayüzü bulundu.');
const mapFunction = script.match(/function barracksMapSrc\(b\)\{[^}]+\}/)?.[0] || '';
assert.match(mapFunction, /k1[\s\S]*harita\.PNG/);
assert.match(mapFunction, /k2[\s\S]*harita2\.PNG/);
assert.match(mapFunction, /harita3\.PNG/);
assert.match(script, /function markerSrc\(z\)\{return z==='inner'\?'\.\/içkuşak\.PNG':'\.\/dışkuşak\.PNG'\}/);
assert.match(script, /function normalizeBarracks\(saved\)/);
assert.match(script, /x:safePercent\(p\.x\),y:safePercent\(p\.y\)/);
assert.match(script, /gps:p\.gps[\s\S]*latitude[\s\S]*longitude/);
assert.match(script, /function mapMarkup\(t,z\)[\s\S]*barracksMapSrc\(b\)[\s\S]*markerSrc\(z\)/);
assert.match(script, /function bindDraggablePins\(\)[\s\S]*pointerPercent\(e,stage\)/);
assert.match(script, /data-mzone="inner"[\s\S]*İç nöbet yerleri[\s\S]*data-mzone="outer"[\s\S]*Dış nöbet yerleri/);
assert.match(html, /\.map-pin img\{[^}]*height:auto;[^}]*object-fit:contain/);
assert.doesNotMatch(script, /function markerSrc\(z\)[\s\S]{0,120}background/);

console.log('Devriye Kontrol Sistemi smoke testleri başarılı.');
