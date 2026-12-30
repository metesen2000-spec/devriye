import {test,expect} from "@playwright/test";
import * as mgrs from "../../src/vendor/mgrs.esm.js";

const TEST_MGRS=mgrs.forward([0.1,0.1],4);
import fs from "node:fs";
fs.mkdirSync("test-results/screenshots",{recursive:true});

async function chooseRole(page,role){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="'+role+'"]').click();
 if(role==="staff"){
  await expect(page.locator("#staff-identity-form")).toBeVisible();
  await page.locator('input[name="fullName"]').fill("Test Saha Personeli");
  await page.locator('input[name="registryNumber"]').fill("TEST-01");
  await page.locator('input[name="unit"]').fill("Test Birliği");
  await page.locator('input[name="patrolTime"]').fill("08:00");
  await page.locator("#staff-identity-form button[type=submit]").click();
 }
 await expect(page.locator("body")).toHaveAttribute("data-current-role",role);
}
async function adminWatch(page){
 await chooseRole(page,"admin");
 await page.locator('#bottom-nav [data-tab="home"]').click();
 await page.locator('[data-tab-go="watch"]').click();
 await expect(page.getByRole("heading",{name:"Nöbet Sistemi"})).toBeVisible();
}
async function configureFirstWatchSite(page){
 await adminWatch(page);
 page.once("dialog",dialog=>dialog.accept(TEST_MGRS));
 await page.locator('[data-edit-watch-mgrs="watch-k1-i1"]').click();
 await page.getByRole("button",{name:"Rol değiştir"}).click();
 await chooseRole(page,"staff");
}
test("üç kışlanın varsayılan haritası ve iç/dış işaret PNG'leri doğru atanır",async({page})=>{
 await chooseRole(page,"admin");
 await page.locator('#bottom-nav [data-tab="buildings"]').click();
 await expect(page.locator(".building-list .record-row")).toHaveCount(4);
 await page.locator('#bottom-nav [data-tab="home"]').click();
 await page.locator('[data-tab-go="watch"]').click();
 await expect(page.locator("#watch-barracks-select option")).toHaveCount(3);
 for(const [id,map] of [["k1","./harita.PNG"],["k2","./harita2.PNG"],["k3","./harita3.PNG"]]){
  await page.locator("#watch-barracks-select").selectOption(id);
  await expect(page.locator("#watch-map-img")).toHaveAttribute("src",map);
 }
 await expect(page.locator("#watch-map-upload")).toHaveCount(0);
 await expect(page.locator("#watch-add-inner")).toContainText("İç nöbet yeri ekle");
 await expect(page.locator("#watch-add-outer")).toContainText("Dış nöbet yeri ekle");
 const icons=page.locator("#watch-map-frame .watch-marker-icon");
 await expect(icons.first()).toBeVisible();
 await expect.poll(()=>icons.first().evaluate(img=>img.naturalWidth>0)).toBe(true);
 await page.locator("#watch-barracks-select").selectOption("k1");
 const assetInfo=await page.evaluate(async()=>{
  const inspect=async selector=>{
   const img=document.querySelector(selector);if(!img)throw new Error("İşaret PNG bulunamadı: "+selector);
   await img.decode();const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
   const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0);
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let transparent=0;
   for(let i=3;i<data.length;i+=16)if(data[i]<250)transparent++;
   return {width:img.naturalWidth,height:img.naturalHeight,transparentSamples:transparent};
  };
  const map=document.querySelector("#watch-map-img");await map.decode();
  return {map:{width:map.naturalWidth,height:map.naturalHeight},inner:await inspect('img[src*="içkuşak.PNG"]'),outer:await inspect('img[src*="dışkuşak.PNG"]')};
 });
 expect(assetInfo.map.width).toBe(1152);
 expect(assetInfo.inner.width).toBe(1024);expect(assetInfo.inner.height).toBe(1024);
 expect(assetInfo.outer.width).toBe(1024);expect(assetInfo.outer.height).toBe(1024);
 expect(assetInfo.inner.transparentSamples).toBeGreaterThan(0);
 expect(assetInfo.outer.transparentSamples).toBeGreaterThan(0);
 await page.screenshot({path:"test-results/screenshots/10-admin-watch-map-390.png",fullPage:true});
});
test("üç kışlada ikişer iç ve dış işaret eklenir; yenileme ve yakınlaştırmada yüzde koordinatları korunur",async({page})=>{
 await adminWatch(page);
 const added=[];
 for(const barracks of ["k1","k2","k3"]){
  await page.locator("#watch-barracks-select").selectOption(barracks);
  for(const zone of ["inner","inner","outer","outer"]){
   const index=added.length+1,name="KONTROL-"+barracks+"-"+zone+"-"+index,code="T-"+barracks+"-"+zone+"-"+index;
   const prompts=[name,code,TEST_MGRS,"",""];
   const handler=dialog=>dialog.accept(prompts.shift()??"");
   page.on("dialog",handler);
   await page.locator(zone==="inner"?"#watch-add-inner":"#watch-add-outer").click();
   const image=page.locator("#watch-map-img"),box=await image.boundingBox();
   if(!box)throw new Error("Kışla haritası boyutlandırılamadı.");
   const localIndex=added.filter(item=>item.barracks===barracks&&item.zone===zone).length;
   const positions=zone==="inner"?[[0.10,0.85],[0.50,0.10]]:[[0.90,0.15],[0.50,0.90]];
   const [x,y]=positions[localIndex];
   await page.mouse.click(box.x+box.width*x,box.y+box.height*y);
   await expect(page.locator("#toast")).toContainText("Nöbet yeri cihazda kaydedildi");
   page.off("dialog",handler);
   added.push({barracks,zone,name});
  }
 }
 await page.locator("#watch-barracks-select").selectOption("k1");
 await page.reload();
 await chooseRole(page,"admin");
 await page.locator('#bottom-nav [data-tab="home"]').click();
 await page.locator('[data-tab-go="watch"]').click();
 await expect(page.locator("#watch-barracks-select")).toHaveValue("k1");
 const gpsRow=page.locator(".point-item").filter({hasText:"KONTROL-k1-inner-1"});
 await expect(gpsRow).toBeVisible();
 const gpsAnswers=["39.123450","32.123450"];const gpsHandler=dialog=>dialog.accept(gpsAnswers.shift()??"");
 page.on("dialog",gpsHandler);await gpsRow.locator("[data-edit-watch-gps]").click();page.off("dialog",gpsHandler);
 await expect(page.locator("#toast")).toContainText("GPS koordinatları ayrı alanlarda kaydedildi");
 const persisted=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("watchSites","readonly"),r=tx.objectStore("watchSites").getAll();r.onsuccess=()=>resolve(r.result.filter(x=>x.name.startsWith("KONTROL-")).map(x=>({barracksId:x.barracksId,zone:x.zone,name:x.name,x:x.x,y:x.y,gpsLatitude:x.gpsLatitude,gpsLongitude:x.gpsLongitude})));r.onerror=()=>reject(r.error)};
 }));
 expect(persisted).toHaveLength(12);
 expect(persisted.find(x=>x.name==="KONTROL-k1-inner-1")).toMatchObject({gpsLatitude:39.12345,gpsLongitude:32.12345});
 for(const barracks of ["k1","k2","k3"]){
  await page.locator("#watch-barracks-select").selectOption(barracks);
  for(const zone of ["inner","outer"])expect(persisted.filter(x=>x.barracksId===barracks&&x.zone===zone)).toHaveLength(2);
 }
 const before=await page.locator("#watch-map-frame [data-watch-site]").first().evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}));
 await page.locator("#watch-map-frame").evaluate(el=>{el.style.zoom="1.25"});
 const after=await page.locator("#watch-map-frame [data-watch-site]").first().evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}));
 expect(after).toEqual(before);
 await page.screenshot({path:"test-results/screenshots/12-admin-watch-zoom-persistence-390.png",fullPage:true});
});

