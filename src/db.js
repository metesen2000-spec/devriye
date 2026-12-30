const DB_NAME = "devriye-field-demo";
import {positionToMgrs10m} from "./geo.js";

const DB_VERSION = 5;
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
  events: [["actorId","actorId"],["pointId","pointId"],["occurredAt","occurredAt"],["patrolId","patrolId"]],
  readings: [["patrolId","patrolId"],["pointId","pointId"],["checkedAt","checkedAt"]],
  incidentReports: [["createdBy","createdBy"],["createdAt","createdAt"],["status","status"]],
  media: [["ownerId","ownerId"],["createdAt","createdAt"]],
  maps: [["barracksId","barracksId"],["zone","zone"],["updatedAt","updatedAt"]],
  buildings: [["barracksId","barracksId"],["active","active"]],
  watchSites: [["barracksId","barracksId"],["zone","zone"],["active","active"]],
  watchSchedules: [["userId","userId"],["barracksId","barracksId"],["month","month"],["startsAt","startsAt"]],
  watchLogs: [["userId","userId"],["siteId","siteId"],["scheduleId","scheduleId"],["checkedAt","checkedAt"]],
  buildingMarkers: [["barracksId","barracksId"],["zone","zone"]],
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
export class DevriyeDB {
  constructor(){ this.db=null; }
  async open(){
    if(!("indexedDB" in window)) throw new Error("Bu tarayıcı IndexedDB desteği sunmuyor.");
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const db=req.result;
      for(const [name,indexes] of Object.entries(STORES)){
        const store=db.objectStoreNames.contains(name)?req.transaction.objectStore(name):db.createObjectStore(name,{keyPath:"id"});
        for(const [indexName,keyPath] of indexes){
          if(!store.indexNames.contains(indexName)) store.createIndex(indexName,keyPath,{unique:false});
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
    await done; return values;
  }
  async get(name,id){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readonly"),done=transactionDone(tx);
    const value=await requestResult(tx.objectStore(name).get(id));
    await done; return value||null;
  }
  async put(name,value){
    this.assertStore(name);
    if(!value||typeof value.id!=="string"||!value.id.trim())throw new Error("Kayıt kimliği zorunludur.");
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx);
    tx.objectStore(name).put(value);
    await done; return value;
  }
  async bulkPut(name,values){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx),store=tx.objectStore(name);
    for(const value of values){
      if(!value||typeof value.id!=="string"||!value.id.trim()){tx.abort();throw new Error("Toplu kayıtta kimlik zorunludur.");}
      store.put(value);
    }
    await done;
  }
  async byIndex(name,index,value){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readonly"),done=transactionDone(tx);
    const store=tx.objectStore(name);
    if(!store.indexNames.contains(index))throw new Error("Dizin bulunamadı: "+index);
    const values=await requestResult(store.index(index).getAll(value));
    await done; return values;
  }
  async remove(name,id){
    this.assertStore(name);
    const tx=this.db.transaction(name,"readwrite"),done=transactionDone(tx);
    tx.objectStore(name).delete(id);
    await done;
  }
  async savePatrolCheck(patrol,event,task){
    const names=task?["patrols","events","tasks"]:["patrols","events"];
    names.forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(names,"readwrite"),done=transactionDone(tx);
    tx.objectStore("patrols").put(patrol);tx.objectStore("events").put(event);
    if(task)tx.objectStore("tasks").put(task);
    await done;
  }
  async saveFormSubmission(record,issues,event,task){
    const names=["records","issues","events",...(task?["tasks"]:[])];
    names.forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(names,"readwrite"),done=transactionDone(tx);
    tx.objectStore("records").put(record);issues.forEach(issue=>tx.objectStore("issues").put(issue));
    tx.objectStore("events").put(event);if(task)tx.objectStore("tasks").put(task);
    await done;
  }
  async saveIncidentReport(report,event){
    ["incidentReports","events"].forEach(name=>this.assertStore(name));
    const tx=this.db.transaction(["incidentReports","events"],"readwrite"),done=transactionDone(tx);
    tx.objectStore("incidentReports").put(report);tx.objectStore("events").put(event);
    await done;
  }
}
export const demoBarracks=[
  {id:"k1",name:"Kışla 1",map:"./harita.PNG",active:true},
  {id:"k2",name:"Kışla 2",map:"./harita2.PNG",active:true},
  {id:"k3",name:"Kışla 3",map:"./harita3.PNG",active:true}
];
export const demoPoints=[
  {id:"k1-i-01",barracksId:"k1",zone:"inner",name:"Ana giriş kontrolü",code:"IC-01",x:27,y:42,mgrs:"",nfcTagId:"",qrToken:"DEMO-IC-01",active:true,order:1},
  {id:"k1-i-02",barracksId:"k1",zone:"inner",name:"İç kuşak kontrolü",code:"IC-02",x:68,y:28,mgrs:"",nfcTagId:"",qrToken:"DEMO-IC-02",active:true,order:2},
  {id:"k1-o-01",barracksId:"k1",zone:"outer",name:"Dış çevre kontrolü",code:"DK-01",x:51,y:73,mgrs:"",nfcTagId:"",qrToken:"DEMO-DK-01",active:true,order:1}
];
async function ensureDemoAssignments(db){
 const tasks=await db.all("tasks"),sites=await db.all("watchSites"),schedules=await db.all("watchSchedules");
 for(const user of await db.all("users")){
  if(user.role!=="staff")continue;
  const allowed=new Set([...(user.barracksIds||[]),...tasks.filter(task=>task.assignedTo===user.id).map(task=>task.barracksId),...schedules.filter(schedule=>schedule.userId===user.id).map(schedule=>schedule.barracksId)]);
  if(allowed.size&&(!Array.isArray(user.barracksIds)||allowed.size!==user.barracksIds.length))await db.put("users",{...user,barracksIds:[...allowed]});
 }
 for(const task of tasks.filter(item=>item.kind==="patrol"&&item.assignedTo&&item.routeId&&item.startsAt&&item.dueAt)){
  if(schedules.some(schedule=>schedule.taskId===task.id))continue;
  const route=await db.get("routes",task.routeId);
  const siteIds=sites.filter(site=>site.barracksId===task.barracksId&&site.active!==false&&(!route?.zone||site.zone===route.zone)).map(site=>site.id);
  await db.put("watchSchedules",{id:"watch-schedule-"+task.id,userId:task.assignedTo,barracksId:task.barracksId,siteIds,startsAt:task.startsAt,endsAt:task.dueAt,taskId:task.id,routeId:task.routeId,status:"active",createdAt:task.createdAt||task.startsAt});
 }
}

