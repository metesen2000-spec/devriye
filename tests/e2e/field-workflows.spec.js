import {test,expect} from "@playwright/test";
import * as mgrs from "../../src/vendor/mgrs.esm.js";

const TEST_MGRS=mgrs.forward([0.1,0.1],4);
async function setFirstPointMgrs(page){
 await page.evaluate(value=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("devriye-field-demo");request.onerror=()=>reject(request.error);request.onsuccess=()=>{
   const db=request.result,tx=db.transaction("points","readwrite"),store=tx.objectStore("points"),get=store.get("k1-i-01");
   get.onsuccess=()=>{store.put({...get.result,mgrs:value})};get.onerror=()=>reject(get.error);
   tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
  };
 }),TEST_MGRS);
 await page.reload();
 await staff(page);
}

async function staff(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="staff"]').click();
 await expect(page.locator("#staff-identity-form")).toBeVisible();
 await page.locator('input[name="fullName"]').fill("Test Saha Personeli");
 await page.locator('input[name="registryNumber"]').fill("TEST-01");
 await page.locator('input[name="unit"]').fill("Test Birliği");
 await page.locator('input[name="patrolTime"]').fill("08:00");
 await page.locator("#staff-identity-form button[type=submit]").click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","staff");
}
test.skip("GPS yalnız tanımlı 10 m MGRS karesinde kontrol noktasını kabul eder",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:0.1,longitude:0.1,accuracy:4});
 await staff(page);
 await setFirstPointMgrs(page);
 await page.locator("#view [data-start-task]").click();
 await expect(page.locator("[data-manual-code]")).toBeVisible();
 page.once("dialog",dialog=>dialog.accept("DEMO-IC-01"));
 await page.locator("[data-manual-code]").click();
 await expect(page.getByText(/Tamamlandı/).first()).toBeVisible();
 await expect(page.locator(".record-row").filter({hasText:"Ana giriş kontrolü"})).toBeVisible();
});
test.skip("GPS kare dışında ise kontrol reddedilir",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:1,longitude:1,accuracy:4});
 await staff(page);
 await setFirstPointMgrs(page);
 await page.locator("#view [data-start-task]").click();
 page.once("dialog",dialog=>dialog.accept("DEMO-IC-01"));
 await page.locator("[data-manual-code]").click();
 await expect(page.locator("#toast")).toContainText("dışında");
 await expect(page.locator(".point-item .tag.green")).toHaveCount(0);
});
test.skip("QR ve NFC seçenekleri cihaz desteğine göre anlaşılır davranır",async({page})=>{
 await staff(page);
 await page.locator("#view [data-start-task]").click();
 await expect.poll(()=>page.evaluate(()=>typeof window.jsQR)).toBe("function");
 await page.locator("[data-nfc-scan]").click();
 await expect(page.locator("#toast")).toContainText("Web NFC desteklemiyor");
 await expect(page.locator("[data-qr-scan]")).toBeVisible();
 await expect(page.locator("[data-manual-code]")).toBeVisible();
});
test("Form cevabı, damgalı fotoğraf ve tetiklenen sorun IndexedDB'ye kaydedilir",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:0,longitude:0,accuracy:4});
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator('input[name="answer-q1"][value="no"]').check();
 await page.locator('input[name="answer-q2"][value="yes"]').check();
 await page.locator('textarea[name="answer-q3"]').fill("Demo form yanıtı");
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZQAAAABJRU5ErkJggg==","base64");
 await page.locator('[data-form-photo="q4"]').setInputFiles({name:"demo.png",mimeType:"image/png",buffer:png});
 await expect(page.locator('[data-photo-preview="q4"] img')).toBeVisible();
 await page.locator('#field-form button[type="submit"]').click();
 await expect(page.locator("#toast")).toContainText("1 uygunsuzluk kaydı açıldı");
 await page.getByRole("button",{name:"Rol değiştir"}).click();
 await page.locator('#view .role-card[data-role="admin"]').click();
 await page.locator('#bottom-nav [data-tab="issues"]').click();
 await expect(page.getByText("Zemin ve tezgâh temiz mi?")).toBeVisible();
 const counts=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo");
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{const db=req.result,tx=db.transaction(["records","issues","media"],"readonly");Promise.all(["records","issues","media"].map(name=>new Promise((res,rej)=>{const r=tx.objectStore(name).getAll();r.onsuccess=()=>res(r.result.length);r.onerror=()=>rej(r.error)}))).then(([records,issues,media])=>resolve({records,issues,media})).catch(reject)};
 }));
 expect(counts.records).toBeGreaterThan(0);
 expect(counts.issues).toBeGreaterThan(0);
 expect(counts.media).toBeGreaterThan(0);
});
test("Olay tutanağı konum izni reddedilse de açık uyarıyla yerelde saklanır",async({page,context})=>{
 await context.grantPermissions([]);
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-new-incident]").click();
 await page.locator("#incident-description").fill("Demo olay açıklaması");
 await page.locator("[data-save-incident]").click();
 await expect(page.locator("#toast")).toContainText("Konum kaydedilemedi");
 await expect(page.getByText("Demo olay açıklaması")).toBeVisible();
});

