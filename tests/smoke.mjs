import fs from "node:fs";
import assert from "node:assert/strict";
const read=path=>fs.readFileSync(path,"utf8");
const html=read("index.html"),manifest=JSON.parse(read("manifest.webmanifest"));
const app=read("src/app.js"),data=read("src/db.js"),repository=read("src/repository.js");
const rules=read("src/field-rules.js"),services=read("src/field-services.js"),sw=read("sw.js");
assert.match(html,/<html lang="tr">/);
assert.match(html,/vendor\/mgrs\.min\.js/);
assert.match(html,/vendor\/qrcode\.js/);
assert.match(html,/src="\.\/src\/app\.js"/);
assert.equal(manifest.short_name,"Devriye");
assert.equal(manifest.display,"standalone");
assert.match(app,/async function verifyPoint/);
assert.match(app,/validateMgrsPosition/);
assert.match(app,/async function submitForm/);
assert.match(app,/async function submitIncident/);
assert.match(app,/writeNfcToken/);
assert.match(app,/readAndRegisterNfc/);
assert.match(app,/data-read-nfc/);
assert.match(app,/makeQrSvg/);
assert.match(data,/indexedDB\.open/);
assert.match(data,/DB_VERSION = 3/);
assert.match(data,/savePatrolCheck/);
assert.match(data,/saveFormSubmission/);
assert.match(repository,/export class DevriyeRepository/);
assert.match(rules,/export function validateMgrsPosition/);
assert.match(rules,/export function calculateWeightedScore/);
assert.match(services,/export async function createStampedPhoto/);
assert.match(services,/export async function readNfcToken/);
assert.match(sw,/devriye-phase2-v1/);
for(const asset of ["Arkaplan.PNG","harita.PNG","harita2.PNG","harita3.PNG","içkuşak.PNG","dışkuşak.PNG","icon.png.PNG","vendor/mgrs.min.js","vendor/qrcode.js","vendor/qrcode_UTF8.js","vendor/THIRD-PARTY-NOTICES.md"]){
 assert.ok(fs.existsSync(asset),`Eksik görsel/kütüphane: ${asset}`);
}
for(const file of ["src/app.js","src/db.js","src/repository.js","src/field-rules.js","src/field-services.js","src/styles.css","sw.js","playwright.config.js","tests/e2e/roles.spec.js","tests/field-rules.mjs"]){
 assert.ok(fs.existsSync(file),`Eksik dosya: ${file}`);
}
console.log("Devriye Aşama 2 statik kontrolleri başarılı.");
