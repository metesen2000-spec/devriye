import {test,expect} from "@playwright/test";

async function admin(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="admin"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","admin");
}
test("Yönetici sorun atar, işleme alır, kanıtla çözer ve doğrular",async({page})=>{
 await admin(page);
 await page.locator('#bottom-nav [data-tab="issues"]').click();
 await page.locator("[data-open-issue]").first().click();
 await expect(page.getByText("Örnek uygunsuzluk")).toBeVisible();
 await page.locator("#issue-assignee").selectOption("demo-staff");
 await page.locator("[data-save-assignee]").click();
 await expect(page.locator("#toast")).toContainText("sorumlusu kaydedildi");
 await page.locator('[data-issue-transition="İşleniyor"]').click();
 await expect(page.locator("#toast")).toContainText("İşleniyor");
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZQAAAABJRU5ErkJggg==","base64");
 await page.locator("#issue-evidence").setInputFiles({name:"evidence.png",mimeType:"image/png",buffer:png});
 await page.locator("[data-issue-resolve]").click();
 await expect(page.locator("#toast")).toContainText("doğrulama bekliyor");
 await expect(page.locator('[data-issue-transition="Doğrulandı"]')).toBeVisible();
 await page.locator('[data-issue-transition="Doğrulandı"]').click();
 await expect(page.locator("#toast")).toContainText("Doğrulandı");
 await expect(page.locator("#view")).toContainText("Doğrulandı");
});
test("Yönetici reddedilen sorunu gerekçeyle İşleniyor durumuna döndürür",async({page})=>{
 await admin(page);
 await page.locator('#bottom-nav [data-tab="issues"]').click();
 await page.locator("[data-open-issue]").first().click();
 await page.locator('[data-issue-transition="İşleniyor"]').click();
 const dialog=page.waitForEvent("dialog");
 await page.locator('[data-issue-resolve]').click();
 // A photo is required before a record can be marked resolved.
 await expect(page.locator("#toast")).toContainText("zorunludur");
 await page.locator("#issue-evidence").setInputFiles({name:"evidence.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZQAAAABJRU5ErkJggg==","base64")});
 await page.locator("[data-issue-resolve]").click();
 await page.locator('[data-issue-reject]').click();
 const d=await dialog;await d.accept("Kanıt yeterli değil");
 await expect(page.locator("#toast")).toContainText("İşleniyor durumuna döndürüldü");
 await expect(page.locator("#view")).toContainText("Kanıt yeterli değil");
});
test("Yönetici kayıt detayında tüm cevapları görür ve PDF yazdırma eylemi çalışır",async({page})=>{
 await admin(page);
 await page.locator('#bottom-nav [data-tab="records"]').click();
 await page.locator("[data-open-record]").first().click();
 await expect(page.locator("#view")).toContainText("Zemin ve tezgâh temiz mi?");
 await expect(page.locator("#view")).toContainText("Gözlemlerinizi yazın.");
 await page.evaluate(()=>{window.__printCalled=false;window.print=()=>{window.__printCalled=true}});
 await page.locator("[data-record-pdf]").click();
 expect(await page.evaluate(()=>window.__printCalled)).toBe(true);
});
test("Yönetici ekip görünümünde altı personel ve hesaplanmış görev sayaçları görür",async({page})=>{
 await admin(page);
 await page.locator('#bottom-nav [data-tab="account"]').click();
 await page.locator('[data-admin-sub="team"]').click();
 await expect(page.locator("#view")).toContainText("Demo Personel 01");
 await expect(page.locator("#view")).toContainText("Demo Personel 06");
 await expect(page.locator("#view")).toContainText("Bekliyor");
});