const WATCH_FORM_QUESTIONS = [
  {id:"q1",number:1,label:"Nöbetçi, nöbet mahallinde hazır ve teyakkuz hâlinde midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q2",number:2,label:"Kimlik ve nöbet saati, nöbet çizelgesine uygun mudur?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q3",number:3,label:"Durdurma, tanıma ve parola-işaret usullerini talimata uygun uygulamakta mıdır?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q4",number:4,label:"Nöbet talimatlarına, sorumluluk sahasına ve hassas noktalara hâkim midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q5",number:5,label:"Silah kullanma yetkisi, emniyet kuralları ve acil durum tedbirlerine hâkim midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q6",number:6,label:"Silah, mühimmat ve teçhizat noksansız ve faal midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q7",number:7,label:"Kılık kıyafet ve koruyucu teçhizatı talimata uygun mudur?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q8",number:8,label:"Muhabere ve alarm sistemleri faal, irtibat kontrolü yapılmış mıdır?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q9",number:9,label:"Aydınlatma, çevre emniyeti ve kamera sistemleri faal midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q10",number:10,label:"Nöbet mahalli düzenli, devir teslim ve vukuat kayıtları eksiksiz midir?",type:"yesno",required:true,weight:10,trigger:"no"},
  {id:"q11",number:11,label:"İlave Hususlar",type:"text",required:false,weight:0,scoreable:false,trigger:null},
  {id:"q12",number:12,label:"Uygunsuzluğun fotoğrafı",type:"photo",required:false,weight:0,scoreable:false,trigger:null}
];

