import {test,expect} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test.beforeAll(()=>fs.mkdirSync(path.resolve("test-results/screenshots"),{recursive:true}));
async function noHorizontalOverflow(page){
  const sizes=await page.evaluate(()=>({
    viewport:document.documentElement.clientWidth,
    document:document.documentElement.scrollWidth,
    body:document.body.scrollWidth
  }));
  expect(sizes.document,JSON.stringify(sizes)).toBeLessThanOrEqual(sizes.viewport+1);
  expect(sizes.body,JSON.stringify(sizes)).toBeLessThanOrEqual(sizes.viewport+1);
}

async function assertTouchTargets(page){
 const small=await page.locator("#view button:visible, #bottom-nav button:visible, #view input:visible, #view select:visible, #view textarea:visible").evaluateAll(elements=>elements.map(element=>{
  const rect=element.getBoundingClientRect();
  return {label:(element.innerText||element.getAttribute("aria-label")||"").trim(),width:Math.round(rect.width),height:Math.round(rect.height)};
 }).filter(item=>item.width<44||item.height<44));
 expect(small,"44×44 px altındaki görünür düğmeler").toEqual([]);
}
async function snap(page,name){
  await page.screenshot({path:path.resolve("test-results/screenshots",name+".png"),fullPage:true});
}
test("390 px: staff ve admin ekranları açılır, navigasyon çalışır ve taşma üretmez",async({page})=>{
  const pageErrors=[];const consoleMessages=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")consoleMessages.push(message.text())});
  await page.goto("/");
  await expect(page.locator("#view .eyebrow")).toHaveText("SAHA DENETİMİ · DEVRİYE");
  await expect(page.locator("#view .page-title")).toHaveCount(0);
  await expect(page.locator("#view .subtitle")).toHaveCount(0);
  await expect(page.locator(".brand-logo")).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"00-rol-secimi");

  await page.locator('.role-card[data-role="staff"]').click();
  await expect(page.locator("#staff-identity-form")).toBeVisible();
  await page.locator('input[name="fullName"]').fill("Demo Saha Personeli");
  await page.locator('input[name="registryNumber"]').fill("123456");
  await page.locator('input[name="unit"]').fill("Demo Birlik");
  await page.locator('input[name="patrolTime"]').fill("08:00");
  await page.locator("#staff-identity-form button[type=submit]").click();
  await expect(page.locator("#bottom-nav button")).toHaveCount(5);
  await expect(page.getByRole("heading",{name:"Görevlerin"})).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"01-personel-bugun");

  await page.locator("[data-start-task]").click();
  await expect(page.getByRole("heading",{name:"Devriye"})).toBeVisible();
  await expect(page.locator(".point-item")).toHaveCount(2);
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"02-personel-devriye");

  await page.locator(".tabs").getByRole("button",{name:"Geçmiş"}).click();
  await expect(page.getByText("Geçmiş devriye yok")).toBeVisible();
  await snap(page,"03-personel-devriye-gecmis");

  await page.locator('#bottom-nav [data-tab="forms"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-tab","forms");
  await expect(page.locator("#view .page-title")).toHaveText("Form Doldur");
  console.log("AFTER_FORMS_NAV",JSON.stringify({role:await page.locator("body").getAttribute("data-current-role"),tab:await page.locator("body").getAttribute("data-tab"),formButtons:await page.locator("#view [data-open-form]").count()}));
  await page.locator("#view [data-open-form]").first().click();
  await expect(page.locator("body")).toHaveAttribute("data-form","form-demo-hygiene");
  await expect(page.locator("#view .page-title")).toContainText("Mutfak Hijyen Denetimi");
  await expect(page.locator(".question-field")).toHaveCount(4);
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"04-personel-form");
  expect(await page.locator("body").getAttribute("data-current-role")).toBe("staff");
  await expect(page.locator("#view [data-back-forms]")).toBeVisible();
  await page.locator("#view [data-back-forms]").click();
  await expect(page.locator("body")).toHaveAttribute("data-form","");
  await expect(page.locator("#view .page-title")).toHaveText("Form Doldur");
  await page.locator('#bottom-nav [data-tab="issues"]').click();
  await expect(page.getByRole("heading",{name:"Sorunlar"})).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"05-personel-sorunlar");

  await page.getByRole("button",{name:"Hesabım"}).click();
  await expect(page.getByRole("heading",{name:"Hesabım"})).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"06-personel-hesabim");
  expect(pageErrors, "Personel ekranlarında JavaScript çalışma zamanı hatası oluşmamalı").toEqual([]);

  await page.locator("#role-switch").click();
  await page.locator('.role-card[data-role="admin"]').click();
  await expect(page.getByRole("heading",{name:"Ana Sayfa"})).toBeVisible();
  await expect(page.locator("#bottom-nav button")).toHaveCount(5);
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"07-yonetici-ana-sayfa");

  await page.locator('#bottom-nav [data-tab="issues"]').click();
  await expect(page.getByRole("heading",{name:"Sorunlar"})).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"08-yonetici-sorunlar");

  await page.locator("#bottom-nav").getByRole("button",{name:"Kayıtlar"}).click();
  await expect(page.getByRole("heading",{name:"Kayıtlar"})).toBeVisible();
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
  await snap(page,"09-yonetici-kayitlar");

  await page.locator("#bottom-nav").getByRole("button",{name:"Binalar"}).click();
  await expect(page.getByRole("heading",{name:"Binalar"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Kışla 1 · Genel harita"})).toBeVisible();
  await expect(page.locator("#building-map-frame")).toBeVisible();
  await expect(page.locator("[data-add-building-marker]")).toHaveCount(2);
  await expect(page.locator(".tabs")).toHaveCount(0);
  await expect(page.getByRole("button",{name:/Kontrol noktası oluştur/i})).toHaveCount(0);
  await page.waitForFunction(()=>document.querySelector(".building-base-map")?.naturalWidth>0);
  for (const [id,filename,title] of [["k2","harita2.PNG","Kışla 2"],["k3","harita3.PNG","Kışla 3"],["k1","harita.PNG","Kışla 1"]]) {
    await page.locator("#barracks-select").selectOption(id);
    await expect(page.locator(".building-base-map")).toHaveAttribute("src","./"+filename);
    await expect(page.getByRole("heading",{name:title+" · Genel harita"})).toBeVisible();
    await page.waitForFunction(()=>document.querySelector(".building-base-map")?.naturalWidth>0);
    await noHorizontalOverflow(page);
    await assertTouchTargets(page);
    await snap(page,"kislalar-"+id);
  }
  await snap(page,"10-yonetici-binalar");

  await page.getByRole("button",{name:"Hesabım"}).click();
  await expect(page.getByRole("heading",{name:"Hesabım"})).toBeVisible();
  await snap(page,"11-yonetici-hesabim");
  await page.getByRole("button",{name:/Ekip/i}).click();
  await expect(page.getByRole("heading",{name:"Ekip"})).toBeVisible();
  await snap(page,"12-yonetici-ekip");
  await page.locator("#bottom-nav").getByRole("button",{name:"Hesabım"}).click();
  await page.getByRole("button",{name:/Analitik/i}).click();
  await expect(page.getByRole("heading",{name:"Analitik"})).toBeVisible();
  await snap(page,"13-yonetici-analitik");
  await page.getByRole("button",{name:"Rol değiştir"}).click();
  expect(pageErrors, "Yönetici ekranlarında JavaScript çalışma zamanı hatası oluşmamalı").toEqual([]);
  expect(consoleMessages, "Yönetici ekranlarında konsol hatası oluşmamalı").toEqual([]);
});

test("Binalar kuşak işaretleri eklenir, sürüklenir, yenilemede ve kışla değişiminde korunur",async({page})=>{
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/");
 await page.locator('[data-role="admin"]').click();
 await page.locator("#bottom-nav").getByRole("button",{name:"Binalar"}).click();
 const frame=page.locator("#building-map-frame");
 await page.getByRole("button",{name:/Dış kuşak işareti ekle/i}).click();
 await expect(frame.locator('[data-building-marker^="new:"]')).toHaveCount(1);
 await page.getByRole("button",{name:/İç kuşak işareti ekle/i}).click();
 await expect(frame.locator('[data-building-marker^="new:"]')).toHaveCount(2);
 const pins=frame.locator('[data-building-marker^="new:"]');
 const before=await pins.nth(0).evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}));
 const box=await pins.nth(0).boundingBox();if(!box)throw new Error("İşaret boyutlandırılamadı.");
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+box.width/2+45,box.y+box.height/2+30,{steps:5});await page.mouse.up();
 const moved=await pins.nth(0).evaluate(el=>({x:el.style.getPropertyValue("--x"),y:el.style.getPropertyValue("--y")}));
 expect(moved).not.toEqual(before);
 await page.reload();
 await page.locator('[data-role="admin"]').click();
 await page.locator("#bottom-nav").getByRole("button",{name:"Binalar"}).click();
 await expect(page.locator("#building-map-frame [data-building-marker^='new:']")).toHaveCount(2);
 await page.locator("#barracks-select").selectOption("k2");
 await expect(page.locator("#building-map-frame [data-building-marker^='new:']")).toHaveCount(0);
 await page.getByRole("button",{name:/Dış kuşak işareti ekle/i}).click();
 await expect(page.locator("#building-map-frame [data-building-marker^='new:']")).toHaveCount(1);
 await page.locator("#barracks-select").selectOption("k1");
 await expect(page.locator("#building-map-frame [data-building-marker^='new:']")).toHaveCount(2);
 expect(errors).toEqual([]);
});

test("Service worker çevrimdışı yeniden açılışı sağlar",async({page,context})=>{
  await page.goto("/");
  await page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller){
      await new Promise(resolve=>navigator.serviceWorker.addEventListener("controllerchange",resolve,{once:true}));
    }
  });
  await page.reload();
  await expect(page.locator("#view .eyebrow")).toHaveText("SAHA DENETİMİ · DEVRİYE");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#view .eyebrow")).toHaveText("SAHA DENETİMİ · DEVRİYE");
  await noHorizontalOverflow(page);
  await assertTouchTargets(page);
});