test("yönetici nöbet yeri ekler, MGRS düzenler ve siler",async({page})=>{
 await adminWatch(page);
 const answers=["Test Nöbet Yeri","NY-TEST-01","35 SMD 2344-2946","",""];
 const creationDialog=dialog=>dialog.accept(answers.shift()??"");
 page.on("dialog",creationDialog);
 await page.locator("#watch-add-inner").click();
 const image=page.locator("#watch-map-img"),box=await image.boundingBox();
 if(!box)throw new Error("Nöbet haritası boyutlandırılamadı.");
 await page.mouse.click(box.x+box.width*.85,box.y+box.height*.85);
 const row=page.locator(".point-item").filter({hasText:"Test Nöbet Yeri"});
 await expect(row).toBeVisible();
 await expect(row).toContainText("35SMD23442946");
 page.off("dialog",creationDialog);
 page.once("dialog",dialog=>dialog.accept("Nöbet Noktası Yenilendi"));
 await row.locator("[data-edit-watch-name]").click();
 const renamedRow=page.locator(".point-item").filter({hasText:"Nöbet Noktası Yenilendi"});
 await expect(renamedRow).toBeVisible();
 page.once("dialog",dialog=>dialog.accept("35 SMD 2344-2946"));
 await renamedRow.locator("[data-edit-watch-mgrs]").click();
 await expect(page.locator(".point-item").filter({hasText:"Nöbet Noktası Yenilendi"})).toContainText("35SMD23442946");
 const siteId=await renamedRow.locator("[data-edit-watch-name]").getAttribute("data-edit-watch-name");
 const pin=page.locator('#watch-map-frame [data-watch-site="'+siteId+'"]');
 await expect(pin).toHaveAttribute("title","Nöbet Noktası Yenilendi");
 await pin.scrollIntoViewIfNeeded();
 const pinBox=await pin.boundingBox();
 if(!pinBox)throw new Error("Nöbet yeri işareti bulunamadı.");
 const beforePosition=await pin.evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}));
 await page.mouse.move(pinBox.x+pinBox.width/2,pinBox.y+pinBox.height/2);
 await page.mouse.down();
 await page.mouse.move(pinBox.x+pinBox.width/2+12,pinBox.y+pinBox.height/2+12,{steps:4});
 await expect.poll(()=>pin.evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}))).not.toEqual(beforePosition);
 await page.mouse.up();
 await expect(page.locator("#toast")).toContainText("Nöbet yeri konumu kaydedildi");
 const moved=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const tx=req.result.transaction("watchSites","readonly"),r=tx.objectStore("watchSites").getAll();r.onsuccess=()=>resolve(r.result.find(x=>x.name==="Nöbet Noktası Yenilendi"));r.onerror=()=>reject(r.error)};
 }));
 expect(moved.x).toBeGreaterThan(0);
 expect(moved.y).toBeGreaterThan(0);
 page.once("dialog",dialog=>dialog.accept());
 await renamedRow.locator("[data-delete-watch-site]").click();
 await expect(page.getByText("Nöbet Noktası Yenilendi")).toHaveCount(0);
});
test("aylık devriye görevi oluşturulur, düzenlenir ve personele yansır",async({page})=>{
 await adminWatch(page);
 const times=await page.evaluate(()=>{
  const pad=n=>String(n).padStart(2,"0"),start=new Date(Date.now()+5*60000),end=new Date(Date.now()+55*60000);
  const date=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
  const time=d=>pad(d.getHours())+":"+pad(d.getMinutes());
  return {date:date(start),start:time(start),end:time(end),month:date(start).slice(0,7)};
 });
 await page.locator("#monthly-month").fill(times.month);
 await page.locator('input[name="date"]').fill(times.date);
 await page.locator('input[name="startTime"]').fill(times.start);
 await page.locator('input[name="endTime"]').fill(times.end);
 await page.locator("#monthly-patrol-form button[type=submit]").click();
 const row=page.locator(".record-row").filter({hasText:"Devriye · Kışla 1"}).first();
 await expect(row).toBeVisible();
 await row.locator("[data-edit-monthly-task]").click();
 const updatedStart=await page.evaluate(()=>{
  const pad=n=>String(n).padStart(2,"0"),d=new Date(Date.now()+15*60000);
  return pad(d.getHours())+":"+pad(d.getMinutes());
 });
 const updatedEnd=await page.evaluate(()=>{
  const pad=n=>String(n).padStart(2,"0"),d=new Date(Date.now()+65*60000);
  return pad(d.getHours())+":"+pad(d.getMinutes());
 });
 await page.locator('input[name="startTime"]').fill(updatedStart);
 await page.locator('input[name="endTime"]').fill(updatedEnd);
 await page.locator("#monthly-patrol-form button[type=submit]").click();
 await expect(page.locator(".record-row").filter({hasText:"Devriye · Kışla 1"}).first()).toContainText(updatedStart);
 await page.getByRole("button",{name:"Rol değiştir"}).click();
 await chooseRole(page,"staff");
 await expect(page.getByText("Devriye · Kışla 1")).toBeVisible();
});
test("atanmış personel MGRS karesine girince nöbet yeri GPS ile otomatik işaretlenir",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:0.1,longitude:0.1,accuracy:4});
 await configureFirstWatchSite(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-open-watch-map]").click();
 await expect(page.getByRole("heading",{name:"Nöbet Haritası"})).toBeVisible();
 await page.screenshot({path:"test-results/screenshots/11-staff-watch-map-390.png",fullPage:true});
 expect(await page.locator('.staff-watch-map img[src*="içkuşak.PNG"]').count()).toBe(1);
 expect(await page.locator('.staff-watch-map img[src*="dışkuşak.PNG"]').count()).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=390)).toBe(true);
 await expect(page.locator(".watch-site-row").first().getByText("Kontrol edildi")).toBeVisible({timeout:10000});
 await expect(page.locator(".staff-watch-marker.checked")).toHaveCount(1);
 const count=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const tx=req.result.transaction("watchLogs","readonly"),r=tx.objectStore("watchLogs").getAll();r.onsuccess=()=>resolve(r.result.length);r.onerror=()=>reject(r.error)};
 }));
 expect(count).toBeGreaterThan(0);
});
test("GPS hata payı yüksekse elle teyit ister; nöbet eksikliği sorun akışına düşer",async({page,context})=>{
 await context.grantPermissions(["geolocation"]);
 await context.setGeolocation({latitude:0.1,longitude:0.1,accuracy:22});
 await configureFirstWatchSite(page);
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-open-watch-map]").click();
 await expect(page.locator(".watch-site-row").first().getByText("Kontrol edildi")).toBeVisible({timeout:10000});
 await page.locator("[data-watch-issue]").first().click();
 await page.locator("#watch-issue-description").fill("Nöbet yerinde örnek eksiklik.");
 await page.locator("[data-save-watch-issue]").click();
 await expect(page.locator("#toast")).toContainText("Nöbet yeri eksikliği sorun kaydına aktarıldı");
 await page.getByRole("button",{name:"Rol değiştir"}).click();
 await chooseRole(page,"admin");
 await page.locator('#bottom-nav [data-tab="issues"]').click();
 await expect(page.getByText("Nöbet yeri eksikliği")).toBeVisible();
});