async function ensureWatchInspectionForm(db){
  const form=await db.get("forms","form-demo-hygiene");
  if(form){
    await db.put("forms",{...form,title:"Nöbet Yeri Kontrol Formu",currentVersion:2,passingScore:80});
    const version={id:"form-demo-hygiene-v2",formId:form.id,version:2,createdAt:new Date().toISOString(),passingScore:80,questions:WATCH_FORM_QUESTIONS};
    if(!await db.get("formVersions",version.id)) await db.put("formVersions",version);
  }
  for(const task of await db.all("tasks")){
    if(task.formId==="form-demo-hygiene"&&task.title!=="Nöbet Yeri Kontrol Formu"){
      await db.put("tasks",{...task,title:"Nöbet Yeri Kontrol Formu",note:"Nöbet yeri kontrol formunu eksiksiz doldurun."});
    }
  }
  const sample=await db.get("records","demo-record-01");
  if(sample&&sample.formId==="form-demo-hygiene"&&sample.formVersion!==2){
    const answers=Object.fromEntries(WATCH_FORM_QUESTIONS.slice(0,10).map(q=>[q.id,"yes"]));
    answers.q11="Örnek nöbet yeri kontrol kaydı.";
    await db.put("records",{...sample,formTitle:"Nöbet Yeri Kontrol Formu",formVersion:2,answers,questions:WATCH_FORM_QUESTIONS.map(q=>({...q})),score:100,passed:true});
  }
}

