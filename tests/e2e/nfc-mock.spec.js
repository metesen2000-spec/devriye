import {test,expect} from "@playwright/test";

test("NFC NDEF kartı okutulup kaydedilir ve yeni kod karta yazılır",async({page})=>{
 await page.addInitScript(()=>{
  class MockNDEFReader extends EventTarget{
   async scan(){
    const bytes=new TextEncoder().encode("\x02enNFC-TEST-01");
    const data=new DataView(bytes.buffer);
    setTimeout(()=>{const event=new Event("reading");Object.defineProperty(event,"message",{value:{records:[{recordType:"text",data}]}});this.dispatchEvent(event)},20);
   }
   async write({records}){window.__nfcWritten=records;}
  }
  Object.defineProperty(window,"isSecureContext",{configurable:true,value:true});
  Object.defineProperty(window,"NDEFReader",{configurable:true,value:MockNDEFReader});
 });
 await page.goto("/");
 await page.locator('#view .role-card[data-role="admin"]').click();
 await page.locator('#bottom-nav [data-tab="buildings"]').click();
 await page.locator("[data-register-nfc]").first().click();
 await expect(page.locator("#toast")).toContainText("NFC kartı bu kontrol noktasına kaydedildi");
 const saved=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("devriye-field-demo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const tx=req.result.transaction("points","readonly"),get=tx.objectStore("points").get("k1-i-01");get.onsuccess=()=>resolve(get.result.nfcTagId);get.onerror=()=>reject(get.error)};
 }));
 expect(saved).toBe("nfc-test-01");
 await page.locator("[data-write-nfc]").first().click();
 await expect(page.locator("#toast")).toContainText("NFC karta kontrol noktası kodu yazıldı");
 const written=await page.evaluate(()=>window.__nfcWritten?.[0]?.data);
 expect(written).toBe("DEVRIYE:DEMO-IC-01");
});