test("Nöbet yeri çift dokunmada tek kontrol kaydı oluşturur",async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,"geolocation",{configurable:true,value:{
   watchPosition:()=>1,clearWatch:()=>{},
   getCurrentPosition:success=>success({coords:{latitude:0.1,longitude:0.1,accuracy:4},timestamp:Date.now()})
  }});
 });
 await configureFirstWatchSite(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-open-watch-map]").click();
 const button=page.locator("[data-watch-check]").first();
 await expect(button).toBeVisible();
 await button.evaluate(element=>{
  element.dispatchEvent(new MouseEvent("click",{bubbles:true}));
  element.dispatchEvent(new MouseEvent("click",{bubbles:true}));
 });
 await expect(page.locator(".watch-site-row").first().getByText("Kontrol edildi")).toBeVisible();
 const logs=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const tx=req.result.transaction("watchLogs","readonly"),q=tx.objectStore("watchLogs").getAll();
   q.onsuccess=()=>resolve(q.result.filter(item=>item.userId==="demo-staff").length);q.onerror=()=>reject(q.error);
  };
 }));
 expect(logs).toBe(1);
});


test("IndexedDB v3'ten v4'e geçiş mevcut kayıtları korur ve nöbet depolarını oluşturur",async({page})=>{
 await page.goto("/manifest.webmanifest");
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("devriye-field-demo",3);
  request.onupgradeneeded=()=>request.result.createObjectStore("records",{keyPath:"id"});
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction("records","readwrite");
   tx.objectStore("records").put({id:"migration-record",formTitle:"Migration Koruma Kaydı",createdByName:"Demo Personel",createdAt:new Date().toISOString(),formVersion:1,passed:true,score:100});
   tx.oncomplete=()=>{db.close();resolve()};
   tx.onerror=()=>reject(tx.error);
  };
 }));
 await chooseRole(page,"admin");
 await page.locator('#bottom-nav [data-tab="records"]').click();
 await expect(page.getByText("Migration Koruma Kaydı")).toBeVisible();
 const stores=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open("devriye-field-demo",4);
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result;resolve([...db.objectStoreNames]);db.close()};
 }));
 expect(stores).toContain("watchSites");
 expect(stores).toContain("watchSchedules");
 expect(stores).toContain("watchLogs");
});

