const DB_NAME = "devriye-field-demo";
const DB_VERSION = 1;
const STORES = ["users","barracks","points","routes","tasks","forms","formVersions","records","issues","patrols","events","settings"];

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB isteği başarısız."));
  });
}
function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Veri işlemi başarısız."));
    tx.onabort = () => reject(tx.error || new Error("Veri işlemi iptal edildi."));
  });
}
export class DevriyeDB {
  constructor() { this.db = null; }
  async open() {
    if (!("indexedDB" in window)) throw new Error("Bu tarayıcı IndexedDB desteği sunmuyor.");
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      }
    };
    this.db = await requestResult(req);
    return this;
  }
  async all(store) {
    const tx = this.db.transaction(store, "readonly");
    const result = await requestResult(tx.objectStore(store).getAll());
    await transactionDone(tx);
    return result;
  }
  async put(store, value) {
    const tx = this.db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    await transactionDone(tx);
    return value;
  }
  async bulkPut(store, values) {
    const tx = this.db.transaction(store, "readwrite");
    const os = tx.objectStore(store);
    values.forEach(value => os.put(value));
    await transactionDone(tx);
  }
  async clear(store) {
    const tx = this.db.transaction(store, "readwrite");
    tx.objectStore(store).clear();
    await transactionDone(tx);
  }
  async get(store, id) {
    const tx = this.db.transaction(store, "readonly");
    const result = await requestResult(tx.objectStore(store).get(id));
    await transactionDone(tx);
    return result || null;
  }
}

export const demoBarracks = [
  {id:"k1",name:"Kışla 1",map:"./harita.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG"},
  {id:"k2",name:"Kışla 2",map:"./harita2.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG"},
  {id:"k3",name:"Kışla 3",map:"./harita3.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG"}
];
export const demoPoints = [
  {id:"k1-i-01",barracksId:"k1",zone:"inner",name:"Ana giriş kontrolü",code:"IC-01",x:27,y:42,mgrs:"",nfcTagId:"",qrToken:"DEMO-IC-01",active:true},
  {id:"k1-i-02",barracksId:"k1",zone:"inner",name:"İç kuşak kuzey",code:"IC-02",x:68,y:28,mgrs:"",nfcTagId:"",qrToken:"DEMO-IC-02",active:true},
  {id:"k1-o-01",barracksId:"k1",zone:"outer",name:"Dış çevre kontrolü",code:"DK-01",x:51,y:73,mgrs:"",nfcTagId:"",qrToken:"DEMO-DK-01",active:true}
];
export async function seedDemo(db) {
  const existing = await db.all("settings");
  if (existing.some(x => x.id === "seed-v1")) return;
  await db.bulkPut("users",[
    {id:"demo-admin",role:"admin",displayName:"Demo Yönetici",phone:""},
    {id:"demo-staff",role:"staff",displayName:"Demo Saha Personeli",phone:""}
  ]);
  await db.bulkPut("barracks",demoBarracks);
  await db.bulkPut("points",demoPoints);
  await db.put("settings",{id:"seed-v1",createdAt:new Date().toISOString(),demo:true});
}