export async function seedDemo(db){
  if(await db.get("settings","seed-v4")){
    const zeroMgrs=positionToMgrs10m(0,0);
    for(const store of ["points","watchSites"]){
      for(const item of await db.all(store)){
        if(item.demo!==false&&item.mgrs===zeroMgrs&&/^(k1-[io]-0[12]|watch-k[123]-[io]1)$/.test(item.id)) await db.put(store,{...item,mgrs:""});
      }
    }
    const defaultMaps={k1:"./harita.PNG",k2:"./harita2.PNG",k3:"./harita3.PNG"};
    for(const barracks of await db.all("barracks")){
      const map=defaultMaps[barracks.id];
      if(map&&(barracks.map!==map||barracks.innerMap!==map||barracks.outerMap!==map)){
        await db.put("barracks",{...barracks,map,innerMap:map,outerMap:map,mapAssetVersion:2});
      }
    }
    await ensureWatchInspectionForm(db);
    await ensureDemoAssignments(db);
    return;
  }
  const now=Date.now();
  const iso=ms=>new Date(ms).toISOString();
  const staffId="demo-staff";
  const route={id:"route-k1-inner",barracksId:"k1",name:"Çevre turu",zone:"inner",pointIds:["k1-i-01","k1-i-02"],active:true,createdAt:iso(now)};
  const tasks=[
    {id:"task-demo-tour",title:"Çevre turu",kind:"patrol",routeId:route.id,barracksId:"k1",assignedTo:staffId,startsAt:iso(now-15*60000),dueAt:iso(now+75*60000),note:"Kontrol noktalarını sırasıyla ziyaret edin.",priority:"normal",status:"waiting",quick:false},
    {id:"task-demo-form",title:"Nöbet Yeri Kontrol Formu",kind:"form",formId:"form-demo-hygiene",barracksId:"k1",assignedTo:staffId,startsAt:iso(now-10*60000),dueAt:iso(now+3*3600000),note:"Nöbet yeri kontrol formunu eksiksiz doldurun.",priority:"high",status:"waiting",quick:true},
    ...Array.from({length:5},(_,i)=>({id:"task-demo-staff-"+(i+2),title:"Çevre turu",kind:"patrol",routeId:route.id,barracksId:"k1",assignedTo:"demo-staff-"+String(i+2).padStart(2,"0"),startsAt:iso(now+20*60000),dueAt:iso(now+110*60000),note:"Örnek personel devriye görevi.",priority:"normal",status:"waiting",quick:false}))
  ];
  const form={id:"form-demo-hygiene",title:"Nöbet Yeri Kontrol Formu",active:true,passingScore:80,currentVersion:2};
  const version={id:"form-demo-hygiene-v2",formId:form.id,version:2,createdAt:iso(now),passingScore:80,questions:WATCH_FORM_QUESTIONS};
  await db.bulkPut("users",[
    {id:"demo-admin",role:"admin",displayName:"Demo Yönetici",phone:"",active:true},
    {id:staffId,role:"staff",displayName:"Demo Personel 01",phone:"",barracksIds:["k1"],active:true},
    ...Array.from({length:5},(_,i)=>({id:"demo-staff-"+String(i+2).padStart(2,"0"),role:"staff",displayName:"Demo Personel "+String(i+2).padStart(2,"0"),phone:"",barracksIds:["k1"],active:true}))
  ]);
  await db.bulkPut("barracks",demoBarracks);
  await db.bulkPut("buildings",[
    {id:"building-01",barracksId:"k1",name:"İdari Bina",code:"B-01",active:true},
    {id:"building-02",barracksId:"k1",name:"Eğitim Binası",code:"B-02",active:true},
    {id:"building-03",barracksId:"k2",name:"Destek Binası",code:"B-03",active:true},
    {id:"building-04",barracksId:"k3",name:"Sosyal Tesis",code:"B-04",active:true}
  ]);
  await db.bulkPut("watchSites",[
    {id:"watch-k1-i1",barracksId:"k1",zone:"inner",name:"Nöbet Yeri 01",code:"NY-01",x:22,y:24,mgrs:"",active:true,order:1},
    {id:"watch-k1-o1",barracksId:"k1",zone:"outer",name:"Nöbet Yeri 02",code:"NY-02",x:72,y:68,mgrs:"",active:true,order:1},
    {id:"watch-k2-i1",barracksId:"k2",zone:"inner",name:"Nöbet Yeri 03",code:"NY-03",x:30,y:35,mgrs:"",active:true,order:1},
    {id:"watch-k2-o1",barracksId:"k2",zone:"outer",name:"Nöbet Yeri 04",code:"NY-04",x:65,y:70,mgrs:"",active:true,order:1},
    {id:"watch-k3-i1",barracksId:"k3",zone:"inner",name:"Nöbet Yeri 05",code:"NY-05",x:25,y:45,mgrs:"",active:true,order:1},
    {id:"watch-k3-o1",barracksId:"k3",zone:"outer",name:"Nöbet Yeri 06",code:"NY-06",x:75,y:55,mgrs:"",active:true,order:1}
  ]);
  await db.bulkPut("points",demoPoints);
  await db.put("routes",route);
  await db.bulkPut("tasks",tasks);
  await ensureDemoAssignments(db);
  await db.put("forms",form);
  await db.put("formVersions",version);
  await db.put("records",{id:"demo-record-01",formId:form.id,formTitle:form.title,formVersion:2,createdBy:staffId,createdByName:"Demo Personel 01",createdAt:iso(now-2*3600000),answers:{...Object.fromEntries(WATCH_FORM_QUESTIONS.slice(0,10).map(q=>[q.id,"yes"])),q11:"Örnek nöbet yeri kontrol kaydı."},questions:WATCH_FORM_QUESTIONS.map(q=>({...q})),score:100,passed:true,photoIds:[],demo:true});
  await db.put("issues",{id:"demo-issue-01",title:"Örnek uygunsuzluk",description:"Demo kayıt: kontrol sorusu için takip gerektiren örnek bulgu.",status:"Açık",priority:"Orta",assigneeId:"",createdAt:iso(now-90*60000),dueAt:iso(now+24*3600000),formId:form.id,formTitle:form.title,sourceQuestionId:"q1",triggerAnswer:"no",barracksId:"k1",demo:true});
  await db.put("incidentReports",{id:"demo-incident-01",createdBy:staffId,createdByName:"Demo Personel 01",createdAt:iso(now-50*60000),description:"Örnek olay tutanağı kaydı.",status:"Kaydedildi",latitude:null,longitude:null,accuracy:null,photoIds:[],demo:true});
  await db.put("watchSchedules",{id:"watch-schedule-demo",userId:staffId,barracksId:"k1",month:new Date(now).toISOString().slice(0,7),startsAt:iso(now-15*60000),endsAt:iso(now+8*3600000),startTime:"08:00",endTime:"16:00",siteIds:["watch-k1-i1","watch-k1-o1"],status:"planned",demo:true});
  await db.put("settings",{id:"institution",name:"Demo Birlik",demo:true});
  await db.put("settings",{id:"seed-v4",createdAt:iso(now),demo:true,schemaVersion:4});
}