test("eski cihaz harita ayarları varsayılan PNG'ye düzeltilir, kullanıcının yerel harita verisi korunur",async({page})=>{
 await chooseRole(page,"admin");
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result,tx=db.transaction(["barracks","maps"],"readwrite"),store=tx.objectStore("barracks"),get=store.get("k1");
   get.onsuccess=()=>store.put({...get.result,innerMap:"./wrong-inner.PNG",outerMap:"./wrong-outer.PNG"});
   tx.objectStore("maps").put({id:"k1-inner",barracksId:"k1",zone:"inner",blob:new Blob(["preserve"],{type:"image/png"}),name:"legacy-user-map.png",updatedAt:new Date().toISOString()});
   tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
  };
 }));
 await page.reload();
 await page.locator('#view .role-card').first().waitFor();
 const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result,tx=db.transaction(["barracks","maps"],"readonly");
   const a=tx.objectStore("barracks").get("k1"),m=tx.objectStore("maps").get("k1-inner");
   tx.oncomplete=()=>{resolve({barracks:a.result,legacyMap:m.result})};tx.onerror=()=>reject(tx.error);
  };
 }));
 expect(result.barracks.map).toBe("./harita.PNG");
 expect(result.barracks.innerMap).toBe("./harita.PNG");
 expect(result.barracks.outerMap).toBe("./harita.PNG");
 expect(result.legacyMap.name).toBe("legacy-user-map.png");
 expect(result.legacyMap).toBeTruthy();
});
