import {test,expect} from "@playwright/test";

async function staff(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="staff"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","staff");
}
test("GPS yalnız tanımlı 10 m MGRS karesinde kontrol noktasını kabul eder",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:0,longitude:0,accuracy:4});
 await staff(page);
 await page.locator("#view [data-start-task]").click();
 await expect(page.locator("[data-manual-code]")).toBeVisible();
 page.once("dialog",dialog=>dialog.accept("DEMO-IC-01"));
 await page.locator("[data-manual-code]").click();
 await expect(page.getByText(/Tamamlandı/).first()).toBeVisible();
 await expect(page.locator(".record-row").filter({hasText:"Ana giriş kontrolü"})).toBeVisible();
});
test("GPS kare dışında ise kontrol reddedilir",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:1,longitude:1,accuracy:4});
 await staff(page);
 await page.locator("#view [data-start-task]").click();
 page.once("dialog",dialog=>dialog.accept("DEMO-IC-01"));
 await page.locator("[data-manual-code]").click();
 await expect(page.locator("#toast")).toContainText("dışında");
 await expect(page.locator(".point-item .tag.green")).toHaveCount(0);
});
test("QR ve NFC seçenekleri cihaz desteğine göre anlaşılır davranır",async({page})=>{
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
 await page.locator('#bottom-nav [data-tab="forms"]').click();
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
  const req=indexedDB.open("devriye-field-demo",4);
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
