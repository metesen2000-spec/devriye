import fs from "node:fs";
import assert from "node:assert/strict";
const read=path=>fs.readFileSync(path,"utf8");
const html=read("index.html");
const manifest=JSON.parse(read("manifest.webmanifest"));
const app=read("src/app.js");
const data=read("src/db.js");
const repository=read("src/repository.js");
const sw=read("sw.js");
assert.match(html,/<html lang="tr">/);
assert.match(html,/src="\.\/src\/app\.js"/);
assert.equal(manifest.short_name,"Devriye");
assert.equal(manifest.display,"standalone");
assert.match(app,/function pointList\(/,"Devriye listesi yardımcı fonksiyonu bulunmalı.");
assert.match(app,/Form Doldur/);
assert.match(app,/Ana Sayfa/);
assert.match(app,/data-start-task/);
assert.match(app,/formVersions=formVersions/);
assert.match(data,/indexedDB\.open/);
assert.match(data,/DB_VERSION = 4/);
assert.match(data,/seed-v4/);
assert.match(app,/DEVRİYE NOKTASI OKUTUN/);
assert.match(app,/startNfcScanner/);
assert.match(app,/pointQrDataUrl/);
assert.match(html,/src="\.\/src\/vendor\/qrcode\.js"/);
assert.match(app,/captureFormPhoto/);
assert.match(app,/incidentFormView/);
assert.match(app,/adminWatchView/);
assert.match(app,/staffWatchView/);
assert.match(app,/activeWatchSchedule/);
assert.match(app,/handlePointCode/);
assert.match(app,/validateFormAnswers/);
assert.match(app,/calculateWeightedScore/);
assert.match(app,/readNfcToken/);
assert.match(app,/transitionIssue/);
assert.match(app,/taskWindowStatus/);
assert.match(data,/watchSites:/);
assert.match(data,/watchSchedules:/);
assert.match(data,/building-04/);
assert.match(repository,/export class DevriyeRepository/);
assert.match(sw,/devriye-phase3-v5/);
for(const asset of ["Arkaplan.PNG","harita.PNG","harita2.PNG","harita3.PNG","içkuşak.PNG","dışkuşak.PNG","icon.png.PNG"]){
 assert.ok(fs.existsSync(asset),`Eksik görsel dosyası: ${asset}`);
}
for(const file of ["src/app.js","src/db.js","src/repository.js","src/geo.js","src/field-rules.js","src/field-services.js","src/vendor/jsQR.js","src/vendor/mgrs.esm.js","src/vendor/qrcode.js","src/vendor/qrcode_UTF8.js","src/styles.css","sw.js","playwright.config.js","tests/e2e/roles.spec.js","tests/geo.test.mjs","tests/field-rules.test.mjs","tests/e2e/watch-system.spec.js","tests/e2e/admin-issue-records.spec.js","tests/e2e/nfc-mock.spec.js"]){
 assert.ok(fs.existsSync(file),`Eksik dosya: ${file}`);
}
console.log("Devriye Aşama 3 statik kontrolleri başarılı.");
