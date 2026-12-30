import {test,expect} from "@playwright/test";

async function staff(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="staff"]').click();
 await page.locator('input[name="fullName"]').fill("Kaydırma Testi");
 await page.locator('input[name="registryNumber"]').fill("SWIPE-01");
 await page.locator('input[name="unit"]').fill("Test Birliği");
 await page.locator('input[name="patrolTime"]').fill("08:00");
 await page.locator("#staff-identity-form button[type=submit]").click();
 await expect(page.locator("body")).toHaveAttribute("data-tab","today");
}
async function swipe(page,{startX=300,endX=80,startY=360,endY=360}={}){
 await page.evaluate(({startX,endX,startY,endY})=>{
  const view=document.querySelector("#view");
  const init={bubbles:true,cancelable:true,pointerId:7,pointerType:"touch",isPrimary:true};
  view.dispatchEvent(new PointerEvent("pointerdown",{...init,clientX:startX,clientY:startY}));
  window.dispatchEvent(new PointerEvent("pointermove",{...init,clientX:endX,clientY:endY}));
  window.dispatchEvent(new PointerEvent("pointerup",{...init,clientX:endX,clientY:endY}));
 },{startX,endX,startY,endY});
 await page.waitForTimeout(520);
}
test("Saha personeli sekmeleri kaydırmayla sıralı değişir ve form yanıtı korunur",async({page})=>{
 await staff(page);
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","forms");
 await expect(page.locator('#bottom-nav [data-tab="forms"]')).toHaveClass(/active/);
 await page.locator("#view [data-open-form]").first().click();
 await page.locator('input[name="answer-q1"][value="yes"]').check();
 await page.locator('textarea[name="answer-q11"]').fill("Kaydırma sırasında korunacak not.");
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","patrol");
 await swipe(page,{startX:80,endX:300});
 await expect(page.locator("body")).toHaveAttribute("data-tab","forms");
 await expect(page.locator('input[name="answer-q1"][value="yes"]')).toBeChecked();
 await expect(page.locator('textarea[name="answer-q11"]')).toHaveValue("Kaydırma sırasında korunacak not.");
 await expect(page.locator('#bottom-nav [data-tab="forms"]')).toHaveClass(/active/);
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","patrol");
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","issues");
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","account");
});
test("İlk ve son sekmede sınır yönündeki kaydırma geçiş yapmaz; dikey hareket sekmeyi değiştirmez",async({page})=>{
 await staff(page);
 await swipe(page,{startX:80,endX:300});
 await expect(page.locator("body")).toHaveAttribute("data-tab","today");
 await swipe(page,{startX:300,endX:280,startY:500,endY:620});
 await expect(page.locator("body")).toHaveAttribute("data-tab","today");
 for(let i=0;i<4;i++)await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","account");
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","account");
});
test("Ekranın kenarından başlayan hareket sayfa değiştirmez",async({page})=>{
 await staff(page);
 await swipe(page,{startX:8,endX:180});
 await expect(page.locator("body")).toHaveAttribute("data-tab","today");
 await swipe(page,{startX:382,endX:180});
 await expect(page.locator("body")).toHaveAttribute("data-tab","today");
});

test("Nöbet haritasındaki GPS takibi sekme değiştirirken sürer",async({page})=>{
 await page.addInitScript(()=>{
  let cleared=0;
  Object.defineProperty(navigator,"geolocation",{configurable:true,value:{
   watchPosition:()=>1,
   clearWatch:()=>{cleared++},
   getCurrentPosition:()=>{}
  }});
  Object.defineProperty(window,"__gpsCleared",{get:()=>cleared});
 });
 await staff(page);
 await page.locator('#bottom-nav [data-tab="patrol"]').click();
 await page.locator("[data-open-watch-map]").click();
 await expect.poll(()=>page.evaluate(()=>window.__gpsCleared)).toBe(0);
 await swipe(page);
 await expect(page.locator("body")).toHaveAttribute("data-tab","issues");
 expect(await page.evaluate(()=>window.__gpsCleared)).toBe(0);
 await swipe(page,{startX:80,endX:300});
 await expect(page.locator("body")).toHaveAttribute("data-tab","patrol");
 await page.locator("[data-close-watch-map]").click();
 expect(await page.evaluate(()=>window.__gpsCleared)).toBe(1);
});
