import {test,expect} from "@playwright/test";

async function admin(page){
 await page.goto("/");
 await page.locator('#view .role-card[data-role="admin"]').click();
 await expect(page.locator("body")).toHaveAttribute("data-current-role","admin");
 await page.locator('#bottom-nav [data-tab="buildings"]').click();
 await expect(page.getByRole("heading",{name:"Harita yönetimi"})).toBeVisible();
}
test("Yönetici kontrol noktası için QR üretir ve yazdırma görünümünü açar",async({page})=>{
 await admin(page);
 await expect(page.locator("#barracks-select option")).toHaveCount(3);
 await page.locator("[data-show-qr]").first().click();
 await expect(page.locator("#qr-print")).toBeVisible();
 await expect(page.locator("#point-qr")).toBeVisible();
 expect(await page.evaluate(()=>typeof window.qrcode)).toBe("function");
 await page.evaluate(()=>{window.__printCalled=false;window.print=()=>{window.__printCalled=true}});
 await page.locator("[data-print-qr]").click();
 expect(await page.evaluate(()=>window.__printCalled)).toBe(true);
});
test("Yönetici kontrol noktasının MGRS koordinatını düzenler ve NFC desteği yoksa açık uyarı alır",async({page})=>{
 await admin(page);
 page.once("dialog",dialog=>dialog.accept("35 SMD 2344-2946"));
 await page.locator("[data-edit-mgrs]").first().click();
 await expect(page.locator(".point-item").first()).toContainText("35SMD23442946");
 await page.locator("[data-register-nfc]").first().click();
 await expect(page.locator("#toast")).toContainText("Web NFC desteklemiyor");
 await page.locator("[data-write-nfc]").first().click();
 await expect(page.locator("#toast")).toContainText("Web NFC desteklemiyor");
});
test("Yönetici yeni kontrol noktası oluştururken 10 m MGRS zorunludur",async({page})=>{
 await admin(page);
 const answers=["Demo Nokta","DEMO-IC-04","35 SMD 2344-2946"];
 page.on("dialog",dialog=>dialog.accept(answers.shift()));
 await page.locator("#add-point").click();
 const map=page.locator("#map-frame img");
 await map.click({position:{x:15,y:15}});
 await expect(page.getByText("Demo Nokta")).toBeVisible();
 await expect(page.locator(".point-item").filter({hasText:"Demo Nokta"})).toContainText("35SMD23442946");
});
