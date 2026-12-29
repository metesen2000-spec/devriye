import fs from "node:fs";
import assert from "node:assert/strict";
const read = path => fs.readFileSync(path,"utf8");
const html = read("index.html");
const manifest = JSON.parse(read("manifest.webmanifest"));
const app = read("src/app.js");
const data = read("src/db.js");
const sw = read("sw.js");
assert.match(html,/<html lang="tr">/);
assert.match(html,/type="module" src="\.\/src\/app\.js"/);
assert.equal(manifest.short_name,"Devriye");
assert.equal(manifest.display,"standalone");
assert.match(app,/new DevriyeDB\(\)/);
assert.match(app,/await seedDemo\(db\)/);
assert.match(data,/indexedDB\.open/);
assert.match(data,/const STORES = \["users","barracks","points","routes","tasks","forms","formVersions","records","issues","patrols","events","settings"\]/);
assert.match(sw,/addAll\(CORE\)/);
assert.match(sw,/devriye-phase1-v1/);
for (const asset of ["Arkaplan.PNG","harita.PNG","harita2.PNG","harita3.PNG","içkuşak.PNG","dışkuşak.PNG","icon.png.PNG"]) {
  assert.ok(fs.existsSync(asset), `Eksik görsel dosyası: ${asset}`);
}
for (const path of ["src/app.js","src/db.js","src/styles.css","sw.js"]) assert.ok(fs.existsSync(path),`Eksik dosya: ${path}`);
console.log("Devriye Aşama 1 statik kontrolleri başarılı.");
