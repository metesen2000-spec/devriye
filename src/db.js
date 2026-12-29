const DB_NAME = "devriye-field-demo";
const DB_VERSION = 3;
const STORES = {
  users: [["role","role"],["active","active"]],
  barracks: [["active","active"]],
  points: [["barracksId","barracksId"],["zone","zone"],["active","active"]],
  routes: [["barracksId","barracksId"],["active","active"]],
  tasks: [["assignedTo","assignedTo"],["status","status"],["startsAt","startsAt"],["dueAt","dueAt"]],
  forms: [["active","active"]],
  formVersions: [["formId","formId"],["version","version"]],
  records: [["formId","formId"],["assignedTo","assignedTo"],["createdAt","createdAt"]],
  issues: [["status","status"],["assigneeId","assigneeId"],["dueAt","dueAt"]],
  patrols: [["userId","userId"],["status","status"],["startedAt","startedAt"]],
  events: [["actorId","actorId"],["pointId","pointId"],["occurredAt","occurredAt"]],
  incidents: [["createdBy","createdBy"],["createdAt","createdAt"],["status","status"]],
  settings: []
};
function requestResult(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB isteği başarısız."));
  });
}
function transactionDone(tx) {
  return new Promise((resolve,reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Veri işlemi başarısız."));
    tx.onabort = () => reject(tx.error || new Error("Veri işlemi iptal edildi."));
  });
}
function validId(value){return value&&typeof value.id==="string"&&value.id.trim();}
export class DevriyeDB {
  constructor(){this.db=null;}
  async open(){
    if(!("indexedDB" in window))throw new Error("Bu tarayıcı IndexedDB desteği sunmuyor.");
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const db=req.result,tx=req.transaction;
      for(const [name,indexes] of Object.entries(STORES)){
        const store=db.objectStoreNames.contains(name)?tx.objectStore(name):db.createObjectStore(name,{keyPath:"id"});
        for(const [indexName,keyPath] of indexes){
          if(!store.indexNames.contains(indexName))store.createIndex(indexName,keyPath,{unique:false});
        }
      }
    };
    this.db=await requestResult(req);
    this.db.onversionchange=()=>this.db?.close();
    return this;
  }
  assertStore(name){if(!this.db||!this.db.objectStoreNames.contains(name))throw new Error("Veri deposu bulunamadı: "+name);}
  async all(name){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readonly"),done=transactionDone(tx);
    const values=await requestResult(tx.objectStore(name).getAll());
    await done;return values;
  }
  async get(name,id){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readonly"),done=transactionDone(tx);
    const value=await requestResult(tx.objectStore(name).get(id));
    await done;return value||null;
  }
  async put(name,value){
    this.assertStore(name);
    if(!validId(value))throw new Error("Kayıt kimliği zorunludur.");
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx);
    tx.objectStore(name).put(value);
    await done;return value;
  }
  async bulkPut(name,values){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx),store=tx.objectStore(name);
    for(const value of values){
      if(!validId(value)){tx.abort();throw new Error("Toplu kayıtta kimlik zorunludur.");}
      store.put(value);
    }
    await done;
  }
  async byIndex(name,index,value){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readonly"),done=transactionDone(tx),store=tx.objectStore(name);
    if(!store.indexNames.contains(index))throw new Error("Dizin bulunamadı: "+index);
    const values=await requestResult(store.index(index).getAll(value));
    await done;return values;
  }
  async remove(name,id){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx);
    tx.objectStore(name).delete(id);await done;
  }
  async savePatrolCheck(patrol,event,task){
    const names=task?["patrols","events","tasks"]:["patrols","events"];
    names.forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(names,"readwrite"),done=transactionDone(tx);
    tx.objectStore("patrols").put(patrol);
    tx.objectStore("events").put(event);
    if(task)tx.objectStore("tasks").put(task);
    await done;
  }
  async saveFormSubmission(record,issues,event,task){
    const names=["records","issues","events",...(task?["tasks"]:[])];
    names.forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(names,"readwrite"),done=transactionDone(tx);
    tx.objectStore("records").put(record);
    issues.forEach(issue=>tx.objectStore("issues").put(issue));
    tx.objectStore("events").put(event);
    if(task)tx.objectStore("tasks").put(task);
    await done;
  }
  async saveIncident(incident,event){
    ["incidents","events"].forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(["incidents","events"],"readwrite"),done=transactionDone(tx);
    tx.objectStore("incidents").put(incident);
    tx.objectStore("events").put(event);
    await done;
  }
}
export const demoBarracks=[
  {id:"k1",name:"Kışla 1",map:"./harita.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG",active:true},
  {id:"k2",name:"Kışla 2",map:"./harita2.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG",active:true},
  {id:"k3",name:"Kışla 3",map:"./harita3.PNG",innerMap:"./içkuşak.PNG",outerMap:"./dışkuşak.PNG",active:true}
];
function randomToken(){
  if(globalThis.crypto?.randomUUID)return crypto.randomUUID().replaceAll("-","");
  const bytes=new Uint8Array(18);crypto.getRandomValues(bytes);
  return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
export const demoPoints=[
  {id:"k1-i-01",barracksId:"k1",zone:"inner",name:"Ana giriş kontrolü",code:"IC-01",x:27,y:42,mgrs:"",nfcToken:"",qrToken:"",active:true,order:1},
  {id:"k1-i-02",barracksId:"k1",zone:"inner",name:"İç kuşak kontrolü",code:"IC-02",x:68,y:28,mgrs:"",nfcToken:"",qrToken:"",active:true,order:2,formId:"form-demo-hygiene"},
  {id:"k1-o-01",barracksId:"k1",zone:"outer",name:"Dış çevre kontrolü",code:"DK-01",x:51,y:73,mgrs:"",nfcToken:"",qrToken:"",active:true,order:1}
];
export async function seedDemo(db){
  const seeded=await db.get("settings","seed-v2");
  const now=Date.now(),iso=ms=>new Date(ms).toISOString(),staffId="demo-staff";
  if(!seeded){
    const route={id:"route-k1-inner",barracksId:"k1",name:"Çevre turu",zone:"inner",pointIds:["k1-i-01","k1-i-02"],active:true,createdAt:iso(now)};
    const tasks=[
      {id:"task-demo-tour",title:"Çevre turu",kind:"patrol",routeId:route.id,barracksId:"k1",assignedTo:staffId,startsAt:iso(now-15*60000),dueAt:iso(now+75*60000),note:"Kontrol noktalarını sırasıyla ziyaret edin.",priority:"normal",status:"waiting",quick:false},
      {id:"task-demo-form",title:"Mutfak hijyen denetimi",kind:"form",formId:"form-demo-hygiene",barracksId:"k1",assignedTo:staffId,startsAt:iso(now-10*60000),dueAt:iso(now+3*3600000),note:"Denetim formunu eksiksiz doldurun.",priority:"high",status:"waiting",quick:true}
    ];
    const form={id:"form-demo-hygiene",title:"Mutfak Hijyen Denetimi",active:true,passingScore:80,currentVersion:1};
    const version={id:"form-demo-hygiene-v1",formId:form.id,version:1,createdAt:iso(now),passingScore:80,questions:[
      {id:"q1",number:1,label:"Zemin ve tezgâh temiz mi?",type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
      {id:"q2",number:2,label:"Ekipmanlar çalışır durumda mı?",type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
      {id:"q3",number:3,label:"Gözlemlerinizi yazın.",type:"text",required:false,weight:0,scoreable:false,trigger:null},
      {id:"q4",number:4,label:"Uygunsuzluğun fotoğrafı",type:"photo",required:false,weight:0,scoreable:false,trigger:null}
    ]};
    await db.bulkPut("users",[
      {id:"demo-admin",role:"admin",displayName:"Demo Yönetici",phone:"",active:true},
      {id:staffId,role:"staff",displayName:"Demo Saha Personeli",phone:"",active:true}
    ]);
    await db.bulkPut("barracks",demoBarracks);
    await db.bulkPut("points",demoPoints);
    await db.put("routes",route);
    await db.bulkPut("tasks",tasks);
    await db.put("forms",form);
    await db.put("formVersions",version);
    await db.put("settings",{id:"seed-v2",createdAt:iso(now),demo:true,schemaVersion:2});
  }
  const formPoint=await db.get("points","k1-i-02");
  if(formPoint&&!formPoint.formId){formPoint.formId="form-demo-hygiene";await db.put("points",formPoint);}
  const points=await db.all("points");
  for(const point of points){
    let changed=false;
    if(!point.qrToken){point.qrToken=randomToken();changed=true;}
    if(point.nfcToken===undefined){point.nfcToken="";changed=true;}
    if(point.mgrs===undefined){point.mgrs="";changed=true;}
    if(changed)await db.put("points",point);
  }
  if(!await db.get("settings","seed-v3"))await db.put("settings",{id:"seed-v3",createdAt:iso(now),schemaVersion:3,demo:true});
}
