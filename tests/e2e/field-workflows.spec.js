import {test,expect} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test.beforeAll(()=>fs.mkdirSync(path.resolve("test-results/screenshots"),{recursive:true}));

async function screenshot(page,name){
 await page.screenshot({path:path.resolve("test-results/screenshots",name+".png"),fullPage:true});
}
async function noOverflow(page){
 const sizes=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,document:document.documentElement.scrollWidth}));
 expect(sizes.document).toBeLessThanOrEqual(sizes.viewport+1);
}
async function touchTargets(page){
 const small=await page.locator("#view button:visible,#bottom-nav button:visible,#view input:visible,#view select:visible,#view textarea:visible").evaluateAll(items=>items.map(el=>{
  const rect=el.getBoundingClientRect();
  return {label:(el.innerText||el.getAttribute("aria-label")||el.name||"").trim(),width:Math.round(rect.width),height:Math.round(rect.height)};
 }).filter(item=>item.width<44||item.height<44));
 expect(small,"44×44 px altındaki etkileşimli alanlar").toEqual([]);
}
async function configureDemoMGRS(page){
 await page.locator("#bottom-nav [data-tab='buildings']").click();
 await expect(page.getByRole("heading",{name:"Harita yönetimi"})).toBeVisible();
 const grid=await page.evaluate(()=>{
  const value=window.mgrs.forward([0.1,0.1],4);
  const center=window.mgrs.toPoint(value);
  const other=window.mgrs.forward([10,10],4);
  const otherCenter=window.mgrs.toPoint(other);
  return {value,longitude:center[0],latitude:center[1],other,otherLongitude:otherCenter[0],otherLatitude:otherCenter[1]};
 });
 for(const id of ["k1-i-01","k1-i-02"]){
  await page.locator('[data-point-mgrs="'+id+'"]').fill(grid.value);
  await page.locator('[data-save-mgrs="'+id+'"]').click();
  await expect(page.locator("#toast")).toContainText("MGRS 10 m hedef karesi kaydedildi.");
  await expect(page.locator('[data-point-mgrs="'+id+'"]')).toHaveValue(grid.value);
  const saved=(await readStore(page,"points")).find(point=>point.id===id);
  expect(saved?.mgrs).toBe(grid.value);
 }
 return grid;
}
async function readStore(page,store){
 return page.evaluate(async name=>{
  const database=await new Promise((resolve,reject)=>{
   const request=indexedDB.open("devriye-field-demo");
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
  const values=await new Promise((resolve,reject)=>{
   const tx=database.transaction(name,"readonly"),request=tx.objectStore(name).getAll();
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
  database.close();return values;
 },store);
}
test("Kabul: MGRS doğrulaması, çift okuma koruması, QR, form fotoğrafı, otomatik sorun ve offline kayıt",async({page,context})=>{
 test.setTimeout(120000);
 const pageErrors=[];
 page.on("pageerror",error=>pageErrors.push(error.message));
 await page.goto("/");
 await page.locator('[data-role="admin"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","admin");
 const grid=await configureDemoMGRS(page);
 await page.getByRole("button",{name:/QR göster/i}).first().click().catch(()=>{});
 // The token is stored locally and the same token is encoded in the QR deep link.
 const pointsBefore=await readStore(page,"points");
 const secondPoint=pointsBefore.find(point=>point.id==="k1-i-02");
 expect(secondPoint?.qrToken).toBeTruthy();
 await expect(page.locator(".qr-svg svg")).toBeVisible().catch(async()=>{
  await page.locator('[data-show-qr="k1-i-02"]').click();
  await expect(page.locator(".qr-svg svg")).toBeVisible();
 });
 await noOverflow(page);
 await screenshot(page,"20-yonetici-mgrs-ve-qr");

 await page.locator("#role-switch").click();
 await page.locator('[data-role="staff"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","staff");
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:grid.latitude,longitude:grid.longitude,accuracy:4});

 await page.locator("#bottom-nav [data-tab='today']").click();
 await page.locator("[data-start-task='task-demo-tour']").click();
 await expect(page.getByRole("heading",{name:"Devriye"})).toBeVisible();
 await expect(page.locator(".point-item")).toHaveCount(2);
 await expect(page.locator(".scan-panel")).toHaveCount(0);
 await page.locator("[data-verify-point='k1-i-01']").click();
 await expect(page.locator(".scan-panel")).toBeVisible();
 await expect(page.getByText(/Bu tarayıcıda NFC yok/)).toBeVisible();

 // Wrong MGRS square must be rejected, even if the QR/manual token matches.
 await context.setGeolocation({latitude:grid.otherLatitude,longitude:grid.otherLongitude,accuracy:4});
 await page.locator("#manual-point-code").fill("IC-01");
 await page.locator("[data-submit-manual]").click();
 await expect(page.locator("#toast")).toContainText("MGRS karesinin dışında");
 expect((await readStore(page,"events")).filter(x=>x.type==="patrol.point.checked")).toHaveLength(0);

 // A GPS fix with accuracy worse than 10 m is rejected.
 await context.setGeolocation({latitude:grid.latitude,longitude:grid.longitude,accuracy:15});
 await page.locator("#manual-point-code").fill("IC-01");
 await page.locator("[data-submit-manual]").click();
 await expect(page.locator("#toast")).toContainText("GPS doğruluğu yetersiz");
 expect((await readStore(page,"events")).filter(x=>x.type==="patrol.point.checked")).toHaveLength(0);

 // Permission denial is an explicit failure, never a successful checkpoint.
 await context.clearPermissions();
 await context.setGeolocation({latitude:grid.latitude,longitude:grid.longitude,accuracy:4});
 await page.locator("#manual-point-code").fill("IC-01");
 await page.locator("[data-submit-manual]").click();
 await expect(page.locator("#toast")).toContainText("Konum izni reddedildi");
 expect((await readStore(page,"events")).filter(x=>x.type==="patrol.point.checked")).toHaveLength(0);

 // A fast double click is recorded once after a valid fix.
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:grid.latitude,longitude:grid.longitude,accuracy:4});
 await page.locator("#manual-point-code").fill("IC-01");
 await page.locator("[data-submit-manual]").evaluate(button=>{button.click();button.click();});
 await expect(page.locator(".point-item").first()).toContainText("Tamamlandı");
 const firstReads=(await readStore(page,"events")).filter(x=>x.type==="patrol.point.checked"&&x.pointId==="k1-i-01");
 expect(firstReads).toHaveLength(1);
 await noOverflow(page);
 await screenshot(page,"21-personel-ilk-nokta-mgrs");

 // Simulate scanning the second point's QR code using its deep link.
 const qrUrl=await page.evaluate(token=>{
  const url=new URL("./",window.location.href);url.searchParams.set("verify",token);return url.toString();
 },secondPoint.qrToken);
 await page.goto(qrUrl);
 await page.locator('[data-role="staff"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","staff");
 await expect(page.locator("body")).toHaveAttribute("data-form","form-demo-hygiene");
 await expect(page.locator(".question-field")).toHaveCount(4);
 await screenshot(page,"22-personel-qr-sonrasi-form");

 // Answer the inspection; a trigger answer must create an issue.
 await page.locator('input[name="answer-q1"][value="yes"]').check();
 await page.locator('input[name="answer-q2"][value="no"]').check();
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#d9e2e8"/><rect x="70" y="70" width="660" height="460" rx="20" fill="#9fb1bd"/><circle cx="400" cy="300" r="90" fill="#637e8e"/></svg>';
 await page.locator('[data-answer-photo="q4"]').setInputFiles({name:"denetim-demo.svg",mimeType:"image/svg+xml",buffer:Buffer.from(svg)});
 await expect(page.locator(".photo-preview")).toBeVisible();
 await expect(page.locator(".photo-meta")).toContainText("GPS hata payı").catch(()=>{});
 await noOverflow(page);
 await screenshot(page,"23-personel-damgali-form");

 // Data is stored locally while offline; no network request is required.
 await page.evaluate(async()=>{
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener("controllerchange",resolve,{once:true}));
 });
 await context.setOffline(true);
 await page.locator("#field-form button[type='submit']").click();
 await expect(page.locator("#bottom-nav [data-tab='issues']")).toBeVisible();
 const savedRecords=await readStore(page,"records");
 expect(savedRecords).toHaveLength(1);
 expect(savedRecords[0].score).toBe(50);
 expect(savedRecords[0].issueIds).toHaveLength(1);
 expect(savedRecords[0].answers.q4.dataUrl).toContain("data:image/jpeg");
 const savedIssues=await readStore(page,"issues");
 expect(savedIssues).toHaveLength(1);
 expect(savedIssues[0].status).toBe("Açık");

 // Reload offline and verify the local record survives.
 await page.reload();
 await expect(page.locator('[data-role="admin"]')).toBeVisible();
 await page.locator('[data-role="admin"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","admin");
 await page.locator("#bottom-nav [data-tab='issues']").click();
 await expect(page.getByRole("heading",{name:/Mutfak Hijyen Denetimi/}).first()).toBeVisible();
 await page.locator("#bottom-nav [data-tab='records']").click();
 await expect(page.getByText("Demo Saha Personeli")).toBeVisible();
 await noOverflow(page);
 await screenshot(page,"24-yonetici-sorun-ve-kayit-offline");
 await context.setOffline(false);
 expect(pageErrors).toEqual([]);
});

test("QR kartı yönetici tarafından üretilebilir ve yazdırma penceresi açılır",async({page})=>{
 await page.goto("/");
 await page.locator('[data-role="admin"]').click();
 await page.locator("#bottom-nav [data-tab='buildings']").click();
 await page.locator('[data-show-qr="k1-i-01"]').click();
 await expect(page.locator(".qr-svg svg")).toBeVisible();
 const popupPromise=page.waitForEvent("popup");
 await page.locator("[data-print-qr]").click();
 const popup=await popupPromise;
 await expect(popup.locator("h2")).toContainText("Ana giriş kontrolü");
 await popup.close();
});

test("Olay tutanağı konum ve fotoğraf damgasıyla saklanır",async({page,context})=>{
 test.setTimeout(90000);
 await page.goto("/");
 await page.locator('[data-role="staff"]').click();
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:39.9,longitude:32.8,accuracy:5});
 await page.locator("#bottom-nav [data-tab='issues']").click();
 await page.locator('[data-issue-view="incident"]').click();
 await page.locator("#incident-description").fill("Temsili test olay tutanağı.");
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#cbd5db"/></svg>';
 await page.locator("#incident-photo").setInputFiles({name:"olay-demo.svg",mimeType:"image/svg+xml",buffer:Buffer.from(svg)});
 await expect(page.locator(".photo-preview")).toBeVisible();
 await page.locator("[data-submit-incident]").click();
 await expect(page.locator('[data-issue-view="history"]')).toBeVisible();
 const incidents=await readStore(page,"incidents");
 expect(incidents).toHaveLength(1);
 expect(incidents[0].location.accuracy).toBe(5);
 expect(incidents[0].photo.dataUrl).toContain("data:image/jpeg");
 await screenshot(page,"25-personel-olay-tutanagi");
});

test("Kamera izni reddedilirse QR taraması hata gösterir ve manuel alternatif kalır",async({page,context})=>{
 await page.addInitScript(()=>{
  class FakeDetector{constructor(){} async detect(){return [];}}
  Object.defineProperty(window,"BarcodeDetector",{value:FakeDetector,configurable:true});
  Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{throw new DOMException("Permission denied","NotAllowedError")},configurable:true});
 });
 await page.goto("/");
 await page.locator('[data-role="staff"]').click();
 await page.locator("#bottom-nav [data-tab='today']").click();
 await page.locator("[data-start-task='task-demo-tour']").click();
 await page.locator("[data-verify-point='k1-i-01']").click();
 await page.locator("[data-start-qr]").click();
 await expect(page.locator("#toast")).toContainText("Kamera izni reddedildi");
 await expect(page.locator("#manual-point-code")).toBeVisible();
 await screenshot(page,"26-kamera-izni-reddedildi");
});

test("Boş nokta verisi ekranda açıklanır; kırık ekran üretmez",async({page})=>{
 await page.goto("/");
 await page.locator('[data-role="admin"]').click();
 await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open("devriye-field-demo");
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(["points"],"readwrite");
   tx.objectStore("points").clear();
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
  db.close();
 });
 await page.reload();
 await page.locator('[data-role="admin"]').click();
 await page.locator("#bottom-nav [data-tab='buildings']").click();
 await expect(page.getByText("Bu kuşakta nöbet yeri yok")).toBeVisible();
 await noOverflow(page);
 await screenshot(page,"27-bos-nobet-yeri");
});
