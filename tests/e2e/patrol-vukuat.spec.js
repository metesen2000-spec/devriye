import {test,expect} from "@playwright/test";

async function staff(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="staff"]').waitFor();
 await page.waitForFunction(()=>new Promise(resolve=>{
  const request=indexedDB.open("devriye-field-demo");request.onerror=()=>resolve(false);
  request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains("watchSites")){db.close();resolve(false);return}const tx=db.transaction("watchSites","readonly"),get=tx.objectStore("watchSites").get("watch-k1-i1");get.onsuccess=()=>{db.close();resolve(!!get.result)};get.onerror=()=>{db.close();resolve(false)}};
 }),null,{timeout:10000});
 await setSiteGps(page);
 await page.locator('#view .role-card[data-role="staff"]').click();
 await page.locator('input[name="fullName"]').fill("Test Saha Personeli");
 await page.locator('input[name="registryNumber"]').fill("TEST-VUKUAT");
 await page.locator('input[name="unit"]').fill("Test Birliği");
 await page.locator('input[name="patrolTime"]').fill("08:00");
 await page.locator("#staff-identity-form button[type=submit]").click();
 await expect(page.locator('#bottom-nav [data-tab="patrol"]')).toBeVisible();
}
async function setSiteGps(page,siteId="watch-k1-i1",latitude=0.1,longitude=0.1){
 await page.evaluate(({siteId,latitude,longitude})=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("devriye-field-demo");request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result,tx=db.transaction("watchSites","readwrite"),store=tx.objectStore("watchSites"),get=store.get(siteId);
   get.onsuccess=()=>store.put({...get.result,gpsLatitude:latitude,gpsLongitude:longitude});
   tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
  };
 }),{siteId,latitude,longitude});
}
async function startTour(page,zone){
 await page.locator("[data-open-patrol-start]").click();
 await page.locator('[data-patrol-start-zone="'+zone+'"]').click();
 await page.locator("[data-confirm-patrol-start]").click();
 await expect(page.getByRole("heading",{name:"Devriye Haritası"})).toBeVisible();
}
async function openAndSubmitForm(page,siteId,firstAnswer="yes"){
 await page.locator('[data-open-watch-form="'+siteId+'"]').click();
 await expect(page.locator("#field-form")).toBeVisible();
 for(let n=1;n<=10;n++){
  const answer=n===1?firstAnswer:"yes";
  await page.locator('input[name="answer-q'+n+'"][value="'+answer+'"]').check();
 }
 await page.locator("#field-form button[type=submit]").click();
 await expect(page.locator("#toast")).toContainText(/Form kaydedildi|uygunsuzluk kaydı açıldı/);
}
test("İç Kuşak turu başlar ve yalnız iç noktaları listeler",async({page})=>{
 await staff(page);await startTour(page,"inner");
 await expect(page.locator(".watch-site-row")).toHaveCount(1);
 await expect(page.locator(".watch-site-row").first()).toContainText("İç Kuşak");
});
test("Dış Kuşak turu başlar ve yalnız dış noktaları listeler",async({page})=>{
 await staff(page);await startTour(page,"outer");
 await expect(page.locator(".watch-site-row")).toHaveCount(1);
 await expect(page.locator(".watch-site-row").first()).toContainText("Dış Kuşak");
});
test("Tam Saha turu başlar ve iç/dış noktaları birlikte listeler",async({page})=>{
 await staff(page);await startTour(page,"full");
 await expect(page.locator(".watch-site-row")).toHaveCount(2);
});
test("Form boşken kontrol onaylanmaz",async({page})=>{
 await staff(page);await startTour(page,"inner");
 await page.locator('[data-open-watch-form="watch-k1-i1"]').click();
 await page.locator("#field-form button[type=submit]").click();
 await expect(page.locator("#toast")).toContainText("Zorunlu sorular eksik");
 await page.locator("[data-back-forms]").click();
 await page.locator('[data-watch-check="watch-k1-i1"]').click();
 await expect(page.locator("#toast")).toContainText("kontrol formu doldurulup kaydedilmelidir");
 await expect(page.locator(".watch-site-row").first()).not.toContainText("Kontrol edildi");
});
test("Form kaydı olsa bile GPS konumu alınamazsa kontrol onaylanmaz",async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,"geolocation",{configurable:true,value:{watchPosition:()=>1,clearWatch:()=>{},getCurrentPosition:(ok,fail)=>fail({code:1})}}));
 await staff(page);await setSiteGps(page);await startTour(page,"inner");
 await openAndSubmitForm(page,"watch-k1-i1");
 await page.locator('[data-watch-check="watch-k1-i1"]').click();
 await expect(page.locator("#toast")).toContainText("Konum izni reddedildi");
 await expect(page.locator(".watch-site-row").first()).not.toContainText("Kontrol edildi");
});
test("Noktadan 25 metreden uzakta GPS konumu kontrolü reddedilir",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);await context.setGeolocation({latitude:0.101,longitude:0.101,accuracy:4});
 await staff(page);await setSiteGps(page);await startTour(page,"inner");
 await openAndSubmitForm(page,"watch-k1-i1");
 await page.locator('[data-watch-check="watch-k1-i1"]').click();
 await expect(page.locator("#toast")).toContainText("sınır 25 m");
 await expect(page.locator(".watch-site-row").first()).not.toContainText("Kontrol edildi");
});
test("Kontrol formu aksaklığı ve genel vukuat ayrı kaynaklarla yöneticiye kaydedilir",async({page})=>{
 await staff(page);await startTour(page,"inner");
 await openAndSubmitForm(page,"watch-k1-i1","no");
 await page.locator('#bottom-nav [data-tab="vukuat"]').click();
 await expect(page.getByText("Kontrol formu").first()).toBeVisible();
 await page.locator("[data-new-general-incident]").click();
 await page.locator("#general-incident-title").fill("Genel saha vukuatı");
 await page.locator("#general-incident-description").fill("Test amaçlı genel bildirim açıklaması.");
 await page.locator("[data-save-general-incident]").click();
 await expect(page.locator("#toast")).toContainText("yönetici listesine aktarıldı");
 const issues=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("devriye-field-demo");request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction("issues","readonly"),get=tx.objectStore("issues").getAll();get.onsuccess=()=>resolve(get.result.filter(x=>x.createdBy==="demo-staff"));get.onerror=()=>reject(get.error)};
 }));
 expect(issues.some(x=>x.source==="control_form")).toBeTruthy();
 expect(issues.some(x=>x.source==="general"&&x.title==="Genel saha vukuatı")).toBeTruthy();
});