async function setTaskWindow(page,taskId,startsAt,dueAt){
 await page.goto("/");
 await expect(page.locator('#view .role-card[data-role="staff"]')).toBeVisible();
 await page.evaluate(({taskId,startsAt,dueAt})=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo");req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{const db=req.result,tx=db.transaction("tasks","readwrite"),store=tx.objectStore("tasks"),get=store.get(taskId);get.onsuccess=()=>{store.put({...get.result,startsAt,dueAt});};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)};
 }),{taskId,startsAt,dueAt});
}
test.skip("devriye görevi başlangıç saatinden önce başlatılamaz",async({page})=>{
 const now=Date.now();
 await setTaskWindow(page,"task-demo-tour",new Date(now+3600000).toISOString(),new Date(now+7200000).toISOString());
 await staff(page);
 await page.locator("#view [data-start-task]").click();
 await expect(page.locator("#toast")).toContainText("başlangıç saati henüz gelmedi");
});
test.skip("termini geçen devriye görevi Kaçırıldı olarak kaydedilir",async({page})=>{
 const now=Date.now();
 await setTaskWindow(page,"task-demo-tour",new Date(now-7200000).toISOString(),new Date(now-3600000).toISOString());
 await staff(page);
 await expect(page.getByText("Kaçırıldı").first()).toBeVisible();
 const status=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo");req.onerror=()=>reject(req.error);req.onsuccess=()=>{const tx=req.result.transaction("tasks","readonly"),get=tx.objectStore("tasks").get("task-demo-tour");get.onsuccess=()=>resolve(get.result.status);get.onerror=()=>reject(get.error)};
 }));
 expect(status).toBe("missed");
});
test("form görevi başlangıç saatinden önce cevapların kaydını engeller",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);await context.setGeolocation({latitude:0,longitude:0,accuracy:4});
 const now=Date.now();
 await setTaskWindow(page,"task-demo-form",new Date(now+3600000).toISOString(),new Date(now+7200000).toISOString());
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator('input[name="answer-q1"][value="yes"]').check();
 await page.locator('input[name="answer-q2"][value="yes"]').check();
 await page.locator('textarea[name="answer-q3"]').fill("Zaman penceresi testi");
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC","base64");
 await page.locator('[data-form-photo="q4"]').setInputFiles({name:"time-window.png",mimeType:"image/png",buffer:png});
 await page.locator('#field-form button[type="submit"]').click();
 await expect(page.locator("#toast")).toContainText("Form görevinin başlangıç saati henüz gelmedi");
});
test.skip("QR kamera izni reddedildiğinde anlaşılır uyarı verir",async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:async()=>{throw new DOMException("Permission denied","NotAllowedError")}}});
 });
 await staff(page);
 await page.locator("#view [data-start-task]").click();
 await page.locator("[data-qr-scan]").click();
 await expect(page.locator("#toast")).toContainText("Kamera izni reddedildi");
});

test("form ekranı açık/koyu temayı cihazda saklar",async({page})=>{
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator("[data-theme-toggle]").click();
 expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
 expect(await page.evaluate(()=>localStorage.getItem("devriye-theme"))).toBe("light");
 await page.reload();
 await staff(page);
 expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
});


test("Uçak modunda form ve olay tutanağı kaydı yenilemeden sonra korunur",async({page,context})=>{
 await context.grantPermissions([]);
 await staff(page);
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener("controllerchange",resolve,{once:true}));});
 await context.setOffline(true);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator('input[name="answer-q1"][value="no"]').check();
 await page.locator('input[name="answer-q2"][value="yes"]').check();
 await page.locator('textarea[name="answer-q3"]').fill("Uçak modu kayıt testi");
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZQAAAABJRU5ErkJggg==","base64");
 await page.locator('[data-form-photo="q4"]').setInputFiles({name:"offline.png",mimeType:"image/png",buffer:png});
 await page.locator('#field-form button[type="submit"]').click();
 await expect(page.locator("#toast")).toContainText("1 uygunsuzluk kaydı açıldı");
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-new-incident]").click();
 await page.locator("#incident-description").fill("Uçak modu olay tutanağı");
 await page.locator("[data-save-incident]").click();
 await expect(page.locator("#toast")).toContainText("tutanak konum olmadan cihazda kaydedildi");
 await page.reload();
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-incident-history]").click();
 await expect(page.getByText("Uçak modu olay tutanağı")).toBeVisible();
 const counts=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo");req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result,tx=db.transaction(["records","issues","incidentReports","media"],"readonly");
   Promise.all(["records","issues","incidentReports","media"].map(name=>new Promise((res,rej)=>{const q=tx.objectStore(name).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})))
    .then(([records,issues,incidents,media])=>resolve({
     form:records.some(record=>record.answers?.q3==="Uçak modu kayıt testi"),
     triggeredIssue:issues.some(issue=>issue.recordId&&issue.recordId!=="demo-record-01"),
     incident:incidents.some(report=>report.description==="Uçak modu olay tutanağı"),
     photo:media.some(item=>item.name==="offline.png")
    }))
    .catch(reject);
  };
 }));
 expect(counts).toEqual({form:true,triggeredIssue:true,incident:true,photo:true});
});


test("Form açık/koyu tema tercihini cihazda saklar ve yeniden açılışta uygular",async({page})=>{
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator("[data-theme-toggle]").click();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.dataset.theme)).toBe("light");
 await page.reload();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.dataset.theme)).toBe("light");
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("#view [data-open-form]").first().click();
 await page.locator("[data-theme-toggle]").click();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.dataset.theme)).toBe("dark");
});
