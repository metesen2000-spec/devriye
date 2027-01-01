import {DevriyeDB,seedDemo} from "./db.js";
import {DevriyeRepository} from "./repository.js";
import {assessGpsForGrid,positionToMgrs10m,parseMgrs10m} from "./geo.js";
import {normalizeVerificationToken,validateFormAnswers,calculateWeightedScore,triggerQuestions,isNdefSupported,taskWindowStatus,transitionIssue,displayIssueStatus} from "./field-rules.js";
import {readNfcToken,writeNfcToken} from "./field-services.js";

const $=id=>document.getElementById(id);
const db=new DevriyeDB();
const state={
  role:null,tab:"today",staffId:"demo-staff",adminId:"demo-admin",staffIdentity:null,
  user:null,users:[],media:[],institutionName:"Demo Birlik",theme:"dark",barracks:[],buildings:[],points:[],routes:[],tasks:[],forms:[],records:[],issues:[],patrols:[],events:[],incidentReports:[],maps:[],watchSites:[],watchSchedules:[],watchLogs:[],
  barracksId:"k1",zone:"inner",addPoint:false,patrolView:"active",selectedFormId:null,incidentMode:null,pendingPhotos:{},gps:null,qrFrame:0,qrStream:null,nfcReader:null,qrPointId:null,selectedIssueId:null,selectedRecordId:null,watchZone:"inner",watchBarracksId:"k1",watchAddPoint:false,watchAddZone:"inner",watchView:false,watchFormSiteId:null,watchIssueSiteId:null,editTaskId:null,monthlyMonth:new Date().toISOString().slice(0,7),watchGpsId:null,watchAutoCheckBusy:false,watchCheckPending:{},watchCheckFeedback:{},watchManualPromptedSite:null,watchGpsError:null,watchScheduleId:null,watchIssuePhoto:null,watchMapUrls:{},buildingMarkers:[],patrolStartTaskId:null,patrolStartZone:"inner",patrolStartNote:"",generalIncidentGps:null,generalIncidentPhotoPreview:null
};
let toastTimer=null,operationPending=false,swipeGesture=null,swipeEnterDirection=0;
let navigationStack=[],navigationCurrent=null,navigationBackPending=false,navigationRestoring=false;
const swipeDrafts=new Map();
const navigationKeys=["role","tab","barracksId","zone","addPoint","patrolView","selectedFormId","incidentMode","selectedIssueId","selectedRecordId","watchView","watchIssueSiteId","editTaskId","qrPointId","watchBarracksId","watchZone","watchAddPoint","watchAddZone","monthlyMonth"];
const navigationSubpage=s=>{const adminRootTabs=["home","issues","records","buildings","account"];return Boolean(s.selectedFormId||s.incidentMode||s.selectedIssueId||s.selectedRecordId||s.watchView||s.watchIssueSiteId||s.editTaskId||s.qrPointId||(s.role==="admin"&&!adminRootTabs.includes(s.tab)))};
function navigationSnapshot(){
 const snapshot={};for(const key of navigationKeys)snapshot[key]=state[key];
 const view=$("view");snapshot.scrollTop=view?.scrollTop||0;snapshot.scrollX=window.scrollX||0;snapshot.scrollY=window.scrollY||0;
 return snapshot;
}
function navigationKey(s){return navigationKeys.map(key=>String(s[key]??"")).join("|")}
function trackNavigation(){
 const next=navigationSnapshot(),key=navigationKey(next);
 if(!navigationCurrent){
  navigationCurrent={...next,key};
  try{history.replaceState({devriyeBase:true},"",location.href)}catch{}
  return;
 }
 if(navigationCurrent.key===key)return;
 const previous=navigationCurrent;
 const isRoleReset=previous.role!==next.role;
 const isRootTabSwitch=previous.tab!==next.tab&&!navigationSubpage(next);
 if(isRoleReset){navigationStack=[];try{history.replaceState({devriyeBase:true},"",location.href)}catch{}}
 else if(!navigationRestoring&&isRootTabSwitch){navigationStack=[];try{history.replaceState({devriyeBase:true},"",location.href)}catch{}}
 else if(!navigationRestoring&&!isRootTabSwitch&&navigationSubpage(next)){
  navigationStack.push(previous);
  try{history.pushState({devriyeAppPage:true},"",location.href)}catch{}
 }
 navigationCurrent={...next,key};
 navigationRestoring=false;
}
function restoreNavigationSnapshot(snapshot){
 if(!snapshot)return;
 navigationRestoring=true;
 for(const key of navigationKeys)state[key]=snapshot[key];
 swipeEnterDirection=1;
 render();
 requestAnimationFrame(()=>{const view=$("view");if(view)view.scrollTop=snapshot.scrollTop||0;window.scrollTo(snapshot.scrollX||0,snapshot.scrollY||0)});
}
function confirmNavigationAway(){
 const view=$("view");
 const dirty=[...(view?.querySelectorAll("form")||[])].some(form=>form.dataset.swipeBaseline!==undefined&&form.dataset.swipeBaseline!==formSignature(form));
 return !dirty||window.confirm("Değişiklikler silinsin mi?");
}
function formSignature(form){
 return JSON.stringify([...form.elements].filter(el=>el.name||el.id).map(el=>({key:el.name||el.id,type:el.type,value:el.type==="checkbox"||el.type==="radio"?el.checked:el.type==="file"?[...(el.files||[])].map(file=>file.name):el.value})));
}
function installFormChangeGuard(){
 const view=$("view");if(!view)return;
 view.querySelectorAll("form").forEach(form=>{form.dataset.swipeBaseline=formSignature(form)});
}
function requestAppBack(alreadyConfirmed=false){
 if(navigationBackPending||!navigationStack.length||(!alreadyConfirmed&&!confirmNavigationAway()))return false;
 navigationBackPending=true;
 try{history.back()}catch{navigationBackPending=false;const previous=navigationStack.pop();restoreNavigationSnapshot(previous)}
 return true;
}
window.addEventListener("popstate",()=>{
 if(navigationBackPending){navigationBackPending=false;const previous=navigationStack.pop();restoreNavigationSnapshot(previous);return}
 if(navigationStack.length){
  if(!confirmNavigationAway()){history.forward();return}
  const previous=navigationStack.pop();restoreNavigationSnapshot(previous);
 }
});
document.addEventListener("click",event=>{
 const back=event.target instanceof Element&&event.target.closest("[data-back-forms],[data-incident-back],[data-issues-back],[data-records-back],[data-close-watch-map],[data-cancel-watch-issue],[data-close-qr],[data-cancel-task-edit],[data-watch-back]");
 if(!back||!navigationStack.length)return;
 event.preventDefault();event.stopImmediatePropagation();if(back.matches("[data-close-watch-map]"))stopWatchGps();requestAppBack();
},true);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate=value=>new Date(value).toLocaleDateString("tr-TR",{day:"2-digit",month:"long",year:"numeric"});
const localTime=value=>new Date(value).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3400)}
function currentStaffName(){return state.staffIdentity?.fullName?.trim()||state.user?.displayName||"Saha personeli"}
function zoneLabel(zone){return zone==="inner"?"İç Kuşak":zone==="outer"?"Dış Kuşak":"Tam Saha"}
function hasValidGps(site){
 if(!site)return false;
 const lat=site.gpsLatitude,lon=site.gpsLongitude;
 if(lat===null||lat===undefined||String(lat).trim()===""||lon===null||lon===undefined||String(lon).trim()==="")return false;
 const nLat=Number(lat),nLon=Number(lon);
 return Number.isFinite(nLat)&&Number.isFinite(nLon)&&nLat>=-90&&nLat<=90&&nLon>=-180&&nLon<=180;
}
function isWatchLogVerified(log){
 if(!log||!log.formRecordId)return false;
 if(!state.records.some(record=>record.id===log.formRecordId))return false;
 if(log.method&&/konum yok/i.test(String(log.method)))return false;
 if(log.gpsVerified===false)return false;
 const lat=log.latitude,lon=log.longitude;
 if(lat===null||lat===undefined||String(lat).trim()===""||lon===null||lon===undefined||String(lon).trim()==="")return false;
 if(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lon)))return false;
 if(log.distanceMeters!=null&&(!Number.isFinite(Number(log.distanceMeters))||Number(log.distanceMeters)>25))return false;
 return true;
}
function activeBarracks(){return state.barracks.find(item=>item.id===state.barracksId)||state.barracks[0]||null}
function staffAllowedBarracks(){
 const ids=new Set(state.user?.barracksIds||[]);
 state.tasks.filter(task=>task.assignedTo===state.staffId).forEach(task=>ids.add(task.barracksId));
 state.watchSchedules.filter(schedule=>schedule.userId===state.staffId).forEach(schedule=>ids.add(schedule.barracksId));
 return state.barracks.filter(barracks=>ids.has(barracks.id));
}
function pointsFor(barracksId,zone){return state.points.filter(p=>p.barracksId===barracksId&&p.zone===zone&&p.active!==false).sort((a,b)=>(a.order||0)-(b.order||0))}
function activePatrol(userId){return state.patrols.find(p=>p.userId===userId&&p.status==="active")||null}
function assignedTasks(userId){return state.tasks.filter(t=>t.assignedTo===userId).sort((a,b)=>a.startsAt.localeCompare(b.startsAt))}
async function refresh(){
  const repo=new DevriyeRepository(db);
  const [users,barracks,buildings,points,routes,tasks,forms,formVersions,records,issues,patrols,events,incidentReports,media,maps,watchSites,watchSchedules,watchLogs,settings,buildingMarkers]=await Promise.all([
    db.all("users"),repo.listBarracks(),db.all("buildings"),db.all("points"),db.all("routes"),db.all("tasks"),
    repo.listForms(),db.all("formVersions"),repo.listRecords(),repo.listIssues(),repo.listPatrols(),db.all("events"),db.all("incidentReports"),db.all("media"),db.all("maps"),db.all("watchSites"),db.all("watchSchedules"),db.all("watchLogs"),db.all("settings"),db.all("buildingMarkers")
  ]);
  state.users=users;state.barracks=barracks;state.buildings=buildings;state.points=points;state.routes=routes;state.tasks=tasks;
  const refreshNow=Date.now();
  for(const task of tasks){
    if(task.status!=="completed"&&task.status!=="missed"&&taskWindowStatus(task,refreshNow)==="missed"){
      const missed={...task,status:"missed",missedAt:new Date(refreshNow).toISOString()};
      await db.put("tasks",missed);Object.assign(task,missed);
    }
  }
  state.forms=forms;state.formVersions=formVersions;state.records=records;state.issues=issues;state.patrols=patrols;state.events=events;state.incidentReports=incidentReports;state.media=media;state.maps=maps;state.watchSites=watchSites;state.watchSchedules=watchSchedules;state.watchLogs=watchLogs;state.buildingMarkers=buildingMarkers||[];state.institutionName=settings.find(x=>x.id==="institution")?.name||"Demo Birlik";
  state.user=users.find(u=>u.id===(state.role==="admin"?state.adminId:state.staffId))||null;
}
function applyTheme(theme){
 const selected=theme==="light"?"light":"dark";document.documentElement.dataset.theme=selected;
 try{localStorage.setItem("devriye-theme",selected)}catch{}
}
function render(){
  trackNavigation();
  applyTheme(state.theme);
  const view=$("view"),nav=$("bottom-nav"),switchButton=$("role-switch");
  switchButton.hidden=!state.role;
  document.body.dataset.currentRole=state.role||"guest";
  document.body.dataset.tab=state.tab||"";
  document.body.dataset.form=state.selectedFormId||"";
  if(!state.role){nav.hidden=true;view.innerHTML=welcomeView();bindWelcome();return}
  if(state.role==="staff"&&!state.staffIdentity){nav.hidden=true;view.innerHTML=staffIdentityView();bindStaffIdentity();return}
  nav.hidden=false;
  if(state.role==="admin"){
    view.innerHTML=adminView();
    renderNav(["Ana Sayfa","Sorunlar","Kayıtlar","Binalar","Hesabım"],["home","issues","records","buildings","account"],["⌂","!","▤","▦","○"]);
    bindAdmin();
  }else{
    view.innerHTML=staffView();
    renderNav(["Devriye","Vukuat Bildir"],["patrol","vukuat"],["◎","!"]);
    bindStaff();
  }
  restoreSwipeDraft(view);
  installFormChangeGuard();
  applySwipeEnter(view);
}
function swipePageKey(){return navigationCurrent?.key||navigationKey(navigationSnapshot())}
function captureSwipeDraft(){
 const view=$("view");if(!view)return;
 const controls=[...view.querySelectorAll("input[name],textarea[name],select[name],input[id],textarea[id],select[id]")];
 if(!controls.length)return;
 const values=controls.filter(control=>control.type!=="file").map(control=>({key:control.name||control.id,type:control.type||control.tagName.toLowerCase(),value:control.value,checked:!!control.checked}));
 swipeDrafts.set(swipePageKey(),values);
}
function restoreSwipeDraft(view){
 const values=swipeDrafts.get(swipePageKey());if(!values?.length)return;
 for(const item of values){
  const controls=[...view.querySelectorAll("[name],[id]")].filter(control=>(control.name||control.id)===item.key);
  for(const control of controls){if(item.type==="radio"||item.type==="checkbox")control.checked=control.value===item.value&&item.checked;else if(control.type!=="file")control.value=item.value}
 }
 if(state.selectedFormId){
  for(const [questionId,mediaId] of Object.entries(state.pendingPhotos)){
   const preview=view.querySelector('[data-photo-preview="'+questionId+'"]');if(!preview||preview.dataset.restored==="true")continue;
   preview.dataset.restored="true";
   db.get("media",mediaId).then(media=>{if(media?.blob&&preview.isConnected){const url=URL.createObjectURL(media.blob);preview.innerHTML='<img alt="Damgalanmış fotoğraf önizlemesi" src="'+url+'">'}}).catch(()=>{});
  }
 }
}
function applySwipeEnter(view){
 if(!swipeEnterDirection)return;
 const direction=swipeEnterDirection;swipeEnterDirection=0;
 view.style.transition="none";view.style.transform="translate3d("+(direction*100)+"%,0,0)";
 requestAnimationFrame(()=>{view.style.transition="transform 240ms cubic-bezier(.22,.72,.18,1)";view.style.transform="translate3d(0,0,0)"});
 view.addEventListener("transitionend",()=>{view.style.transition="";view.style.transform=""},{once:true});
}
function swipeExcluded(target){
 if(!(target instanceof Element))return true;
 if(target.closest('input,textarea,select,[contenteditable="true"],canvas,video,iframe,.map-frame,.tabs,.answer-actions,[data-swipe-ignore],.signature-pad,.horizontal-scroll,.map-marker,[data-building-marker]'))return true;
 if(window.getSelection?.()?.toString())return true;
 let node=target;
 while(node&&node!==$("view")){
  const style=getComputedStyle(node);
  if((style.overflowX==="auto"||style.overflowX==="scroll")&&node.scrollWidth>node.clientWidth+4)return true;
  node=node.parentElement;
 }
 return false;
}
function installPageSwipe(){
 const view=$("view");if(!view||view.dataset.swipeReady==="true")return;
 view.dataset.swipeReady="true";
 view.addEventListener("pointerdown",event=>{
  if(event.pointerType!=="touch"||event.isPrimary===false||swipeExcluded(event.target))return;
  swipeGesture={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,dragging:false};
 });
 window.addEventListener("pointermove",event=>{
  const gesture=swipeGesture;if(!gesture||event.pointerId!==gesture.pointerId)return;
  const dx=event.clientX-gesture.startX,dy=event.clientY-gesture.startY;gesture.lastX=event.clientX;gesture.lastY=event.clientY;
  if(!gesture.dragging){if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.35)return;gesture.dragging=true}
  if(gesture.dragging){event.preventDefault();view.style.transition="none";view.style.transform="translate3d("+Math.max(-window.innerWidth,Math.min(window.innerWidth,dx))+"px,0,0)"}
 },{passive:false});
 const finish=event=>{
  const gesture=swipeGesture;if(!gesture||event.pointerId!==gesture.pointerId)return;swipeGesture=null;
  if(!gesture.dragging)return;
  const dx=(event.clientX??gesture.lastX)-gesture.startX;
  const threshold=Math.max(60,Math.min(76,window.innerWidth*.19));
  const nested=navigationStack.length>0;
  const shouldBack=nested&&dx>=60&&Math.abs(dx)>Math.abs((event.clientY??gesture.lastY)-gesture.startY)*1.35;
  if(shouldBack){
   if(confirmNavigationAway()){
    view.style.transition="transform 170ms cubic-bezier(.22,.72,.18,1)";view.style.transform="translate3d("+window.innerWidth+"px,0,0)";
    setTimeout(()=>requestAppBack(true),175);
   }else{view.style.transition="transform 180ms cubic-bezier(.22,.72,.18,1)";view.style.transform="translate3d(0,0,0)"}
   return;
  }
  if(!nested&&Math.abs(dx)>=threshold){
   const nav=[...document.querySelectorAll("#bottom-nav [data-tab]")],current=nav.findIndex(button=>button.dataset.tab===state.tab),nextIndex=current+(dx<0?1:-1);
   if(current>=0&&nextIndex>=0&&nextIndex<nav.length){
    captureSwipeDraft();const direction=dx<0?-1:1;
    view.style.transition="transform 190ms cubic-bezier(.22,.72,.18,1)";view.style.transform="translate3d("+(direction*window.innerWidth)+"px,0,0)";
    let completed=false;const navigate=()=>{if(completed)return;completed=true;state.tab=nav[nextIndex].dataset.tab;state.selectedFormId=null;swipeEnterDirection=-direction;render()};
    view.addEventListener("transitionend",navigate,{once:true});setTimeout(navigate,220);return;
   }
  }
  view.style.transition="transform 180ms cubic-bezier(.22,.72,.18,1)";view.style.transform="translate3d(0,0,0)";
  view.addEventListener("transitionend",()=>{view.style.transition="";view.style.transform=""},{once:true});
 };
 window.addEventListener("pointerup",finish);
 window.addEventListener("pointercancel",event=>{if(swipeGesture?.pointerId===event.pointerId){swipeGesture=null;view.style.transition="transform 160ms ease";view.style.transform="translate3d(0,0,0)"}});
}
function renderNav(labels,keys,icons){
  $("bottom-nav").innerHTML=labels.map((label,i)=>'<button class="nav-item '+(state.tab===keys[i]?"active":"")+'" data-tab="'+keys[i]+'" type="button"><span aria-hidden="true">'+icons[i]+'</span>'+label+(keys[i]==="issues"&&state.role==="admin"&&state.issues.filter(x=>x.status!=="Doğrulandı").length?'<b class="nav-badge">'+state.issues.filter(x=>x.status!=="Doğrulandı").length+'</b>':'')+'</button>').join("");
  document.querySelectorAll("#bottom-nav [data-tab]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tab;state.selectedFormId=null;render()}));
}
function welcomeView(){
 return '<div class="eyebrow">SAHA DENETİMİ · DEVRİYE</div><section class="card role-select"><span class="tag amber">DEMO SÜRÜMÜ</span><h2>Devam etmek için rol seçin</h2><div class="role-grid"><button class="role-card" data-role="staff" type="button"><span class="role-icon">◉</span><strong>Saha Personeli</strong><small>Bugün, formlar, devriye ve sorunlar</small></button><button class="role-card" data-role="admin" type="button"><span class="role-icon">▦</span><strong>Yönetici</strong><small>Gözetim, kayıtlar ve bina tanımları</small></button></div></section><p class="footer-note">Bu sürüm yerel demo verileriyle çalışır. Rol seçimi gerçek kimlik doğrulaması değildir.</p>';
}
function staffIdentityView(){
 return '<div class="eyebrow">SAHA PERSONELİ · BİLGİ GİRİŞİ</div><section class="card staff-identity-card"><h2>Personel Bilgileri</h2><form id="staff-identity-form"><label class="field"><span>Ad soyad</span><input name="fullName" type="text" autocomplete="name" maxlength="100" required></label><label class="field"><span>Sicil</span><input name="registryNumber" type="text" autocomplete="off" maxlength="40" required></label><label class="field"><span>Birlik</span><input name="unit" type="text" autocomplete="organization" maxlength="120" required></label><label class="field"><span>Devriye başlangıç saati</span><input name="patrolTime" type="time" required></label><button class="button primary full" type="submit">Devam et</button></form></section>';
}
function bindStaffIdentity(){
 const form=$("staff-identity-form");
 if(!form)return;
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const values=Object.fromEntries(new FormData(form).entries());
  const identity={fullName:String(values.fullName||"").trim(),registryNumber:String(values.registryNumber||"").trim(),unit:String(values.unit||"").trim(),patrolTime:String(values.patrolTime||"")};
  if(!identity.fullName||!identity.registryNumber||!identity.unit||!identity.patrolTime){toast("Lütfen tüm bilgileri doldurun.");return}
  state.staffIdentity=identity;
  render();
 });
}
function bindWelcome(){
 document.querySelectorAll("#view .role-card[data-role]").forEach(button=>button.addEventListener("click",async()=>{
  state.role=button.dataset.role;state.tab=state.role==="admin"?"home":"patrol";
  try{await refresh();render()}catch(error){state.role=null;toast("Veriler açılamadı: "+error.message);render()}
 }));
}
function pageHeading(kicker,title,subtitle=""){
 return '<div class="eyebrow">'+kicker+'</div><h1 class="page-title">'+title+'</h1>'+(subtitle?'<p class="subtitle">'+subtitle+'</p>':"");
}
function emptyState(title,detail){
 return '<div class="empty"><strong>'+title+'</strong><p>'+detail+'</p></div>';
}
function timeRemaining(dueAt){
 const delta=new Date(dueAt).getTime()-Date.now();
 if(delta<=0)return "Süre doldu";
 const minutes=Math.floor(delta/60000),hours=Math.floor(minutes/60);
 return hours?hours+" sa "+(minutes%60)+" dk kaldı":minutes+" dk kaldı";
}
function taskStatus(task){
 const windowState=taskWindowStatus(task);
 if(task.status==="completed")return {label:"TAMAMLANDI",kind:"green"};
 if(task.status==="missed"||windowState==="missed")return {label:"KAÇIRILDI",kind:"red"};
 if(windowState==="upcoming")return {label:"BEKLİYOR",kind:"muted"};
 if(task.status==="in_progress")return {label:"DEVAM EDİYOR",kind:"green"};
 return {label:"SIRADAKİ",kind:"amber"};
}
function staffView(){
 if(state.tab==="account")return accountView("staff");
 if(state.tab==="forms")return staffFormsView();
 if(state.tab==="patrol")return staffPatrolView();
 if(state.tab==="vukuat")return staffVukuatView();
 return staffTodayView();
}
function staffTodayView(){
 const tasks=assignedTasks(state.staffId),active=activePatrol(state.staffId);
 const date=new Date();
 const cards=tasks.map(task=>{
  const status=taskStatus(task),b=state.barracks.find(x=>x.id===task.barracksId);
  return '<article class="task-card card"><div class="task-top"><span class="tag '+status.kind+'">'+status.label+'</span>'+(task.quick?'<span class="tag amber">HIZLI</span>':"")+'</div><h2>'+esc(task.title)+'</h2><p class="subtitle">'+esc(b?.name||"Bina tanımsız")+' · '+localTime(task.startsAt)+' – '+localTime(task.dueAt)+'</p><p class="task-note">'+esc(task.note||"Görev notu bulunmuyor.")+'</p><div class="task-bottom"><strong>'+timeRemaining(task.dueAt)+'</strong>'+(task.kind==="patrol"&&task.status!=="completed"&&status.kind!=="red"?'<button class="button primary" data-start-task="'+task.id+'" type="button">◎ Devriyeye başla</button>':task.kind==="form"&&task.status!=="completed"?'<button class="button secondary" data-open-form="'+task.formId+'" type="button">Formu aç</button>':'')+'</div></article>';
 }).join("");
 return pageHeading("SAHA PERSONELİ · BUGÜN","Görevlerin",state.institutionName+" · "+localDate(date))+
 '<div class="stat-row"><div class="stat"><strong>'+tasks.length+'</strong><span>Görev</span></div><div class="stat"><strong>'+tasks.filter(t=>t.status==="completed").length+'</strong><span>Tamamlandı</span></div><div class="stat"><strong>'+tasks.filter(t=>taskStatus(t).kind==="red").length+'</strong><span>Kaçırıldı</span></div></div>'+
 (active?'<div class="notice">Aktif devriyen devam ediyor. <button class="text-button" data-open-patrol type="button">Devriyeye dön →</button></div>':"")+
 (cards||emptyState("Bugün atanmış görev yok","Yeni bir görev atandığında burada görünecek."));
}
function pointList(points,patrol){
 if(!points.length)return emptyState("Rota noktası bulunamadı","Yönetici henüz bu rota için kontrol noktası tanımlamamış.");
 return '<div class="point-list">'+points.map((point,index)=>{
  const checked=Boolean(patrol?.checks?.[point.id]);
  return '<div class="point-item"><span class="point-bullet '+(checked?"done":"")+'">'+(checked?"✓":String(index+1).padStart(2,"0"))+'</span><div class="point-copy"><strong>'+esc(point.name)+'</strong><small>'+esc(point.code)+' · '+(checked?"Tamamlandı "+localTime(patrol.checks[point.id].checkedAt):index===0?"Sıradaki":"Bekliyor")+'</small></div><span class="tag '+(checked?"green":"muted")+'">'+(checked?"TAMAM":"BEKLİYOR")+'</span></div>';
 }).join("")+'</div>';
}
function staffPatrolView(){
 if(state.patrolStartTaskId!==null)return patrolStartDialogView();
 if(state.selectedFormId)return staffFormsView();
 if(state.watchView)return staffWatchView();
 if(state.incidentMode==="new")return incidentFormView();
 if(state.incidentMode==="history")return incidentHistoryView();
 const active=activePatrol(state.staffId),history=state.patrols.filter(p=>p.userId===state.staffId&&p.status!=="active");
 const patrol=state.patrolView==="active"?active:history[0]||null;
 const points=patrol?patrol.pointIds.map(id=>state.points.find(p=>p.id===id)||state.watchSites.find(p=>p.id===id)).filter(Boolean):[];
 const done=patrol?Object.keys(patrol.checks||{}).length:0;
 const readings=state.events.filter(e=>e.type==="patrol.point.checked"&&(!patrol||e.patrolId===patrol.id)).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
 const gps=state.gps?("±"+Math.round(state.gps.accuracy)+" m · "+state.gps.latitude.toFixed(5)+", "+state.gps.longitude.toFixed(5)):"Henüz konum alınmadı";
 const activeCount=active?1:0;
 return pageHeading("SAHA PERSONELİ","Devriye turum",activeCount+" anlık tur · "+history.length+" geçmiş tur")+
 '<button class="button primary full" data-open-patrol-start type="button">▶ Devriyeye başla</button>'+
 (active?'<div class="grid-two" style="margin-top:10px"><button class="button secondary full" data-resume-watch-map type="button">◎ Haritayı aç</button><button class="button secondary full" data-finish-patrol="'+active.id+'" type="button">Turu bitir</button></div>':"")+
 (state.forms[0]?'<button class="button secondary full" style="margin-top:10px" data-open-form="'+state.forms[0].id+'" type="button">Kontrol formunu aç</button>':"")+
 '<div class="tabs"><button class="tab '+(state.patrolView==="active"?"active":"")+'" data-patrol-view="active" type="button">Devriye</button><button class="tab '+(state.patrolView==="history"?"active":"")+'" data-patrol-view="history" type="button">Geçmiş</button></div>'+
 (patrol?'<section class="card"><div class="task-top"><span class="tag '+(active?"green":"muted")+'">'+(active?"DEVAM EDİYOR":"GEÇMİŞ KAYIT")+'</span><span class="tag">'+done+"/"+points.length+'</span></div><h2>'+esc(patrol.routeName||"Devriye rotası")+'</h2><p class="subtitle">'+esc(state.barracks.find(b=>b.id===patrol.barracksId)?.name||"")+' · Başlangıç '+localTime(patrol.startedAt)+(patrol.note?' · '+esc(patrol.note):"")+'</p><div class="progress-track"><div class="progress-fill" style="width:'+(points.length?done/points.length*100:0)+'%"></div></div>'+pointList(points,patrol)+'</section>'+
 '<section class="card scan-card"><div class="eyebrow">KONTROL NOKTASI</div><h2>DEVRİYE NOKTASI OKUTUN</h2><p class="subtitle">Sıradaki nokta: '+esc(points.find(p=>!patrol.checks?.[p.id])?.name||"Rota tamamlandı")+'</p><div class="gps-panel"><strong>GPS: '+(state.gps?"Aktif":"Bekliyor")+'</strong><small>'+esc(gps)+'</small><button class="button secondary full" data-refresh-gps type="button">GPS durumunu yenile</button></div><div class="scan-actions"><button class="button primary" data-qr-scan type="button">QR okut</button><button class="button secondary" data-nfc-scan type="button">NFC kart okut</button><button class="button secondary" data-manual-code type="button">Elle kod gir</button></div><div id="qr-reader" class="qr-reader" hidden><video id="qr-video" autoplay playsinline></video><button class="button secondary full" data-stop-qr type="button">Okuyucuyu kapat</button></div></section>':
 state.patrolView==="history"?emptyState("Geçmiş devriye yok","Tamamlanan devriyeler burada listelenir."):emptyState("Henüz aktif tur yok","Kuşağı seçip “Devriyeye başla” ile turu başlatın."))+
 '<div class="nav-grid"><button class="nav-card" data-open-watch-map type="button"><strong>◉ Nöbet Haritası</strong><small>Atanmış nöbet yerlerini kontrol et</small></button><button class="nav-card" data-new-incident type="button"><strong>▣ Olay Tutanağı</strong><small>Yeni olay kaydı oluştur</small></button><button class="nav-card" data-incident-history type="button"><strong>▤ Geçmiş Tutanaklar</strong><small>Kaydedilmiş tutanakları görüntüle</small></button></div>'+
 '<section class="card"><h2>Bugünkü Okumalar</h2>'+(readings.length?readings.map(e=>'<div class="record-row"><strong>'+esc(e.pointName||"Kontrol noktası")+'</strong><small>'+localTime(e.occurredAt)+' · '+esc(e.methodLabel||e.method||"")+' · ±'+Math.round(e.accuracy||0)+' m</small></div>').join(""):emptyState("Bugün henüz okuma yok","Nokta doğrulandığında burada görünecek."))+'</section>'+
 (state.patrolView==="history"&&history.length>1?'<section class="card"><h2>Diğer devriyeler</h2>'+history.slice(1).map(h=>'<div class="record-row"><strong>'+esc(h.routeName)+'</strong><small>'+localDate(h.startedAt)+' · '+localTime(h.startedAt)+'</small></div>').join("")+'</section>':"");
}
function resolveStaffBarracksId(task=null){
 const allowed=staffAllowedBarracks();
 if(task?.barracksId)return task.barracksId;
 if(allowed.some(item=>item.id===state.watchBarracksId))return state.watchBarracksId;
 return allowed[0]?.id||"k1";
}
function patrolStartDialogView(){
 const task=state.tasks.find(t=>t.id===state.patrolStartTaskId),barracksId=resolveStaffBarracksId(task);
 const inner=state.watchSites.filter(p=>p.barracksId===barracksId&&p.zone==="inner"&&p.active!==false).length;
 const outer=state.watchSites.filter(p=>p.barracksId===barracksId&&p.zone==="outer"&&p.active!==false).length;
 const options=[["inner","İç Kuşak",inner,"inner"],["outer","Dış Kuşak",outer,"outer"],["full","Tam Saha",inner+outer,"full"]];
 return '<div class="patrol-modal-backdrop" role="presentation"><section class="card patrol-modal" role="dialog" aria-modal="true" aria-labelledby="patrol-modal-title">'+
 '<div class="patrol-modal-head"><h2 id="patrol-modal-title">Yeni devriye turu</h2><button class="icon-button small" data-cancel-patrol-start type="button" aria-label="Pencereyi kapat">×</button></div>'+
 '<p class="subtitle">Kuşağı seçin; tur, o kuşaktaki aktif noktaları sırasıyla kapsar.</p>'+
 '<div class="patrol-zone-grid">'+options.map(o=>'<button class="patrol-zone-card '+o[3]+' '+(state.patrolStartZone===o[0]?"active":"")+'" data-patrol-start-zone="'+o[0]+'" type="button" aria-pressed="'+(state.patrolStartZone===o[0]?"true":"false")+'"><span class="patrol-zone-bar '+o[3]+'" aria-hidden="true"></span><strong>'+o[1]+'</strong><small>'+o[2]+' nokta</small></button>').join("")+'</div>'+
 '<div class="gps-lock-card"><div class="gps-lock-copy"><strong>Konum doğrulama</strong><small>Her noktada GPS konumu alınır, noktaya uzaklık 25 m içinde olmalıdır. Personel ekranında kapatılamaz.</small></div><label class="locked-toggle" title="Konum doğrulama zorunludur ve kapatılamaz"><input type="checkbox" checked disabled aria-label="Konum doğrulama açık ve kilitli"><span class="locked-toggle-track" aria-hidden="true"><span class="locked-toggle-thumb"></span></span></label></div>'+
 '<label class="field"><span>Tur notu (opsiyonel)</span><textarea id="patrol-start-note" rows="3" placeholder="Örn. gece vardiyası devir teslim turu">'+esc(state.patrolStartNote||"")+'</textarea></label>'+
 '<button class="button primary full" data-confirm-patrol-start type="button">▶ Turu başlat</button>'+
 '<button class="text-button full" data-cancel-patrol-start type="button">Vazgeç</button>'+
 '</section></div>';
}
async function confirmStartPatrol(){
 if(operationPending)return;
 const task=state.tasks.find(t=>t.id===state.patrolStartTaskId)||null,barracksId=resolveStaffBarracksId(task);
 const sites=state.watchSites.filter(p=>p.barracksId===barracksId&&p.active!==false&&(state.patrolStartZone==="full"||p.zone===state.patrolStartZone)).sort((a,b)=>(a.order||0)-(b.order||0));
 if(!sites.length)return toast("Seçilen tur türünde nöbet yeri bulunamadı.");
 operationPending=true;
 const startedAt=new Date().toISOString(),label=zoneLabel(state.patrolStartZone);
 const schedule={id:crypto.randomUUID(),userId:state.staffId,barracksId,siteIds:sites.map(p=>p.id),startsAt:startedAt,endsAt:new Date(Date.now()+8*3600000).toISOString(),month:startedAt.slice(0,7),status:"active",zone:state.patrolStartZone,note:(state.patrolStartNote||"").trim(),createdAt:startedAt};
 try{
  await db.put("watchSchedules",schedule);
  const patrol={id:crypto.randomUUID(),userId:state.staffId,taskId:task?.id||null,routeId:null,routeName:label,zone:state.patrolStartZone,barracksId,pointIds:sites.map(p=>p.id),checks:{},status:"active",startedAt,note:schedule.note,scheduleId:schedule.id};
  await db.put("patrols",patrol);
  if(task)await db.put("tasks",{...task,status:"in_progress"});
  await db.put("events",{id:crypto.randomUUID(),actorId:state.staffId,type:"patrol.started",occurredAt:startedAt,patrolId:patrol.id,zone:state.patrolStartZone});
  state.patrolStartTaskId=null;state.watchBarracksId=barracksId;state.watchCheckFeedback={};state.watchView=true;state.tab="patrol";await refresh();render();toast(label+" turu başlatıldı.");
 }catch(error){toast("Devriye başlatılamadı: "+error.message)}
 finally{operationPending=false}
}
async function finishActivePatrol(patrolId){
 const patrol=state.patrols.find(p=>p.id===patrolId&&p.status==="active");
 if(!patrol)return;
 if(!window.confirm("Aktif devriye turu sonlandırılsın mı?"))return;
 const completedAt=new Date().toISOString();
 try{
  await db.put("patrols",{...patrol,status:"completed",completedAt});
  if(patrol.scheduleId){
   const schedule=state.watchSchedules.find(s=>s.id===patrol.scheduleId);
   if(schedule)await db.put("watchSchedules",{...schedule,status:"completed",completedAt});
  }
  state.watchView=false;stopWatchGps();await refresh();render();toast("Devriye turu sonlandırıldı.");
 }catch(error){toast("Tur sonlandırılamadı: "+error.message)}
}
function activeWatchSchedule(userId,barracksId=null){
 const now=Date.now();
 const matches=state.watchSchedules.filter(x=>x.userId===userId&&x.status!=="cancelled"&&x.status!=="completed"&&(!barracksId||x.barracksId===barracksId)&&new Date(x.startsAt).getTime()<=now&&new Date(x.endsAt).getTime()>=now);
 const activeTours=matches.filter(x=>x.status==="active"&&x.zone).sort((a,b)=>new Date(b.startsAt)-new Date(a.startsAt));
 if(activeTours.length)return activeTours[0];
 return matches.sort((a,b)=>new Date(b.startsAt)-new Date(a.startsAt))[0]||null;
}
function zoneBoundary(sites,zone,coordFn=null){
 const pts=sites.filter(p=>p.zone===zone).map(p=>coordFn?coordFn(p):{x:Number(p.x),y:Number(p.y)}).filter(pt=>pt&&Number.isFinite(pt.x)&&Number.isFinite(pt.y));
 if(pts.length<2)return "";
 if(pts.length===2){
  return '<line class="watch-zone-line '+zone+'" x1="'+pts[0].x.toFixed(2)+'" y1="'+pts[0].y.toFixed(2)+'" x2="'+pts[1].x.toFixed(2)+'" y2="'+pts[1].y.toFixed(2)+'"></line>';
 }
 const cx=50,cy=50;
 pts.sort((a,b)=>Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx));
 const coords=pts.map(pt=>pt.x.toFixed(2)+","+pt.y.toFixed(2));
 return '<polygon class="watch-zone-line '+zone+'" points="'+coords.join(" ")+'"></polygon>';
}
function buildStaffMapLayout(sites,staffGps,isVerified){
 const located=sites.filter(hasValidGps);
 const positions=new Map();
 const fallback=p=>({x:Number.isFinite(Number(p.x))?Math.max(4,Math.min(96,Number(p.x))):50,y:Number.isFinite(Number(p.y))?Math.max(4,Math.min(96,Number(p.y))):50});
 let staffPoint=null;
 let nearestSite=null;
 if(staffGps&&located.length){
  nearestSite=located.filter(p=>!isVerified(p)).sort((a,b)=>distanceMeters(staffGps,{latitude:Number(a.gpsLatitude),longitude:Number(a.gpsLongitude)})-distanceMeters(staffGps,{latitude:Number(b.gpsLatitude),longitude:Number(b.gpsLongitude)}))[0]||null;
 }
 if(located.length>=2){
  const refLat=located.reduce((sum,p)=>sum+Number(p.gpsLatitude),0)/located.length;
  const refLon=located.reduce((sum,p)=>sum+Number(p.gpsLongitude),0)/located.length;
  const mLat=111320,mLon=111320*Math.max(0.1,Math.cos(refLat*Math.PI/180));
  const toMeters=(lat,lon)=>({e:(lon-refLon)*mLon,n:(lat-refLat)*mLat});
  const siteMeters=located.map(p=>({site:p,...toMeters(Number(p.gpsLatitude),Number(p.gpsLongitude))}));
  const siteEs=siteMeters.map(m=>m.e),siteNs=siteMeters.map(m=>m.n);
  const siteSpan=Math.max(Math.max(...siteEs)-Math.min(...siteEs),Math.max(...siteNs)-Math.min(...siteNs));
  if(siteSpan>=1){
   const includeStaff=Boolean(staffGps&&Number.isFinite(staffGps.latitude)&&Number.isFinite(staffGps.longitude)&&distanceMeters(staffGps,{latitude:refLat,longitude:refLon})<=Math.max(5000,siteSpan*8));
   const sm=staffGps?toMeters(staffGps.latitude,staffGps.longitude):null;
   const allE=includeStaff?siteEs.concat(sm.e):siteEs;
   const allN=includeStaff?siteNs.concat(sm.n):siteNs;
   const minE=Math.min(...allE),maxE=Math.max(...allE),minN=Math.min(...allN),maxN=Math.max(...allN);
   const spanE=maxE-minE,spanN=maxN-minN,scaleSpan=Math.max(spanE,spanN,1);
   const pad=16,usable=100-pad*2;
   const midE=(minE+maxE)/2,midN=(minN+maxN)/2;
   const projectM=(e,n)=>({
    x:Math.max(5,Math.min(95,50+((e-midE)/scaleSpan)*usable)),
    y:Math.max(5,Math.min(95,50-((n-midN)/scaleSpan)*usable))
   });
   for(const m of siteMeters)positions.set(m.site.id,projectM(m.e,m.n));
   if(sm)staffPoint=projectM(sm.e,sm.n);
  }
 }
 if(!positions.size){
  for(const site of sites)positions.set(site.id,fallback(site));
  if(staffGps&&located.length){
   const anchor=located[0],anchorPos=positions.get(anchor.id);
   const dist=distanceMeters(staffGps,{latitude:Number(anchor.gpsLatitude),longitude:Number(anchor.gpsLongitude)});
   if(dist<1){
    staffPoint={...anchorPos};
   }else{
    const mLat=111320,mLon=111320*Math.max(0.1,Math.cos(Number(anchor.gpsLatitude)*Math.PI/180));
    const de=(staffGps.longitude-Number(anchor.gpsLongitude))*mLon;
    const dn=(staffGps.latitude-Number(anchor.gpsLatitude))*mLat;
    const len=Math.hypot(de,dn)||1;
    const radius=Math.max(12,Math.min(34,dist/10+10));
    staffPoint={
     x:Math.max(8,Math.min(92,anchorPos.x+(de/len)*radius)),
     y:Math.max(8,Math.min(92,anchorPos.y-(dn/len)*radius))
    };
   }
  }
 }else{
  for(const site of sites)if(!positions.has(site.id))positions.set(site.id,fallback(site));
 }
 return {positions,staffPoint,nearestSite,nearestTarget:nearestSite?positions.get(nearestSite.id):null};
}
function staffGpsRouteOverlay(layout){
 if(!layout?.staffPoint||!layout?.nearestTarget)return "";
 const here=layout.staffPoint,target=layout.nearestTarget;
 return '<line class="staff-route-line" x1="'+here.x.toFixed(2)+'" y1="'+here.y.toFixed(2)+'" x2="'+target.x.toFixed(2)+'" y2="'+target.y.toFixed(2)+'"></line>';
}
function staffLocationMarkerHtml(layout){
 if(!layout?.staffPoint)return "";
 return '<span class="staff-location-marker" style="--x:'+layout.staffPoint.x.toFixed(2)+'%;--y:'+layout.staffPoint.y.toFixed(2)+'%" title="Konumunuz" aria-label="Personelin mevcut konumu"></span>';
}
function resolveViewTour(barracksId,now=new Date()){
 if(state.watchScheduleId){
  const pinned=state.watchSchedules.find(item=>item.id===state.watchScheduleId&&item.userId===state.staffId&&item.barracksId===barracksId&&item.status!=="cancelled");
  if(pinned)return pinned;
 }
 return state.watchSchedules.filter(item=>item.userId===state.staffId&&item.barracksId===barracksId&&item.status==="active"&&item.zone&&new Date(item.startsAt)<=now&&new Date(item.endsAt)>=now).sort((a,b)=>new Date(b.startsAt)-new Date(a.startsAt))[0]||null;
}
function updateStaffMapOverlay(){
 const frame=$("staff-watch-map-frame");if(!frame)return;
 const now=new Date(),today=now.toDateString();
 const bId=state.watchBarracksId;
 const activeTour=resolveViewTour(bId,now);
 const todaySchedules=state.watchSchedules.filter(item=>item.userId===state.staffId&&item.barracksId===bId&&new Date(item.startsAt).toDateString()===today&&item.status!=="cancelled");
 const assignedSiteIds=activeTour?new Set(activeTour.siteIds||[]):new Set(todaySchedules.flatMap(item=>item.siteIds||[]));
 const sites=state.watchSites.filter(x=>x.barracksId===bId&&x.active!==false&&assignedSiteIds.has(x.id)).sort((x,y)=>(x.order||0)-(y.order||0));
 const logs=state.watchLogs.filter(x=>x.userId===state.staffId&&new Date(x.checkedAt).toDateString()===today);
 const isVerified=site=>logs.some(log=>log.siteId===site.id&&isWatchLogVerified(log));
 const layout=buildStaffMapLayout(sites,state.gps,isVerified);
 const coordFn=p=>layout.positions.get(p.id);
 const svg=frame.querySelector(".watch-overlay-svg");
 if(svg)svg.innerHTML=zoneBoundary(sites,"inner",coordFn)+zoneBoundary(sites,"outer",coordFn)+staffGpsRouteOverlay(layout);
 frame.querySelectorAll("[data-staff-site-marker]").forEach(el=>{
  const id=el.dataset.staffSiteMarker,pos=layout.positions.get(id);
  if(pos){el.style.setProperty("--x",pos.x.toFixed(2)+"%");el.style.setProperty("--y",pos.y.toFixed(2)+"%")}
  el.classList.toggle("next-target",Boolean(layout.nearestSite&&layout.nearestSite.id===id));
 });
 let dot=frame.querySelector(".staff-location-marker");
 if(layout.staffPoint){
  if(!dot){dot=document.createElement("span");dot.className="staff-location-marker";dot.title="Konumunuz";dot.setAttribute("aria-label","Personelin mevcut konumu");frame.appendChild(dot)}
  dot.style.setProperty("--x",layout.staffPoint.x.toFixed(2)+"%");
  dot.style.setProperty("--y",layout.staffPoint.y.toFixed(2)+"%");
 }else if(dot)dot.remove();
}
function staffWatchView(){
 const now=new Date(),today=now.toDateString();
 const todaySchedules=state.watchSchedules.filter(item=>item.userId===state.staffId&&new Date(item.startsAt).toDateString()===today&&item.status!=="cancelled");
 const allowedBarracks=staffAllowedBarracks();
 if(!allowedBarracks.length)return pageHeading("SAHA PERSONELİ","Devriye Haritası","Yetkili olduğunuz kışla bulunmuyor.")+emptyState("Kışla yetkisi tanımlı değil","Yönetici tarafından kışla görevlendirmesi yapılmalıdır.");
 const selectedId=allowedBarracks.some(item=>item.id===state.watchBarracksId)?state.watchBarracksId:(todaySchedules[0]?.barracksId||allowedBarracks[0].id);
 const b=allowedBarracks.find(item=>item.id===selectedId)||allowedBarracks[0];state.watchBarracksId=b.id;
 const activeTour=resolveViewTour(b.id,now);
 const activeSchedule=activeTour||todaySchedules.filter(item=>item.barracksId===b.id&&new Date(item.startsAt)<=now&&new Date(item.endsAt)>=now).sort((a,b)=>new Date(b.startsAt)-new Date(a.startsAt))[0]||null;
 const assignedSiteIds=activeTour?new Set(activeTour.siteIds||[]):new Set(todaySchedules.filter(item=>item.barracksId===b.id).flatMap(item=>item.siteIds||[]));
 const sites=state.watchSites.filter(x=>x.barracksId===b.id&&x.active!==false&&assignedSiteIds.has(x.id)).sort((x,y)=>(x.order||0)-(y.order||0));
 const logs=state.watchLogs.filter(x=>x.userId===state.staffId&&new Date(x.checkedAt).toDateString()===today);
 if(state.watchIssueSiteId)return watchIssueFormView();
 const verifiedLog=site=>logs.find(log=>log.siteId===site.id&&isWatchLogVerified(log));
 const unverifiedLog=site=>logs.find(log=>log.siteId===site.id&&!isWatchLogVerified(log));
 const isVerified=site=>Boolean(verifiedLog(site));
 const layout=buildStaffMapLayout(sites,state.gps,isVerified);
 const coordFn=p=>layout.positions.get(p.id);
 const tourTitle=activeTour?zoneLabel(activeTour.zone)+" turu · ":"";
 const activePatrolObj=activeTour?state.patrols.find(p=>p.scheduleId===activeTour.id&&p.status==="active"):activePatrol(state.staffId);
 const marker=site=>{
  const pos=coordFn(site)||{x:50,y:50};
  const checked=isVerified(site);
  const next=layout.nearestSite&&layout.nearestSite.id===site.id;
  const unlocated=!hasValidGps(site);
  return '<span class="map-marker staff-watch-marker '+(checked?"checked":"unchecked")+(next?" next-target":"")+(unlocated?" unlocated":"")+'" data-staff-site-marker="'+site.id+'" style="--x:'+pos.x.toFixed(2)+'%;--y:'+pos.y.toFixed(2)+'%" title="'+esc(site.name)+(unlocated?" · Konum tanımsız":"")+'"><img class="watch-marker-icon" src="'+(site.zone==="inner"?"./içkuşak.PNG":"./dışkuşak.PNG")+'" alt="'+(site.zone==="inner"?"İç nöbet yeri":"Dış nöbet yeri")+'"></span>';
 };
 const overlay='<svg class="watch-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+zoneBoundary(sites,"inner",coordFn)+zoneBoundary(sites,"outer",coordFn)+staffGpsRouteOverlay(layout)+'</svg>';
 const mapMarkup='<section class="card watch-map-card"><div class="task-top"><h2>'+esc(b.name)+' · '+esc(tourTitle)+'Nöbet Yerleri</h2><span class="tag '+(sites.length&&sites.filter(isVerified).length===sites.length?"green":"amber")+'">'+sites.filter(isVerified).length+'/'+sites.length+' KONTROL</span></div><div class="map-frame staff-watch-map" id="staff-watch-map-frame"><img id="staff-watch-map-img" class="watch-base-map" src="'+esc(watchMapSource(b.id))+'" alt="'+esc(b.name)+' varsayılan haritası">'+overlay+sites.map(marker).join("")+staffLocationMarkerHtml(layout)+'</div><p class="footer-note">Mavi kesikli: İç Kuşak · Kırmızı kesikli: Dış Kuşak · Sarı akan çizgi: en yakın noktaya rota · Yeşil çerçeve: form ve GPS teyitli.</p></section>';
 return pageHeading("SAHA PERSONELİ","Devriye Haritası",tourTitle+"Kuşak sınırları ve atanmış nöbet yerleri.")+
 '<div class="row-between"><button class="text-button" data-close-watch-map type="button">← Devriyeye dön</button>'+(activePatrolObj?'<button class="text-button" data-finish-patrol="'+activePatrolObj.id+'" type="button">Turu bitir</button>':"")+'</div>'+
 '<div class="gps-panel"><strong>GPS Doğrulama: Açık · '+(state.watchGpsError?"Konum hatası":state.gps?"Aktif":"Konum bekleniyor")+'</strong><small>'+(state.gps?"±"+Math.round(state.gps.accuracy)+" m · "+state.gps.latitude.toFixed(5)+", "+state.gps.longitude.toFixed(5):esc(state.watchGpsError||"Konum doğrulama personel ekranında zorunludur ve kapatılamaz."))+'</small></div>'+
 (allowedBarracks.length>1?'<label class="field"><span>Kışla</span><select id="staff-watch-barracks">'+allowedBarracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>':"")+
 mapMarkup+
 '<section class="card"><div class="task-top"><h2>Kontrol noktaları</h2><span class="tag">'+sites.length+' NOKTA</span></div>'+
 (sites.length?sites.map(site=>{
  const log=verifiedLog(site);
  const badLog=!log?unverifiedLog(site):null;
  const hasForm=activeSchedule?state.records.some(r=>r.watchSiteId===site.id&&r.watchScheduleId===activeSchedule.id&&r.createdBy===state.staffId):state.records.some(r=>r.watchSiteId===site.id&&r.createdBy===state.staffId);
  const isNext=!log&&layout.nearestSite&&layout.nearestSite.id===site.id;
  const unlocated=!hasValidGps(site);
  const feedback=state.watchCheckFeedback[site.id]||"";
  const dist=state.gps&&!unlocated?Math.round(distanceMeters(state.gps,{latitude:Number(site.gpsLatitude),longitude:Number(site.gpsLongitude)})):null;
  const statusLine=log
   ?("Form dolu · konum teyitli"+(log.distanceMeters!=null?" · "+Math.round(log.distanceMeters)+" m":""))
   :(isNext?"Sıradaki · en yakın"+(dist!=null?" · "+dist+" m":""):(hasForm?"Form dolu · konum teyidi bekleniyor":"Form bekleniyor"))+(badLog?" · Konum yok (onaylanmadı)":"");
  return '<article class="watch-site-row'+(log?" verified":isNext?" next-target":"")+'">'+
   '<div class="watch-site-head">'+
    '<div class="watch-site-info">'+
     '<strong>'+esc(site.name)+'</strong>'+
     '<small>'+esc(site.code)+' · '+(site.zone==="inner"?"İç Kuşak":"Dış Kuşak")+' · '+esc(statusLine)+'</small>'+
     '<small class="'+(unlocated?"warn-text":"")+'">'+(unlocated?"Konum tanımsız":Number(site.gpsLatitude).toFixed(6)+", "+Number(site.gpsLongitude).toFixed(6))+'</small>'+
    '</div>'+
    '<div class="watch-site-right">'+(log?'<span class="tag green">Kontrol edildi</span>':'<button class="button primary" data-watch-check="'+site.id+'" type="button">Kontrol et</button>')+'</div>'+
   '</div>'+
   (feedback&&!log?'<p class="watch-check-error">'+esc(feedback)+'</p>':"")+
   '<button class="button secondary full watch-form-btn" data-open-watch-form="'+site.id+'" type="button">Kontrol formu</button>'+
  '</article>';
 }).join(""):emptyState("Nöbet yeri tanımlı değil","Yönetici tarafından devriye turuna nokta atanmalıdır."))+
 '<p class="footer-note accent-note">Formda bildirilen her aksaklık otomatik olarak “Vukuat Bildir” listesine ve yöneticiye düşer.</p></section>'+
 (activeSchedule?'<section class="card"><h2>Görev saatleri</h2><p class="subtitle">'+localDate(activeSchedule.startsAt)+' · '+localTime(activeSchedule.startsAt)+' – '+localTime(activeSchedule.endsAt)+(activeSchedule.note?' · '+esc(activeSchedule.note):"")+'</p></section>':emptyState("Aktif tur yok","Devriyeye başla ile yeni tur oluşturun."));
}

function watchIssueFormView(){
 const site=state.watchSites.find(x=>x.id===state.watchIssueSiteId);
 return pageHeading("SAHA PERSONELİ","Nöbet Eksikliği","Tespit edilen uygunsuzluğu kaydedin.")+
 '<button class="text-button" data-cancel-watch-issue type="button">← Nöbet haritasına dön</button><section class="card"><h2>'+esc(site?.name||"Nöbet yeri")+'</h2><label class="field"><span>Eksiklik açıklaması</span><textarea id="watch-issue-description" rows="4" placeholder="Tespit edilen eksikliği açıklayın."></textarea></label><label class="field"><span>Fotoğraf</span><input id="watch-issue-photo" type="file" accept="image/*" capture="environment"></label><button class="button primary full" data-save-watch-issue type="button">Sorun kaydı oluştur</button></section>';
}
function incidentFormView(){
 return pageHeading("SAHA PERSONELİ","Olay Tutanağı","Saat ve konum otomatik kaydedilir.")+
 '<button class="text-button" data-incident-back type="button">← Devriyeye dön</button><section class="card"><label class="field"><span>Açıklama</span><textarea id="incident-description" rows="4" maxlength="2000" placeholder="Olayı ve alınan ilk tedbirleri açıklayın."></textarea></label><label class="field"><span>Fotoğraf</span><input id="incident-photo" type="file" accept="image/*" capture="environment"></label><p class="footer-note">Fotoğraf cihazda saklanır. Konum izni verilmezse tutanak konum bilgisi olmadan kaydedilir.</p><button class="button primary full" data-save-incident type="button">Tutanağı kaydet</button></section>';
}
function incidentHistoryView(){
 const reports=state.incidentReports.filter(r=>r.createdBy===state.staffId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return pageHeading("SAHA PERSONELİ","Geçmiş Tutanaklar",reports.length+" kayıt")+
 '<button class="text-button" data-incident-back type="button">← Devriyeye dön</button>'+
 (reports.length?reports.map(r=>'<section class="card"><span class="tag amber">'+esc(r.status||"Kaydedildi")+'</span><h2>'+localDate(r.createdAt)+' · '+localTime(r.createdAt)+'</h2><p class="subtitle">'+esc(r.description)+'</p><small class="muted">'+(r.latitude!=null?r.latitude.toFixed(5)+", "+r.longitude.toFixed(5)+" · ±"+Math.round(r.accuracy||0)+" m":"Konum kaydedilmedi")+'</small></section>').join(""):emptyState("Tutanak bulunmuyor","Yeni olay tutanağı oluşturduğunuzda burada listelenir."));
}
function staffFormsView(){
 const assigned=assignedTasks(state.staffId).filter(t=>t.kind==="form"&&t.status!=="completed");
 const forms=state.forms.filter(f=>assigned.some(t=>t.formId===f.id));
 if(state.selectedFormId)return formPreviewView(state.selectedFormId);
 return pageHeading("SAHA PERSONELİ","Form Doldur","Atanmış denetim formları.")+
 (forms.length?forms.map(form=>'<section class="card"><span class="tag amber">ATANMIŞ FORM</span><h2 style="margin-top:10px">'+esc(form.title)+'</h2><p class="subtitle">Sürüm '+form.currentVersion+' · Geçme eşiği %'+form.passingScore+'</p><button class="button primary full" data-open-form="'+form.id+'" type="button">Formu aç</button></section>').join(""):emptyState("Atanmış form yok","Form görevi atandığında burada görüntülenir."));
}
function formPreviewView(formId){
 const form=state.forms.find(x=>x.id===formId);
 if(!form)return emptyState("Form bulunamadı","Form görevi artık mevcut değil.");
 const questions=state.formVersions.filter(x=>x.formId===formId).sort((a,b)=>b.version-a.version)[0]?.questions||[];
 return '<div class="row-between"><button class="text-button" data-back-forms type="button">← Form listesi</button><button class="text-button" data-theme-toggle type="button">'+(state.theme==="dark"?"☀ Açık temaya geç":"◐ Koyu temaya geç")+'</button></div>'+pageHeading("SAHA PERSONELİ · FORM",esc(form.title),"Sürüm "+form.currentVersion+" · Zorunlu soruları yanıtlayın")+
 '<form id="field-form" class="card" novalidate>'+questions.map(q=>{
  const required=q.required?' <span class="required">*</span>':"";
  if(q.type==="yesno")return '<fieldset class="question-field"><legend>'+q.number+'. '+esc(q.label)+required+'</legend><div class="answer-actions"><label><input type="radio" name="answer-'+q.id+'" value="yes" '+(q.required?"required":"")+'> Evet</label><label><input type="radio" name="answer-'+q.id+'" value="no"> Hayır</label></div></fieldset>';
  if(q.type==="text")return '<label class="field question-field"><span>'+q.number+'. '+esc(q.label)+required+'</span><textarea name="answer-'+q.id+'" rows="3" '+(q.required?"required":"")+'></textarea></label>';
  if(q.type==="photo")return '<label class="field question-field"><span>'+q.number+'. '+esc(q.label)+required+'</span><input type="file" accept="image/*" capture="environment" data-form-photo="'+q.id+'" '+(q.required?"required":"")+'><small class="muted">Fotoğrafa tarih, saat, koordinat ve GPS hata payı damgalanır.</small><div class="photo-preview" data-photo-preview="'+q.id+'"></div></label>';
  return "";
 }).join("")+
 '<div class="form-score-note">Uygunsuz cevaplar otomatik sorun kaydı oluşturur. Puan soru ağırlıklarına göre hesaplanır.</div><button class="button primary full" type="submit">Formu kaydet ve gönder</button></form>';
}
function issueSourceInfo(issue){
 const isGeneral=issue.source==="general";
 return {isGeneral,label:issue.sourceLabel||(isGeneral?"Genel":"Kontrol formu"),css:isGeneral?"general":"control-form"};
}
function staffVukuatView(){
 if(state.incidentMode==="general-new")return generalIncidentFormView();
 const items=state.issues.filter(i=>i.createdBy===state.staffId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return pageHeading("SAHA PERSONELİ","Vukuat Bildir",items.length+" kayıt")+
 '<button class="button primary full" data-new-general-incident type="button">＋ Vukuat ekle</button>'+
 (items.length?items.map(i=>{
  const src=issueSourceInfo(i);
  const media=(i.evidenceIds||[]).map(id=>state.media?.find(m=>m.id===id)).filter(Boolean);
  const photos=media.map(m=>'<img class="vukuat-thumb" src="'+URL.createObjectURL(m.blob)+'" alt="Vukuat fotoğrafı">').join("");
  const loc=i.latitude!=null&&i.longitude!=null?(Number(i.latitude).toFixed(5)+", "+Number(i.longitude).toFixed(5)):"";
  const meta=[i.sourceSiteName?("Nöbet yeri: "+i.sourceSiteName):"",i.createdByName?("Personel: "+i.createdByName):"",loc?("Konum: "+loc):""].filter(Boolean).join(" · ");
  return '<section class="card vukuat-card '+src.css+'">'+
   '<div class="task-top"><span class="tag vukuat-source '+src.css+'">'+esc(src.label)+'</span><small class="muted">'+localDate(i.createdAt)+' · '+localTime(i.createdAt)+'</small></div>'+
   '<h2>'+esc(i.title)+'</h2>'+
   (meta?'<p class="vukuat-meta">'+esc(meta)+'</p>':"")+
   '<p class="subtitle">'+esc(i.description||"")+'</p>'+
   (photos?'<div class="vukuat-photos">'+photos+'</div>':"")+
  '</section>';
 }).join(""):emptyState("Vukuat bulunmuyor","Kontrol formu aksaklıkları ve genel bildirimler burada listelenir."));
}
function generalIncidentFormView(){
 const pos=state.generalIncidentGps||state.gps;
 const locText=pos?("Konum: "+pos.latitude.toFixed(6)+", "+pos.longitude.toFixed(6)+" (±"+Math.round(pos.accuracy||0)+" m)"):"Konum henüz alınmadı; kaydederken GPS denenecek.";
 return pageHeading("SAHA PERSONELİ","Yeni Vukuat","Genel bildirim")+
 '<button class="text-button" data-cancel-general-incident type="button">← Vukuat listesine dön</button>'+
 '<section class="card">'+
  '<label class="field"><span>Başlık</span><input id="general-incident-title" maxlength="140" placeholder="Örn. Aydınlatma arızası"></label>'+
  '<label class="field"><span>Açıklama</span><textarea id="general-incident-description" rows="4" placeholder="Olayı veya aksaklığı açıklayın."></textarea></label>'+
  '<label class="field"><span>Fotoğraf</span><input id="general-incident-photo" type="file" accept="image/*" capture="environment"><div class="photo-preview" id="general-incident-photo-preview">'+(state.generalIncidentPhotoPreview?'<img alt="Vukuat fotoğraf önizlemesi" src="'+state.generalIncidentPhotoPreview+'">':"")+'</div></label>'+
  '<div class="gps-panel"><strong>Konum bilgisi</strong><small id="general-incident-gps-text">'+esc(locText)+'</small><button class="button secondary full" data-refresh-incident-gps type="button">Konumu güncelle</button></div>'+
  '<button class="button primary full" data-save-general-incident type="button">Vukuatı kaydet</button>'+
 '</section>';
}
async function saveGeneralIncident(){
 if(operationPending)return;
 const title=$("general-incident-title")?.value.trim()||"",description=$("general-incident-description")?.value.trim()||"";
 if(!title||!description)return toast("Başlık ve açıklama zorunludur.");
 operationPending=true;
 let position=state.generalIncidentGps||state.gps||null;
 if(!position){try{position=await getCurrentPosition()}catch{}}
 const file=$("general-incident-photo")?.files?.[0]||null,evidenceIds=[],createdAt=new Date().toISOString();
 try{
  if(file){const blob=await stampPhoto(file,position),id=crypto.randomUUID();await db.put("media",{id,ownerId:state.staffId,createdAt,blob,type:"image/jpeg",name:file.name,metadata:position});evidenceIds.push(id)}
  const issue={id:crypto.randomUUID(),title,description,source:"general",sourceLabel:"Genel",status:"Açık",priority:"Orta",assigneeId:"",createdAt,dueAt:new Date(Date.now()+86400000).toISOString(),createdBy:state.staffId,createdByName:currentStaffName(),barracksId:state.watchBarracksId||"k1",latitude:position?.latitude??null,longitude:position?.longitude??null,accuracy:position?.accuracy??null,evidenceIds};
  await db.put("issues",issue);await db.put("events",{id:crypto.randomUUID(),actorId:state.staffId,type:"incident.created",issueId:issue.id,occurredAt:createdAt});
  state.incidentMode=null;state.generalIncidentGps=null;state.generalIncidentPhotoPreview=null;await refresh();render();toast("Genel vukuat yönetici listesine aktarıldı.");
 }catch(error){toast("Vukuat kaydedilemedi: "+error.message)}
 finally{operationPending=false}
}
function staffIssuesView(){
 const issues=state.issues.filter(i=>i.assigneeId===state.staffId);
 return pageHeading("SAHA PERSONELİ","Sorunlar","Sorumluluğuna atanmış uygunsuzluklar.")+
 (issues.length?issues.map(i=>'<section class="card"><span class="tag red">'+esc(i.status)+'</span><h2>'+esc(i.title)+'</h2><span class="tag muted">'+esc(i.sourceLabel||(i.source==="general"?"Genel":"Kontrol formu"))+'</span><p class="subtitle">'+esc(i.description||"")+'</p></section>').join(""):emptyState("Açık sorun bulunmuyor","Sana atanmış uygunsuzluklar burada listelenir."));
}
function accountView(role){
 const user=state.user||{displayName:role==="admin"?"Demo Yönetici":"Demo Saha Personeli",phone:""};
 return pageHeading(role==="admin"?"YÖNETİCİ":"SAHA PERSONELİ","Hesabım","Demo oturumu")+
 '<section class="card"><div class="eyebrow">OTURUM BİLGİLERİ</div><h2>'+esc(role==="staff"&&state.staffIdentity?state.staffIdentity.fullName:user.displayName)+'</h2><p class="subtitle">'+esc(role==="admin"?"Yönetici":"Saha Personeli")+'</p><span class="tag amber">DEMO HESAP</span></section>'+
 (role==="admin"?'<div class="nav-grid"><button class="nav-card" data-admin-sub="team" type="button"><strong>♙ Ekip</strong><small>Personel görev durumu</small></button><button class="nav-card" data-admin-sub="analytics" type="button"><strong>▥ Analitik</strong><small>Faaliyet özeti</small></button></div>':"")+
 '<p class="footer-note">Bu demo oturumu gerçek kullanıcı doğrulaması veya yetki sınırı sağlamaz.</p>';
}
function adminView(){
 if(state.tab==="account")return accountView("admin");
 if(state.tab==="buildings")return adminBuildingsView();
 if(state.tab==="watch")return adminWatchView();
 if(state.tab==="issues")return adminIssuesView();
 if(state.tab==="records")return adminRecordsView();
 if(state.tab==="team")return adminTeamView();
 if(state.tab==="analytics")return adminAnalyticsView();
 return adminHomeView();
}
function adminHomeView(){
 const users=state.users||[],staff=users.filter(u=>u.role==="staff"&&u.active!==false);
 const open=state.issues.filter(i=>i.status!=="Doğrulandı"),late=open.filter(i=>i.dueAt&&new Date(i.dueAt).getTime()<Date.now());
 const missed=state.tasks.filter(t=>taskStatus(t).kind==="red");
 const recentMissed=missed.filter(t=>Date.now()-new Date(t.dueAt).getTime()<=7*86400000);
 return pageHeading("YÖNETİCİ","Ana Sayfa","Saha faaliyetlerinin genel görünümü.")+
 '<div class="stat-row"><div class="stat"><strong>'+staff.length+'</strong><span>Personel</span></div><div class="stat"><strong>'+open.length+'</strong><span>Açık sorun</span></div><div class="stat"><strong>'+missed.length+'</strong><span>Kaçırılan</span></div></div>'+
 '<section class="card"><h2>Bugün dikkat isteyenler</h2>'+
 (late.length?'<div class="attention-item"><span class="tag red">GECİKMİŞ</span><strong>'+late.length+' sorun termini geçti</strong></div>':'<p class="subtitle">Gecikmiş sorun bulunmuyor.</p>')+
 (open.length?'<div class="attention-item"><span class="tag amber">AÇIK</span><strong>'+open.length+' açık sorun (atanmamış dahil)</strong></div>':'<p class="subtitle">Açık sorun bulunmuyor.</p>')+
 (recentMissed.length?'<div class="attention-item"><span class="tag red">SON 7 GÜN</span><strong>'+recentMissed.length+' kaçırılan kontrol</strong></div>':'<p class="subtitle">Son 7 günde kaçırılan kontrol yok.</p>')+
 '</section><div class="nav-grid"><button class="nav-card" data-tab-go="issues" type="button"><strong>! Sorunları yönet</strong><small>Atama, kanıt ve doğrulama</small></button><button class="nav-card" data-tab-go="watch" type="button"><strong>◉ Nöbet Sistemi</strong><small>İç/dış kuşak haritaları ve aylık plan</small></button><button class="nav-card" data-tab-go="records" type="button"><strong>▤ Kayıtlar</strong><small>Denetim kayıtları</small></button></div>';
}
function adminIssuesView(){
 if(state.selectedIssueId)return adminIssueDetailView(state.selectedIssueId);
 const open=state.issues.slice().sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
 return pageHeading("YÖNETİCİ","Sorunlar",open.length+" kayıt")+
 (open.length?open.map(i=>{
  const src=issueSourceInfo(i);
  const meta=[i.sourceSiteName,i.createdByName,i.createdAt?localDate(i.createdAt)+" · "+localTime(i.createdAt):""].filter(Boolean).join(" · ");
  return '<button class="card issue-card vukuat-card '+src.css+'" data-open-issue="'+i.id+'" type="button"><div class="task-top"><span class="tag '+(i.status==="Doğrulandı"?"green":i.dueAt&&new Date(i.dueAt)<new Date()?"red":"amber")+'">'+esc(displayIssueStatus(i))+'</span><span class="tag vukuat-source '+src.css+'">'+esc(src.label)+'</span><span class="tag">'+esc(i.priority||"Orta")+'</span></div><h2>'+esc(i.title)+'</h2>'+(meta?'<p class="vukuat-meta">'+esc(meta)+'</p>':"")+'<p class="subtitle">'+esc(i.description||"")+'</p><small>'+esc(i.assigneeId?state.users?.find(u=>u.id===i.assigneeId)?.displayName||"Atanan kişi":"Atanmamış")+' · Termin '+(i.dueAt?localDate(i.dueAt):"Tanımsız")+'</small></button>';
 }).join(""):emptyState("Açık sorun yok","Form tetikleyicileriyle açılan uygunsuzluklar ve genel vukuatlar burada görünür."));
}
function adminIssueDetailView(id){
 const issue=state.issues.find(x=>x.id===id);if(!issue){state.selectedIssueId=null;return emptyState("Sorun bulunamadı","Kayıt artık mevcut değil.");}
 const staff=(state.users||[]).filter(u=>u.role==="staff"&&u.active!==false);
 const media=(issue.evidenceIds||[]).map(id=>state.media?.find(m=>m.id===id)).filter(Boolean);
 const photos=media.map(m=>'<img class="evidence-photo" src="'+URL.createObjectURL(m.blob)+'" alt="Sorun çözüm kanıtı">').join("");
 const due=issue.dueAt?localDate(issue.dueAt)+" · "+localTime(issue.dueAt):"Termin tanımlanmadı";
 return '<button class="text-button" data-issues-back type="button">← Sorun listesi</button>'+pageHeading("YÖNETİCİ · SORUN DETAYI",esc(issue.title),esc(issue.sourceSiteName||issue.formTitle||"Form kaydı")+' · '+esc(state.barracks.find(b=>b.id===issue.barracksId)?.name||"Bina tanımsız"))+
 '<section class="card"><div class="task-top"><span class="tag '+(issue.status==="Doğrulandı"?"green":issue.dueAt&&new Date(issue.dueAt)<new Date()?"red":"amber")+'">'+esc(displayIssueStatus(issue))+'</span><span class="tag">'+esc(issue.priority||"Orta")+'</span></div>'+
 '<p>'+esc(issue.description||"Tetikleyen cevap: "+issue.triggerAnswer)+'</p><div class="detail-grid"><div><small>KAYNAK</small><strong>'+esc(issue.sourceLabel||(issue.source==="general"?"Genel":"Kontrol formu"))+'</strong></div><div><small>BİLDİREN</small><strong>'+esc(issue.createdByName||"—")+'</strong></div><div><small>TARİH / SAAT</small><strong>'+(issue.createdAt?localDate(issue.createdAt)+" · "+localTime(issue.createdAt):"—")+'</strong></div><div><small>NÖBET YERİ</small><strong>'+esc(issue.sourceSiteName||"—")+'</strong></div><div><small>KONUM</small><strong>'+(issue.latitude!=null?Number(issue.latitude).toFixed(6)+", "+Number(issue.longitude).toFixed(6):"Konum yok")+'</strong></div><div><small>KAYNAK SORU</small><strong>'+esc(issue.title)+'</strong></div><div><small>TETİKLEYEN CEVAP</small><strong>'+esc(issue.triggerAnswer==="yes"?"Evet":issue.triggerAnswer==="no"?"Hayır":issue.triggerAnswer||"—")+'</strong></div><div><small>TERMİN</small><strong>'+due+'</strong></div><div><small>KAYNAK KAYIT</small><strong>'+esc(issue.recordId||"—")+'</strong></div></div>'+
 '<label class="field"><span>Sorumlu personel</span><select id="issue-assignee"><option value="">Atanmamış</option>'+staff.map(u=>'<option value="'+u.id+'" '+(u.id===issue.assigneeId?"selected":"")+'>'+esc(u.displayName)+'</option>').join("")+'</select></label><button class="button secondary full" data-save-assignee="'+issue.id+'" type="button">Sorumluyu kaydet</button>'+
 '<label class="field"><span>Çözüm kanıtı fotoğrafı</span><input id="issue-evidence" type="file" accept="image/*" capture="environment"></label>'+photos+
 (issue.rejectionReason?'<div class="notice">Son ret gerekçesi: '+esc(issue.rejectionReason)+'</div>':"")+
 '<div class="action-stack">'+
 (issue.status==="Açık"?'<button class="button secondary full" data-issue-transition="İşleniyor" type="button">İşleme al</button>':"")+
 (issue.status==="İşleniyor"?'<button class="button primary full" data-issue-resolve="'+issue.id+'" type="button">Kanıtla çözüldü olarak işaretle</button>':"")+
 (issue.status==="Çözüldü"?'<button class="button primary full" data-issue-transition="Doğrulandı" type="button">Doğrula</button><button class="button danger full" data-issue-reject="'+issue.id+'" type="button">Reddet</button>':"")+
 '</div></section>';
}
function adminRecordsView(){
 if(state.selectedRecordId)return adminRecordDetailView(state.selectedRecordId);
 return pageHeading("YÖNETİCİ","Kayıtlar",state.records.length+" form kaydı")+
 (state.records.length?state.records.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(r=>'<button class="card record-card" data-open-record="'+r.id+'" type="button"><h2>'+esc(r.formTitle||"Form kaydı")+'</h2><p class="subtitle">'+esc(r.createdByName||"")+' · '+localDate(r.createdAt)+' · Sürüm '+r.formVersion+'</p><div class="task-top"><span class="tag '+(r.passed?"green":"red")+'">'+(r.passed?"GEÇTİ":"KALDI")+'</span><span class="tag">Puan '+r.score+'</span></div></button>').join(""):emptyState("Henüz kayıt yok","Tamamlanan formlar burada listelenecek."));
}
function adminRecordDetailView(id){
 const record=state.records.find(r=>r.id===id);if(!record){state.selectedRecordId=null;return emptyState("Kayıt bulunamadı","Kayıt artık mevcut değil.");}
 const version=state.formVersions.find(v=>v.formId===record.formId&&v.version===record.formVersion);
 const questions=version?.questions||[];
 const answers=questions.map(q=>'<div class="answer-row"><small>'+q.number+'. '+esc(q.label)+'</small><strong>'+esc(record.answers?.[q.id]=== "yes"?"Evet":record.answers?.[q.id]==="no"?"Hayır":record.answers?.[q.id]||"Yanıt yok")+'</strong></div>').join("");
 const photos=(record.photoIds||[]).map(id=>state.media?.find(m=>m.id===id)).filter(Boolean).map(m=>'<img class="evidence-photo" src="'+URL.createObjectURL(m.blob)+'" alt="Form fotoğrafı">').join("");
 return '<button class="text-button" data-records-back type="button">← Kayıt listesi</button>'+pageHeading("YÖNETİCİ · KAYIT DETAYI",esc(record.formTitle),"Form sürümü "+record.formVersion)+
 '<section class="card"><div class="task-top"><span class="tag '+(record.passed?"green":"red")+'">'+(record.passed?"GEÇTİ":"KALDI")+'</span><span class="tag">PUAN '+record.score+'</span></div><p class="subtitle">'+esc(record.createdByName)+' · '+localDate(record.createdAt)+' · '+localTime(record.createdAt)+'</p>'+answers+photos+
 '<div class="action-stack"><button class="button secondary full" data-record-pdf="'+record.id+'" type="button">Raporu paylaş (PDF)</button><button class="button secondary full" data-record-issue="'+record.id+'" type="button">Bulgu aç</button><button class="button primary full" data-record-send="'+record.id+'" type="button">Merkeze gönder</button></div></section>';
}
function adminTeamView(){
 const staff=(state.users||[]).filter(u=>u.role==="staff"&&u.active!==false);
 const rows=staff.map(user=>{
  const tasks=state.tasks.filter(t=>t.assignedTo===user.id),done=tasks.filter(t=>t.status==="completed").length,missed=tasks.filter(t=>taskStatus(t).kind==="red").length,pending=tasks.length-done-missed;
  const patrol=state.patrols.filter(p=>p.userId===user.id).sort((a,b)=>b.startedAt.localeCompare(a.startedAt))[0];
  const last=state.events.filter(e=>e.actorId===user.id).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt))[0];
  return '<div class="team-row"><div class="task-top"><strong>'+esc(user.displayName)+'</strong>'+(patrol?.status==="active"?'<span class="tag green">DEVRİYEDE</span>':missed?'<span class="tag red">KAÇIRILDI</span>':'')+'</div><div class="progress-track"><div class="progress-fill" style="width:'+(tasks.length?done/tasks.length*100:0)+'%"></div></div><div class="team-meta"><span>'+done+' tamam · '+pending+' bekliyor · '+missed+' kaçırıldı</span><span>'+ (last?localTime(last.occurredAt):"Kayıt yok")+'</span></div></div>';
 }).join("");
 const total=state.tasks.length,done=state.tasks.filter(t=>t.status==="completed").length,missed=state.tasks.filter(t=>taskStatus(t).kind==="red").length;
 return pageHeading("YÖNETİCİ · HESABIM","Ekip","Personel görev ve devriye durumu")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>'+staff.length+'</strong><span>Kişi</span></div><div class="stat"><strong>'+done+'</strong><span>Tamam</span></div><div class="stat"><strong>'+Math.max(0,total-done-missed)+'</strong><span>Bekliyor</span></div><div class="stat"><strong>'+missed+'</strong><span>Kaçırıldı</span></div></div></section><section class="card">'+(rows||emptyState("Personel bulunmuyor","Demo personel kayıtları yok."))+'</section>';
}
function adminAnalyticsView(){
 return pageHeading("YÖNETİCİ · HESABIM","Analitik","Demo veri kapsamı")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>'+state.records.length+'</strong><span>Kayıt</span></div><div class="stat"><strong>'+state.issues.length+'</strong><span>Sorun</span></div><div class="stat"><strong>'+state.tasks.length+'</strong><span>Görev</span></div></div><p class="subtitle">Skorlar ve dönem grafikleri Aşama 4 iş kurallarıyla üretilecek. Şu an hesaplanmış analitik sonucu gösterilmemektedir.</p></section>';
}
function pointQrDataUrl(point){
 if(!window.qrcode)throw new Error("QR üretici yüklenemedi.");
 const qr=window.qrcode(0,"M");qr.addData(point.qrToken||point.code);qr.make();return qr.createDataURL(5,10);
}
function watchMapSource(barracksId){
 const defaults={"k1":"./harita.PNG","k2":"./harita2.PNG","k3":"./harita3.PNG"};
 return defaults[barracksId]||defaults.k1;
}
function adminWatchView(){
 const b=state.barracks.find(x=>x.id===state.watchBarracksId)||state.barracks[0];
 if(!b)return pageHeading("YÖNETİCİ","Nöbet Sistemi")+emptyState("Kışla bulunamadı","Önce kışla tanımlayın.");
 const sites=state.watchSites.filter(x=>x.barracksId===b.id&&x.active!==false).sort((a,b)=>a.zone.localeCompare(b.zone)||a.order-b.order);
 const innerSites=sites.filter(site=>site.zone==="inner"),outerSites=sites.filter(site=>site.zone==="outer");
 const month=state.monthlyMonth||new Date().toISOString().slice(0,7);
 const monthlyTasks=state.tasks.filter(t=>t.kind==="patrol"&&t.barracksId===b.id&&t.startsAt?.slice(0,7)===month).sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
 const editing=state.tasks.find(t=>t.id===state.editTaskId)||null;
 const routes=state.routes.filter(r=>r.barracksId===b.id&&r.active!==false);
 const staff=state.users.filter(u=>u.role==="staff"&&u.active!==false);
 const marker=p=>'<button class="map-marker admin-marker '+(p.zone==="inner"?"inner":"outer")+'" data-watch-site="'+p.id+'" style="--x:'+p.x+'%;--y:'+p.y+'%" type="button" title="'+esc(p.name)+'"><img class="watch-marker-icon" src="'+(p.zone==="inner"?"./içkuşak.PNG":"./dışkuşak.PNG")+'" alt="'+(p.zone==="inner"?"İç nöbet yeri":"Dış nöbet yeri")+'"></button>';
 const mapMarkup='<section class="card watch-map-card"><div class="task-top"><h2>'+esc(b.name)+' · Nöbet Yerleri</h2><span class="tag amber">'+sites.length+' NOKTA</span></div><div class="map-frame admin-map" id="watch-map-frame" data-watch-map-frame="map"><img id="watch-map-img" class="watch-base-map" src="'+esc(watchMapSource(b.id))+'" alt="'+esc(b.name)+' varsayılan haritası"><svg class="watch-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none">'+zoneBoundary(sites,"inner")+zoneBoundary(sites,"outer")+"</svg>"+sites.map(marker).join("")+'</div><div class="grid-two watch-add-actions"><button class="button primary" id="watch-add-inner" type="button">＋ İç nöbet yeri ekle</button><button class="button secondary" id="watch-add-outer" type="button">＋ Dış nöbet yeri ekle</button></div><p class="footer-note">'+(state.watchAddPoint?(state.watchAddZone==="inner"?"İç":"Dış")+" nöbet yeri eklemek için haritada konum seçin.":"Harita üzerinde birden fazla iç ve dış nöbet noktası oluşturabilirsiniz. İşaretleri sürükleyerek taşıyın.")+' Harita PNG dosyası kışlaya atanmıştır; kuşak PNG dosyaları yalnız işaret simgesidir.</p></section>';
 return pageHeading("YÖNETİCİ","Nöbet Sistemi","Üç kışlanın varsayılan haritasında iç ve dış nöbet yerlerini tanımlayın.")+'<button class="text-button" data-watch-back type="button">← Ana Sayfa</button>'+
 '<label class="field"><span>Kışla seç</span><select id="watch-barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 mapMarkup+
 '<section class="card"><h2>Nöbet yerleri</h2>'+(sites.length?'<div class="point-list">'+sites.map(p=>'<div class="point-item"><span class="point-bullet">'+(p.zone==="inner"?"İ":"D")+'</span><div class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · '+(p.zone==="inner"?"İç Kuşak":"Dış Kuşak")+' · '+esc(p.mgrs||"MGRS tanımsız")+'</small>'+(hasValidGps(p)?'<small>GPS: '+Number(p.gpsLatitude).toFixed(6)+', '+Number(p.gpsLongitude).toFixed(6)+'</small>':'<small class="warn-text">Konum tanımsız</small>')+'<div class="point-actions"><button class="text-button" data-edit-watch-name="'+p.id+'" type="button">Adı düzenle</button><button class="text-button" data-assign-watch-gps="'+p.id+'" type="button">Bulunduğum konumu ata</button><button class="text-button" data-edit-watch-mgrs="'+p.id+'" type="button">MGRS düzenle</button><button class="text-button" data-edit-watch-gps="'+p.id+'" type="button">GPS düzenle</button><button class="text-button" data-delete-watch-site="'+p.id+'" type="button">Sil</button></div></div></div>').join("")+'</div>':emptyState("Nöbet yeri tanımlı değil","İç veya dış nöbet yeri ekleyerek haritada konum seçin."))+'</section>'+
 '<section class="card"><div class="task-top"><h2>Aylık devriye planı</h2><span class="tag">'+monthlyTasks.length+' GÖREV</span></div><label class="field"><span>Ay</span><input id="monthly-month" type="month" value="'+esc(month)+'"></label><form id="monthly-patrol-form"><input type="hidden" name="taskId" value="'+esc(editing?.id||"")+'"><label class="field"><span>Personel</span><select name="assignedTo" required>'+staff.map(u=>'<option value="'+u.id+'" '+(u.id===(editing?.assignedTo||staff[0]?.id)?"selected":"")+'>'+esc(u.displayName)+'</option>').join("")+'</select></label><input type="hidden" name="barracksId" value="'+b.id+'"><label class="field"><span>Devriye rotası</span><select name="routeId" required>'+routes.map(r=>'<option value="'+r.id+'" '+(r.id===(editing?.routeId||routes[0]?.id)?"selected":"")+'>'+esc(r.name)+'</option>').join("")+'</select></label><div class="grid-two"><label class="field"><span>Tarih</span><input name="date" type="date" required value="'+esc(editing?.startsAt?.slice(0,10)||new Date().toISOString().slice(0,10))+'"></label><label class="field"><span>Başlangıç saati</span><input name="startTime" type="time" required value="'+esc(editing?new Date(editing.startsAt).toTimeString().slice(0,5):"08:00")+'"></label></div><label class="field"><span>Bitiş saati</span><input name="endTime" type="time" required value="'+esc(editing?new Date(editing.dueAt).toTimeString().slice(0,5):"09:00")+'"></label><label class="field"><span>Görev notu</span><textarea name="note" rows="2">'+esc(editing?.note||"Aylık devriye görevi.")+'</textarea></label><button class="button primary full" type="submit">'+(editing?"Görevi güncelle":"Aylık devriye görevi oluştur")+'</button>'+(editing?'<button class="text-button full" data-cancel-task-edit type="button">Düzenlemeyi iptal et</button>':"")+'</form></section>'+
 '<section class="card"><h2>'+esc(month)+' · Planlanan devriyeler</h2>'+(monthlyTasks.length?monthlyTasks.map(t=>'<div class="record-row"><strong>'+esc(t.title)+'</strong><small>'+esc(state.users.find(u=>u.id===t.assignedTo)?.displayName||"Personel")+' · '+localDate(t.startsAt)+' · '+localTime(t.startsAt)+'–'+localTime(t.dueAt)+'</small><button class="text-button" data-edit-monthly-task="'+t.id+'" type="button">Düzenle</button></div>').join(""):emptyState("Bu ay için devriye planı yok","Yukarıdaki formdan görev oluşturun."))+'</section>';
}
function readBuildingMarkers(){return state.buildingMarkers||[]}
function adminBuildingsView(){
 const b=activeBarracks();
 if(!b)return pageHeading("YÖNETİCİ · BİNALAR","Binalar")+emptyState("Kışla tanımlı değil","Demo veri tabanında kışla bulunamadı.");
 const legacyPoints=state.points.filter(p=>p.barracksId===b.id&&p.active!==false);
 const placed=readBuildingMarkers().filter(p=>p.barracksId===b.id);
 const marker=(p,isLegacy=false)=>'<button class="map-marker admin-marker building-placement '+(p.zone==="inner"?"inner":"outer")+'" data-building-marker="'+(isLegacy?"legacy:":"new:")+p.id+'" data-x="'+Number(p.x)+'" data-y="'+Number(p.y)+'" style="--x:'+Number(p.x)+'%;--y:'+Number(p.y)+'%" type="button" aria-label="'+(p.zone==="inner"?"İç kuşak":"Dış kuşak")+' işareti"><img class="building-marker-icon" src="'+(p.zone==="inner"?"./içkuşak.PNG":"./dışkuşak.PNG")+'" alt=""></button>';
 return pageHeading("YÖNETİCİ · BİNALAR","Binalar","Kışla haritası üzerinde nöbet yeri işaretlerini düzenleyin.")+
 '<label class="field"><span>Kışla seç</span><select id="barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 '<section class="card building-map-card"><div class="task-top"><h2>'+esc(b.name)+' · Genel harita</h2><span class="tag">'+(legacyPoints.length+placed.length)+' İŞARET</span></div><div class="map-frame main-map building-map-frame" id="building-map-frame"><img class="building-base-map" src="'+esc(b.map||watchMapSource(b.id))+'" alt="'+esc(b.name)+' genel haritası">'+legacyPoints.map(p=>marker(p,true)).join("")+placed.map(p=>marker(p,false)).join("")+'</div><div class="building-marker-actions"><button class="building-marker-add" data-add-building-marker="outer" type="button" aria-label="Dış kuşak işareti ekle" title="Dış kuşak"><img src="./dışkuşak.PNG" alt=""><span>Dış kuşak</span></button><button class="building-marker-add" data-add-building-marker="inner" type="button" aria-label="İç kuşak işareti ekle" title="İç kuşak"><img src="./içkuşak.PNG" alt=""><span>İç kuşak</span></button></div></section>';
}
function bindStaff(){
 document.querySelectorAll("[data-start-task]").forEach(button=>button.addEventListener("click",()=>startPatrol(button.dataset.startTask)));
 document.querySelectorAll("[data-open-patrol-start]").forEach(button=>button.addEventListener("click",()=>startPatrol("")));
 document.querySelectorAll("[data-patrol-start-zone]").forEach(button=>button.addEventListener("click",()=>{state.patrolStartZone=button.dataset.patrolStartZone;render()}));
 document.querySelectorAll("[data-confirm-patrol-start]").forEach(button=>button.addEventListener("click",confirmStartPatrol));
 document.querySelectorAll("[data-cancel-patrol-start]").forEach(button=>button.addEventListener("click",()=>{state.patrolStartTaskId=null;render()}));
 document.querySelectorAll("[data-resume-watch-map]").forEach(button=>button.addEventListener("click",()=>{const active=activePatrol(state.staffId);if(active?.barracksId)state.watchBarracksId=active.barracksId;state.watchView=true;state.incidentMode=null;render()}));
 document.querySelectorAll("[data-finish-patrol]").forEach(button=>button.addEventListener("click",()=>finishActivePatrol(button.dataset.finishPatrol)));
 const patrolNote=$("patrol-start-note");if(patrolNote)patrolNote.addEventListener("input",()=>{state.patrolStartNote=patrolNote.value});
 document.querySelectorAll("[data-open-patrol]").forEach(button=>button.addEventListener("click",()=>{state.tab="patrol";state.patrolView="active";state.incidentMode=null;render()}));
 document.querySelectorAll("#view [data-open-form]").forEach(button=>button.addEventListener("click",()=>{state.tab="patrol";state.watchFormSiteId=null;state.selectedFormId=button.dataset.openForm;render()}));
 document.querySelectorAll("[data-back-forms]").forEach(button=>button.addEventListener("click",()=>{state.selectedFormId=null;state.watchFormSiteId=null;state.pendingPhotos={};render()}));
  document.querySelectorAll("[data-theme-toggle]").forEach(button=>button.addEventListener("click",()=>{state.theme=state.theme==="dark"?"light":"dark";render()}));
 document.querySelectorAll("[data-patrol-view]").forEach(button=>button.addEventListener("click",()=>{state.patrolView=button.dataset.patrolView;state.incidentMode=null;render()}));
 document.querySelectorAll("[data-open-watch-map]").forEach(button=>button.addEventListener("click",()=>{state.watchView=true;state.incidentMode=null;state.watchBarracksId=activeWatchSchedule(state.staffId)?.barracksId||state.watchSchedules.find(x=>x.userId===state.staffId)?.barracksId||"k1";render()}));
 document.querySelectorAll("[data-close-watch-map]").forEach(button=>button.addEventListener("click",()=>{state.watchView=false;state.watchIssueSiteId=null;stopWatchGps();render()}));
 document.querySelectorAll("[data-watch-zone]").forEach(button=>button.addEventListener("click",()=>{state.watchZone=button.dataset.watchZone;render()}));
 const staffWatchBarracks=$("staff-watch-barracks");if(staffWatchBarracks)staffWatchBarracks.addEventListener("change",()=>{if(!staffAllowedBarracks().some(item=>item.id===staffWatchBarracks.value))return toast("Bu kışla için yetkiniz yok.");state.watchBarracksId=staffWatchBarracks.value;render()});
 document.querySelectorAll("[data-watch-check]").forEach(button=>button.addEventListener("click",()=>checkWatchSite(button.dataset.watchCheck,"Elle kontrol")));
 document.querySelectorAll("[data-open-watch-form]").forEach(button=>button.addEventListener("click",()=>{state.watchFormSiteId=button.dataset.openWatchForm;state.selectedFormId=state.forms[0]?.id||null;if(!state.selectedFormId)return toast("Aktif kontrol formu bulunamadı.");render()}));
 document.querySelectorAll("[data-watch-issue]").forEach(button=>button.addEventListener("click",()=>{state.watchIssueSiteId=button.dataset.watchIssue;render()}));
 document.querySelectorAll("[data-cancel-watch-issue]").forEach(button=>button.addEventListener("click",()=>{state.watchIssueSiteId=null;render()}));
 document.querySelectorAll("[data-save-watch-issue]").forEach(button=>button.addEventListener("click",saveWatchIssue));
 document.querySelectorAll("[data-new-general-incident]").forEach(button=>button.addEventListener("click",()=>{state.incidentMode="general-new";state.generalIncidentGps=state.gps||null;state.generalIncidentPhotoPreview=null;render()}));
 document.querySelectorAll("[data-cancel-general-incident]").forEach(button=>button.addEventListener("click",()=>{state.incidentMode=null;state.generalIncidentGps=null;state.generalIncidentPhotoPreview=null;render()}));
 document.querySelectorAll("[data-refresh-incident-gps]").forEach(button=>button.addEventListener("click",async()=>{
  const el=$("general-incident-gps-text");
  try{const pos=await getCurrentPosition();state.gps=pos;state.generalIncidentGps=pos;if(el)el.textContent="Konum: "+pos.latitude.toFixed(6)+", "+pos.longitude.toFixed(6)+" (±"+Math.round(pos.accuracy||0)+" m)";toast("Konum güncellendi.")}
  catch(error){if(el)el.textContent="Konum alınamadı: "+error.message;toast(error.message)}
 }));
 const generalPhoto=$("general-incident-photo");if(generalPhoto)generalPhoto.addEventListener("change",()=>{
  const file=generalPhoto.files?.[0];const preview=$("general-incident-photo-preview");
  if(file){const url=URL.createObjectURL(file);state.generalIncidentPhotoPreview=url;if(preview)preview.innerHTML='<img alt="Vukuat fotoğraf önizlemesi" src="'+url+'">'}
  else{state.generalIncidentPhotoPreview=null;if(preview)preview.innerHTML=""}
 });
 document.querySelectorAll("[data-save-general-incident]").forEach(button=>button.addEventListener("click",saveGeneralIncident));
 const watchPhoto=$("watch-issue-photo");if(watchPhoto)watchPhoto.addEventListener("change",()=>{state.watchIssuePhoto=watchPhoto.files?.[0]||null});
 if(state.watchView)startWatchGps();
 document.querySelectorAll("[data-refresh-gps]").forEach(button=>button.addEventListener("click",refreshGps));
 document.querySelectorAll("[data-manual-code]").forEach(button=>button.addEventListener("click",()=>{const code=window.prompt("Kontrol noktası kodunu girin:");if(code!==null)handlePointCode(code,"Elle kod")}));
 document.querySelectorAll("[data-qr-scan]").forEach(button=>button.addEventListener("click",startQrScanner));
 document.querySelectorAll("[data-stop-qr]").forEach(button=>button.addEventListener("click",stopQrScanner));
 document.querySelectorAll("[data-nfc-scan]").forEach(button=>button.addEventListener("click",startNfcScanner));
 document.querySelectorAll("[data-new-incident]").forEach(button=>button.addEventListener("click",()=>{state.incidentMode="new";render()}));
 document.querySelectorAll("[data-incident-history]").forEach(button=>button.addEventListener("click",()=>{state.incidentMode="history";render()}));
 document.querySelectorAll("[data-incident-back]").forEach(button=>button.addEventListener("click",()=>{state.incidentMode=null;render()}));
 document.querySelectorAll("[data-save-incident]").forEach(button=>button.addEventListener("click",saveIncidentReport));
 const incidentPhoto=$("incident-photo");if(incidentPhoto)incidentPhoto.addEventListener("change",()=>{state.incidentPhoto=incidentPhoto.files?.[0]||null});
 document.querySelectorAll("[data-form-photo]").forEach(input=>input.addEventListener("change",()=>captureFormPhoto(input.dataset.formPhoto,input.files?.[0])));
 const form=$("field-form");if(form)form.addEventListener("submit",event=>{event.preventDefault();submitFieldForm()});
}
async function registerNfcTag(pointId){
 if(!isNdefSupported())return toast("Bu cihaz/tarayıcı Web NFC desteklemiyor. Android Chrome veya QR/elle kod kullanın.");
 const point=state.points.find(p=>p.id===pointId);if(!point)return;
 try{
  const value=await readNfcToken(30000);
  if(!value)throw new Error("Kartta kaydedilebilir metin kaydı bulunamadı.");
  point.nfcTagId=normalizeVerificationToken(value);await db.put("points",point);await refresh();render();toast("NFC kartı bu kontrol noktasına kaydedildi.");
 }catch(error){toast("NFC kartı kaydedilemedi: "+error.message)}
}
async function writeNfcTag(pointId){
 if(!isNdefSupported())return toast("Bu cihaz/tarayıcı Web NFC desteklemiyor. Android Chrome gerekir.");
 const point=state.points.find(p=>p.id===pointId);if(!point)return;
 try{
  await writeNfcToken(point.qrToken||point.code);
  point.nfcTagId=normalizeVerificationToken(point.qrToken||point.code);await db.put("points",point);await refresh();render();toast("NFC karta kontrol noktası kodu yazıldı ve kaydedildi.");
 }catch(error){toast("NFC karta yazılamadı: "+error.message)}
}
function getCurrentPosition(timeoutMs=15000){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Object.assign(new Error("Bu cihaz konum hizmeti sunmuyor."),{code:2}));
  navigator.geolocation.getCurrentPosition(
   position=>{const now=Date.now();resolve({latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy,timestamp:position.timestamp||now,receivedAt:now})},
   error=>reject(Object.assign(new Error(error.code===1?"Konum izni reddedildi. Tarayıcı ayarlarından konum izni verin.":error.code===2?"Konum alınamadı. GPS sinyalini kontrol edin.":"Konum isteği zaman aşımına uğradı."),{code:error.code})),
   {enableHighAccuracy:true,timeout:timeoutMs,maximumAge:0}
  );
 });
}
async function acquireCurrentPosition(fallbackMaxAgeMs=60000){
 const freshWatch=state.gps&&!state.watchGpsError&&Number.isFinite(state.gps.latitude)&&Number.isFinite(state.gps.longitude)&&(Date.now()-(state.gps.receivedAt||state.gps.timestamp||0)<fallbackMaxAgeMs);
 try{return await getCurrentPosition(freshWatch?2000:15000)}
 catch(error){
  if(error?.code===3&&freshWatch)return state.gps;
  throw error;
 }
}
async function refreshGps(){
 try{state.gps=await getCurrentPosition();render();toast("GPS konumu güncellendi. Hata payı ±"+Math.round(state.gps.accuracy)+" m.")}
 catch(error){state.gps=null;render();toast(error.message)}
}
function stopQrScanner(){
 if(state.qrFrame)cancelAnimationFrame(state.qrFrame);
 state.qrFrame=0;
 if(state.qrStream){state.qrStream.getTracks().forEach(track=>track.stop());state.qrStream=null}
 const reader=$("qr-reader");if(reader)reader.hidden=true;
}
async function startQrScanner(){
 if(!window.jsQR)return toast("QR okuyucu dosyası yüklenemedi.");
 if(!navigator.mediaDevices?.getUserMedia)return toast("Bu tarayıcı kamera erişimini desteklemiyor. Elle kod girişini kullanın.");
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"}}});
  state.qrStream=stream;
  const reader=$("qr-reader"),video=$("qr-video"),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
  reader.hidden=false;video.srcObject=stream;await video.play();
  const scan=()=>{
   if(!state.qrStream)return;
   if(video.readyState>=2&&video.videoWidth){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.drawImage(video,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const result=window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:"attemptBoth"});
    if(result?.data){stopQrScanner();handlePointCode(result.data,"QR");return}
   }
   state.qrFrame=requestAnimationFrame(scan);
  };
  state.qrFrame=requestAnimationFrame(scan);
 }catch(error){stopQrScanner();toast(error.name==="NotAllowedError"?"Kamera izni reddedildi. Tarayıcı ayarlarından kamera izni verin.":"Kamera açılamadı: "+error.message)}
}
async function startNfcScanner(){
 if(!isNdefSupported())return toast("Bu cihaz/tarayıcı Web NFC desteklemiyor. QR veya elle kod girişini kullanın.");
 try{toast("NFC kartını telefona yaklaştırın.");const token=await readNfcToken(30000);await handlePointCode(token,"NFC")}
 catch(error){toast("NFC okunamadı: "+error.message)}
}
async function handlePointCode(rawCode,method){
 const token=normalizeVerificationToken(rawCode);
 const point=state.points.find(item=>[item.code,item.qrToken,item.nfcTagId].filter(Boolean).some(value=>normalizeVerificationToken(value)===token));
 if(!point)return toast("Okutulan kod tanımlı bir kontrol noktasıyla eşleşmiyor.");
 const patrol=activePatrol(state.staffId);
 if(!patrol)return toast("Önce atanmış devriyeyi başlatın.");
 const next=patrol.pointIds.map(id=>state.points.find(item=>item.id===id)).find(item=>item&&!patrol.checks?.[item.id]);
 if(!next)return toast("Bu devriyenin bütün noktaları tamamlandı.");
 if(point.id!==next.id)return toast("Sıradaki kontrol noktası: "+next.name);
 if(!point.mgrs)return toast("Bu nokta için yönetici MGRS hedef karesi tanımlamalı.");
 if(operationPending)return;
 operationPending=true;
 try{
  const position=await getCurrentPosition();
  const assessment=assessGpsForGrid(point.mgrs,position,10);
  if(!assessment.inside)throw new Error(assessment.reason||"Telefon konumu MGRS karesinin dışında.");
  let gpsMethod="GPS";
  if(assessment.requiresManual){
   if(!window.confirm("GPS hata payı ±"+Math.round(position.accuracy)+" m. Konum bildirilen MGRS karesi içinde. Elle teyit ederek kaydedilsin mi?"))return;
   gpsMethod="Elle GPS teyidi";
  }
  const checkedAt=new Date().toISOString(),methodLabel=method+" · "+gpsMethod;
  const updatedPatrol={...patrol,checks:{...(patrol.checks||{}),[point.id]:{checkedAt,method:methodLabel,latitude:position.latitude,longitude:position.longitude,accuracy:position.accuracy,mgrs:assessment.actual}}};
  const completed=updatedPatrol.pointIds.every(id=>updatedPatrol.checks[id]);
  if(completed){updatedPatrol.status="completed";updatedPatrol.completedAt=checkedAt;}
  const event={id:crypto.randomUUID(),actorId:state.staffId,type:"patrol.point.checked",patrolId:patrol.id,pointId:point.id,pointName:point.name,method:methodLabel,methodLabel,occurredAt:checkedAt,latitude:position.latitude,longitude:position.longitude,accuracy:position.accuracy,mgrs:assessment.actual};
  const task=completed?state.tasks.find(t=>t.id===patrol.taskId):null;
  const updatedTask=task?{...task,status:"completed",completedAt:checkedAt}:null;
  await db.savePatrolCheck(updatedPatrol,event,updatedTask);
  await refresh();
  if(point.formId){state.tab="forms";state.selectedFormId=point.formId;state.pendingPhotos={};}
  else{state.tab="patrol";state.patrolView="active";}
  render();toast(completed?"Devriye tamamlandı.":"Kontrol noktası doğrulandı.");
 }catch(error){toast(error.message||"Kontrol noktası doğrulanamadı.");}
 finally{operationPending=false;}
}
async function stampPhoto(file,position){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error("Fotoğraf açılamadı."));img.src=url});
  const canvas=document.createElement("canvas"),scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const stamp=[new Date().toLocaleString("tr-TR"),position?position.latitude.toFixed(6)+", "+position.longitude.toFixed(6):"Konum alınamadı",position?"GPS hata payı ±"+Math.round(position.accuracy)+" m":"GPS hata payı: yok"];
  const font=Math.max(14,Math.round(canvas.width*.018)),line=font*1.55,pad=font*.7,height=line*stamp.length+pad*2;
  ctx.fillStyle="rgba(0,0,0,.72)";ctx.fillRect(0,canvas.height-height,canvas.width,height);
  ctx.fillStyle="#fff";ctx.font="600 "+font+"px system-ui";stamp.forEach((text,index)=>ctx.fillText(text,pad,canvas.height-height+pad+font+index*line,canvas.width-pad*2));
  return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Fotoğraf damgası oluşturulamadı.")),"image/jpeg",.88));
 }finally{URL.revokeObjectURL(url)}
}
async function captureFormPhoto(questionId,file){
 if(!file)return;
 try{
  let position=null;try{position=await acquireCurrentPosition()}catch(error){toast("Fotoğraf konumu eklenemedi: "+error.message)}
  const blob=await stampPhoto(file,position),id=crypto.randomUUID(),createdAt=new Date().toISOString();
  await db.put("media",{id,ownerId:state.staffId,createdAt,blob,type:"image/jpeg",name:file.name,metadata:position||null});
  state.pendingPhotos[questionId]=id;
  const preview=document.querySelector('[data-photo-preview="'+questionId+'"]');
  if(preview){const url=URL.createObjectURL(blob);preview.innerHTML='<img alt="Damgalanmış fotoğraf önizlemesi" src="'+url+'">'}
  toast("Fotoğraf damgalandı ve cihazda saklandı.");
 }catch(error){toast("Fotoğraf işlenemedi: "+error.message)}
}
async function submitFieldForm(){
 if(operationPending)return;
 const formElement=$("field-form"),form=state.forms.find(x=>x.id===state.selectedFormId);
 if(!formElement||!form)return;
 const version=state.formVersions.filter(x=>x.formId===form.id).sort((a,b)=>b.version-a.version)[0];
 if(!version)return toast("Form sürümü bulunamadı.");
 const answers={};
 for(const q of version.questions){
  const control=formElement.elements.namedItem("answer-"+q.id);
  let answer=null;
  if(q.type==="yesno")answer=formElement.querySelector('input[name="answer-'+q.id+'"]:checked')?.value||null;
  else if(q.type==="text")answer=control?.value?.trim()||null;
  else if(q.type==="photo")answer=state.pendingPhotos[q.id]||null;
  if(answer!==null)answers[q.id]=answer;
 }
 const validation=validateFormAnswers(version.questions,answers);
 if(!validation.ok)return toast("Zorunlu sorular eksik: "+validation.missing.join(", "));
 const score=calculateWeightedScore(version.questions,answers);
 const triggered=triggerQuestions(version.questions,answers);
 const createdAt=new Date().toISOString(),recordId=crypto.randomUUID();
 const formTask=assignedTasks(state.staffId).find(t=>t.kind==="form"&&t.formId===form.id);
 if(formTask){
  const windowStatus=taskWindowStatus(formTask);
  if(windowStatus==="upcoming")return toast("Form görevinin başlangıç saati henüz gelmedi.");
  if(windowStatus==="missed"){
   await db.put("tasks",{...formTask,status:"missed",missedAt:createdAt});await refresh();render();
   return toast("Form görevinin zaman penceresi sona erdi; görev kaçırıldı.");
  }
 }
 operationPending=true;
 const currentSiteId=state.watchFormSiteId||null;
 const watchSite=currentSiteId?state.watchSites.find(site=>site.id===currentSiteId):null;
 const watchSchedule=watchSite?activeWatchSchedule(state.staffId,watchSite.barracksId):activeWatchSchedule(state.staffId,state.watchBarracksId);
 const extraNote=String(answers.q11||"").trim();
 const photoEvidenceIds=Object.values(state.pendingPhotos);
 const pos=state.gps||null;
 const uniqueTriggered=[...new Map(triggered.map(question=>[question.id,question])).values()].filter(question=>!state.issues.some(issue=>issue.formId===form.id&&issue.sourceQuestionId===question.id&&(issue.sourceSiteId||null)===currentSiteId&&issue.createdBy===state.staffId&&issue.status!=="Doğrulandı"));
 const issues=uniqueTriggered.map(question=>({
  id:crypto.randomUUID(),title:question.label,
  description:"Tetikleyen cevap: "+(answers[question.id]==="yes"?"Evet":"Hayır")+(extraNote?" · Açıklama: "+extraNote:""),
  status:"Açık",priority:"Orta",assigneeId:"",createdAt,dueAt:new Date(Date.now()+24*3600000).toISOString(),
  formId:form.id,formTitle:form.title,formVersion:version.version,
  source:"control_form",sourceLabel:"Kontrol formu",sourceQuestionId:question.id,sourceQuestionLabel:question.label,triggerAnswer:answers[question.id],
  createdBy:state.staffId,createdByName:currentStaffName(),
  sourceSiteId:currentSiteId,sourceSiteName:watchSite?.name||"",
  latitude:pos?.latitude??null,longitude:pos?.longitude??null,accuracy:pos?.accuracy??null,
  evidenceIds:photoEvidenceIds,
  barracksId:watchSite?.barracksId||state.watchBarracksId||formTask?.barracksId||"",recordId,sourceRecordId:recordId
 }));
 const record={
  id:recordId,formId:form.id,formTitle:form.title,formVersion:version.version,
  createdBy:state.staffId,createdByName:currentStaffName(),
  createdAt,answers,questions:version.questions.map(q=>({...q})),watchSiteId:currentSiteId,watchScheduleId:watchSchedule?.id||null,
  score,passed:score===null?null:score>=Number(form.passingScore||0),
  passingScore:version.passingScore??form.passingScore,photoIds:photoEvidenceIds,demo:true
 };
 try{
  const event={id:crypto.randomUUID(),actorId:state.staffId,type:"form.record.created",recordId,occurredAt:createdAt,issueCount:issues.length};
  const completedTask=formTask?{...formTask,status:"completed",completedAt:createdAt}:null;
  await db.saveFormSubmission(record,issues,event,completedTask);
  if(currentSiteId)delete state.watchCheckFeedback[currentSiteId];
  state.pendingPhotos={};state.selectedFormId=null;state.watchFormSiteId=null;await refresh();render();
  toast(issues.length?issues.length+" uygunsuzluk kaydı açıldı. Form puanı: "+(score===null?"—":score):"Form kaydedildi. Puan: "+(score===null?"—":score));
 }catch(error){toast("Form kaydedilemedi: "+error.message)}
 finally{operationPending=false}
}
function distanceMeters(a,b){
 const rad=n=>n*Math.PI/180,R=6371000,dLat=rad(b.latitude-a.latitude),dLon=rad(b.longitude-a.longitude);
 const h=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLon/2)**2;
 return 2*R*Math.asin(Math.sqrt(h));
}
async function checkWatchSite(siteId,method="GPS doğrulama",position=null){
 const site=state.watchSites.find(x=>x.id===siteId&&x.active!==false);if(!site)return toast("Nöbet yeri bulunamadı.");
 const fail=msg=>{state.watchCheckFeedback[site.id]=msg;render();return toast(msg)};
 if(!hasValidGps(site))return fail("Onaylanmadı: konum tanımsız.");
 if(state.watchCheckPending[site.id])return toast("Kontrol işlemi zaten sürüyor.");
 const schedule=activeWatchSchedule(state.staffId,site.barracksId);
 if(!schedule||!schedule.siteIds?.includes(site.id))return fail("Bu nokta için etkin devriye göreviniz bulunmuyor.");
 const record=state.records.filter(r=>r.watchSiteId===site.id&&r.watchScheduleId===schedule.id&&r.createdBy===state.staffId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
 if(!record)return fail("Onaylanmadı: bu devriye için kontrol formu doldurulup kaydedilmelidir.");
 state.watchCheckPending[site.id]=true;
 try{
  if(!position){
   try{position=await acquireCurrentPosition()}
   catch(error){return fail("Onaylanmadı: "+error.message)}
  }
  state.gps=position;
  if(!position||!Number.isFinite(position.latitude)||!Number.isFinite(position.longitude))return fail("Onaylanmadı: geçerli GPS konumu alınamadı.");
  const distance=distanceMeters({latitude:Number(site.gpsLatitude),longitude:Number(site.gpsLongitude)},position);
  if(!Number.isFinite(distance)||distance>25)return fail("Onaylanmadı: noktaya uzaklık "+Math.round(distance)+" m; sınır 25 m.");
  const today=new Date().toDateString();
  if(state.watchLogs.some(x=>x.siteId===site.id&&x.userId===state.staffId&&new Date(x.checkedAt).toDateString()===today&&isWatchLogVerified(x)))return toast("Bu nokta bugün zaten kontrol edilmiş.");
  const checkedAt=new Date().toISOString(),log={id:crypto.randomUUID(),siteId:site.id,siteName:site.name,userId:state.staffId,userName:currentStaffName(),barracksId:site.barracksId,zone:site.zone,scheduleId:schedule.id,formRecordId:record.id,checkedAt,method:"GPS doğrulandı",gpsVerified:true,latitude:position.latitude,longitude:position.longitude,accuracy:position.accuracy,distanceMeters:Math.round(distance)};
  await db.put("watchLogs",log);
  const patrol=state.patrols.find(item=>item.scheduleId===schedule.id&&item.status==="active");
  if(patrol){
   const checks={...(patrol.checks||{}),[site.id]:{checkedAt,method:"GPS doğrulandı",latitude:position.latitude,longitude:position.longitude,accuracy:position.accuracy,distanceMeters:Math.round(distance)}};
   const completed=patrol.pointIds.every(id=>checks[id]);
   await db.put("patrols",{...patrol,checks,status:completed?"completed":"active",...(completed?{completedAt:checkedAt}:{})});
   if(completed){
    await db.put("watchSchedules",{...schedule,status:"completed",completedAt:checkedAt});
    if(patrol.taskId){const task=state.tasks.find(item=>item.id===patrol.taskId);if(task)await db.put("tasks",{...task,status:"completed",completedAt:checkedAt})}
   }
  }
  delete state.watchCheckFeedback[site.id];
  await refresh();render();toast("Kontrol edildi · "+Math.round(distance)+" m.");
 }catch(error){fail(error.message||"Kontrol kaydedilemedi.")}finally{delete state.watchCheckPending[site.id]}
}

function stopWatchGps(){
 if(state.watchGpsId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(state.watchGpsId);
 state.watchGpsId=null;
}
function startWatchGps(){
 if(!state.watchView||state.watchGpsId!==null)return;
 if(!navigator.geolocation){state.watchGpsError="Bu cihaz konum hizmeti sunmuyor.";return}
 state.watchGpsError=null;
 state.watchGpsId=navigator.geolocation.watchPosition(async position=>{
  const now=Date.now();
  const current={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy,timestamp:position.timestamp||now,receivedAt:now};
  state.gps=current;state.watchGpsError=null;
  updateStaffMapOverlay();
  const schedule=activeWatchSchedule(state.staffId,state.watchBarracksId);
  if(schedule&&!state.watchAutoCheckBusy){
   const sites=state.watchSites.filter(site=>site.barracksId===schedule.barracksId&&schedule.siteIds?.includes(site.id)&&site.active!==false);
   for(const site of sites){
    if(state.watchLogs.some(log=>log.siteId===site.id&&log.userId===state.staffId&&new Date(log.checkedAt).toDateString()===new Date().toDateString()&&isWatchLogVerified(log)))continue;
    if(!site.mgrs)continue;
    let result;try{result=assessGpsForGrid(site.mgrs,current,10)}catch{continue}
    if(result.accepted||result.requiresManual){
     state.watchAutoCheckBusy=true;
     try{await checkWatchSite(site.id,"GPS otomatik",current)}finally{state.watchAutoCheckBusy=false}
     break;
    }
   }
  }
  const gps=$("view")?.querySelector(".gps-panel small");
  if(gps)gps.textContent="±"+Math.round(current.accuracy)+" m · "+current.latitude.toFixed(5)+", "+current.longitude.toFixed(5);
 },error=>{
  const messages={1:"Konum izni reddedildi. Tarayıcı ayarlarından konum izni verin.",2:"Konum alınamadı. GPS sinyalini kontrol edin.",3:"Konum isteği zaman aşımına uğradı."};
  state.watchGpsError=messages[error.code]||"Konum bilgisi alınamadı.";
  const gps=$("view")?.querySelector(".gps-panel small");if(gps)gps.textContent=state.watchGpsError;
 },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
}
async function saveWatchIssue(){
 const site=state.watchSites.find(x=>x.id===state.watchIssueSiteId);
 const description=$("watch-issue-description")?.value.trim()||"";
 if(!site)return toast("Nöbet yeri bulunamadı.");
 if(!description)return toast("Eksiklik açıklaması zorunludur.");
 const file=state.watchIssuePhoto||$("watch-issue-photo")?.files?.[0]||null;
 const issueId=crypto.randomUUID(),createdAt=new Date().toISOString(),evidenceIds=[];
 try{
  if(file){
   const blob=await stampPhoto(file,state.gps),mediaId=crypto.randomUUID();
   await db.put("media",{id:mediaId,ownerId:state.staffId,createdAt,blob,type:"image/jpeg",name:file.name,metadata:state.gps});
   evidenceIds.push(mediaId);
  }
  const issue={id:issueId,title:"Nöbet yeri eksikliği · "+site.name,description,status:"Açık",priority:"Orta",assigneeId:"",createdAt,dueAt:new Date(Date.now()+24*3600000).toISOString(),sourceSiteId:site.id,sourceSiteName:site.name,barracksId:site.barracksId,evidenceIds,createdBy:state.staffId,createdByName:state.user?.displayName||"Demo Personel",demo:true};
  const event={id:crypto.randomUUID(),actorId:state.staffId,type:"watch.issue.created",issueId,occurredAt:createdAt};
  await db.put("issues",issue);await db.put("events",event);
  state.watchIssuePhoto=null;state.watchIssueSiteId=null;await refresh();render();toast("Nöbet yeri eksikliği sorun kaydına aktarıldı.");
 }catch(error){toast("Sorun kaydedilemedi: "+error.message)}
}
async function saveIncidentReport(){
 const description=$("incident-description")?.value.trim()||"";
 if(!description)return toast("Olay açıklaması zorunludur.");
 let position=null,locationWarning="";try{position=await getCurrentPosition()}catch(error){locationWarning=error.message}
 const file=state.incidentPhoto||$("incident-photo")?.files?.[0]||null,photoIds=[];
 try{
  if(file){const blob=await stampPhoto(file,position),id=crypto.randomUUID();await db.put("media",{id,ownerId:state.staffId,createdAt:new Date().toISOString(),blob,type:"image/jpeg",name:file.name,metadata:position});photoIds.push(id)}
  const createdAt=new Date().toISOString();
  const report={id:crypto.randomUUID(),createdBy:state.staffId,createdByName:state.user?.displayName||"Demo Personel",createdAt,description,status:"Kaydedildi",latitude:position?.latitude??null,longitude:position?.longitude??null,accuracy:position?.accuracy??null,photoIds,demo:true};
  const event={id:crypto.randomUUID(),actorId:state.staffId,type:"incident.created",incidentId:report.id,occurredAt:createdAt};
  await db.saveIncidentReport(report,event);
  state.incidentPhoto=null;state.incidentMode="history";await refresh();render();toast(locationWarning?"Konum kaydedilemedi; tutanak konum olmadan cihazda kaydedildi.":"Olay tutanağı cihazda kaydedildi.");
 }catch(error){toast("Tutanak kaydedilemedi: "+error.message)}
}
async function startPatrol(taskId){
 const task=state.tasks.find(t=>t.id===taskId&&t.assignedTo===state.staffId)||null;
 if(task&&task.kind!=="patrol")return toast("Başlatılabilecek devriye görevi bulunamadı.");
 if(activePatrol(state.staffId))return toast("Zaten aktif bir devriyen bulunuyor.");
 if(task&&taskWindowStatus(task)==="upcoming")return toast("Görev başlangıç saati henüz gelmedi.");
 if(task&&taskWindowStatus(task)==="missed")return toast("Görev zaman penceresi sona erdi.");
 state.patrolStartTaskId=task?.id||"";state.patrolStartZone="inner";state.patrolStartNote="";render();
}

function bindAdmin(){
 document.querySelectorAll("[data-tab-go]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tabGo;render()}));
 document.querySelectorAll("[data-admin-sub]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.adminSub;render()}));
 const select=$("barracks-select");if(select)select.addEventListener("change",()=>{state.barracksId=select.value;state.addPoint=false;render()});
 const frame=$("building-map-frame");
 if(frame){
  const image=frame.querySelector(".building-base-map");
  const getPosition=event=>{
   const rect=image.getBoundingClientRect(),half=22;
   const px=Math.max(half,Math.min(rect.width-half,event.clientX-rect.left));
   const py=Math.max(half,Math.min(rect.height-half,event.clientY-rect.top));
   return {x:rect.width?px/rect.width*100:50,y:rect.height?py/rect.height*100:50};
  };
  document.querySelectorAll("[data-add-building-marker]").forEach(button=>button.addEventListener("click",async()=>{
   const zone=button.dataset.addBuildingMarker;
   const item={id:crypto.randomUUID(),barracksId:state.barracksId,zone,x:50,y:50,createdAt:new Date().toISOString()};
   try{await db.put("buildingMarkers",item);state.buildingMarkers=await db.all("buildingMarkers");render();toast((zone==="inner"?"İç":"Dış")+" kuşak işareti eklendi.");}
   catch(error){toast("İşaret kaydedilemedi: "+error.message)}
  }));
  let activeDrag=null;
  const saveDraggedMarker=async()=>{
   if(!activeDrag)return;
   const drag=activeDrag;activeDrag=null;
   const x=Number(drag.pin.dataset.x),y=Number(drag.pin.dataset.y);
   try{
    if(drag.legacy){
     const point=state.points.find(p=>p.id===drag.id);if(!point)return;
     point.x=x;point.y=y;await db.put("points",point);
    }else{
     const item=state.buildingMarkers.find(p=>p.id===drag.id&&p.barracksId===state.barracksId);
     if(!item)return;
     await db.put("buildingMarkers",{...item,x,y,updatedAt:new Date().toISOString()});
     state.buildingMarkers=await db.all("buildingMarkers");
    }
    toast("İşaret konumu otomatik kaydedildi.");
   }catch(error){toast("Konum kaydedilemedi: "+error.message);render()}
  };
  frame.addEventListener("pointerdown",event=>{
   const pin=event.target.closest?.("[data-building-marker]");
   if(!pin||!frame.contains(pin))return;
   if(event.button!==0&&event.pointerType!=="touch")return;
   event.preventDefault();event.stopPropagation();
   activeDrag={pin,pointerId:event.pointerId,legacy:pin.dataset.buildingMarker.startsWith("legacy:"),id:pin.dataset.buildingMarker.slice(pin.dataset.buildingMarker.indexOf(":")+1)};
   try{pin.setPointerCapture(event.pointerId)}catch{}
  },{passive:false});
  window.addEventListener("pointermove",event=>{
   if(!activeDrag||activeDrag.pointerId!==event.pointerId)return;
   event.preventDefault();event.stopPropagation();
   const pos=getPosition(event);activeDrag.pin.dataset.x=String(pos.x);activeDrag.pin.dataset.y=String(pos.y);
   activeDrag.pin.style.setProperty("--x",pos.x+"%");activeDrag.pin.style.setProperty("--y",pos.y+"%");
  },{passive:false});
  const finishDrag=event=>{
   if(!activeDrag||activeDrag.pointerId!==event.pointerId)return;
   event.preventDefault();event.stopPropagation();
   saveDraggedMarker();
  };
  window.addEventListener("pointerup",finishDrag,{passive:false});
  window.addEventListener("pointercancel",finishDrag,{passive:false});
 }
 document.querySelectorAll("[data-show-qr]").forEach(button=>button.addEventListener("click",()=>{state.qrPointId=button.dataset.showQr;render()}));
 document.querySelectorAll("[data-close-qr]").forEach(button=>button.addEventListener("click",()=>{state.qrPointId=null;render()}));
 document.querySelectorAll("[data-print-qr]").forEach(button=>button.addEventListener("click",()=>window.print()));
 document.querySelectorAll("[data-edit-mgrs]").forEach(button=>button.addEventListener("click",async()=>{
  const point=state.points.find(p=>p.id===button.dataset.editMgrs);if(!point)return;
  const value=window.prompt("10 m hassasiyetli MGRS koordinatı:",point.mgrs||"");if(value===null)return;
  try{point.mgrs=parseMgrs10m(value).canonical;await db.put("points",point);await refresh();render();toast("MGRS koordinatı kaydedildi.")}catch(error){toast(error.message)}
 }));
 document.querySelectorAll("[data-register-nfc]").forEach(button=>button.addEventListener("click",()=>registerNfcTag(button.dataset.registerNfc)));
 document.querySelectorAll("[data-write-nfc]").forEach(button=>button.addEventListener("click",()=>writeNfcTag(button.dataset.writeNfc)));
 document.querySelectorAll("[data-open-issue]").forEach(button=>button.addEventListener("click",()=>{state.selectedIssueId=button.dataset.openIssue;render()}));
 document.querySelectorAll("[data-issues-back]").forEach(button=>button.addEventListener("click",()=>{state.selectedIssueId=null;render()}));
 document.querySelectorAll("[data-save-assignee]").forEach(button=>button.addEventListener("click",async()=>{
  const issue=state.issues.find(i=>i.id===button.dataset.saveAssignee),assigneeId=$("issue-assignee")?.value||"";if(!issue)return;
  issue.assigneeId=assigneeId;
  try{await db.put("issues",issue);await refresh();render();toast("Sorun sorumlusu kaydedildi.")}catch(error){toast("Atama kaydedilemedi: "+error.message)}
 }));
 document.querySelectorAll("[data-issue-transition]").forEach(button=>button.addEventListener("click",async()=>{
  const issue=state.issues.find(i=>i.id===state.selectedIssueId);if(!issue)return;
  const next=button.dataset.issueTransition,action=next==="İşleniyor"?"start":"verify";
  try{const updated=transitionIssue(issue,action);updated.updatedAt=new Date().toISOString();await db.put("issues",updated);await refresh();render();toast("Sorun durumu güncellendi: "+updated.status)}catch(error){toast(error.message||"Durum kaydedilemedi.")}
 }));
 document.querySelectorAll("[data-issue-resolve]").forEach(button=>button.addEventListener("click",async()=>{
  const issue=state.issues.find(i=>i.id===button.dataset.issueResolve),file=$("issue-evidence")?.files?.[0];if(!issue)return;
  if(!file)return toast("Çözüm kanıtı fotoğrafı zorunludur.");
  try{
   let position=null;try{position=await getCurrentPosition()}catch{}
   const blob=await stampPhoto(file,position),id=crypto.randomUUID(),createdAt=new Date().toISOString();
   await db.put("media",{id,ownerId:state.adminId,createdAt,blob,type:"image/jpeg",name:file.name,metadata:position});
   const updated=transitionIssue(issue,"resolve",{now:createdAt});updated.evidenceIds=[...(issue.evidenceIds||[]),id];updated.resolvedBy=state.adminId;
   await db.put("issues",updated);await refresh();render();toast("Kanıt kaydedildi; sorun doğrulama bekliyor.");
  }catch(error){toast("Çözüm kanıtı kaydedilemedi: "+error.message)}
 }));
 document.querySelectorAll("[data-issue-reject]").forEach(button=>button.addEventListener("click",async()=>{
  const issue=state.issues.find(i=>i.id===button.dataset.issueReject);if(!issue)return;
  const reason=window.prompt("Ret gerekçesini yazın:");if(reason===null)return;if(!reason.trim())return toast("Ret gerekçesi zorunludur.");
  const updated=transitionIssue(issue,"reject",{reason});updated.rejectedBy=state.adminId;
  try{await db.put("issues",updated);await refresh();render();toast("Sorun gerekçeyle İşleniyor durumuna döndürüldü.")}catch(error){toast("Ret kaydedilemedi: "+error.message)}
 }));
 document.querySelectorAll("[data-open-record]").forEach(button=>button.addEventListener("click",()=>{state.selectedRecordId=button.dataset.openRecord;render()}));
 document.querySelectorAll("[data-records-back]").forEach(button=>button.addEventListener("click",()=>{state.selectedRecordId=null;render()}));
 document.querySelectorAll("[data-record-pdf]").forEach(button=>button.addEventListener("click",()=>{window.print();toast("Yazdır penceresinden PDF olarak kaydedebilirsiniz.")}));
 document.querySelectorAll("[data-record-send]").forEach(button=>button.addEventListener("click",async()=>{
  const record=state.records.find(r=>r.id===button.dataset.recordSend);if(!record)return;
  const summary=[record.formTitle,record.createdByName,localDate(record.createdAt),"Puan: "+record.score,"Form sürümü: "+record.formVersion].join("\n");
  try{if(navigator.share){await navigator.share({title:"Denetim kaydı",text:summary});toast("Paylaşım ekranı açıldı; alıcıyı siz seçin.")}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(summary);toast("Kayıt özeti panoya kopyalandı; harici gönderim yapılmadı.")}else toast("Bu tarayıcı paylaşım veya pano desteği sunmuyor.")}catch(error){if(error.name!=="AbortError")toast("Paylaşım başlatılamadı: "+error.message)}
 }));
 document.querySelectorAll("[data-record-issue]").forEach(button=>button.addEventListener("click",async()=>{
  const record=state.records.find(r=>r.id===button.dataset.recordIssue);if(!record)return;
  const title=window.prompt("Bulgu başlığı:");if(title===null)return;if(!title.trim())return toast("Bulgu başlığı zorunludur.");
  const issue={id:crypto.randomUUID(),title:title.trim(),description:"Kayıt üzerinden yönetici tarafından açıldı.",status:"Açık",priority:"Orta",assigneeId:"",createdAt:new Date().toISOString(),dueAt:new Date(Date.now()+86400000).toISOString(),formId:record.formId,formTitle:record.formTitle,formVersion:record.formVersion,recordId:record.id,barracksId:"",demo:true};
  try{await db.put("issues",issue);await refresh();state.selectedRecordId=null;state.selectedIssueId=issue.id;state.tab="issues";render();toast("Bulgu kaydı oluşturuldu.")}catch(error){toast("Bulgu açılamadı: "+error.message)}
 }));
 document.querySelectorAll("[data-delete-point]").forEach(button=>button.addEventListener("click",async()=>{
  if(operationPending)return;
  const point=state.points.find(p=>p.id===button.dataset.deletePoint);if(!point)return;
  if(!window.confirm(point.name+" noktası silinsin mi?"))return;
  operationPending=true;
  try{await db.remove("points",point.id);await refresh();render();toast("Kontrol noktası silindi.")}
  catch(error){toast("Nokta silinemedi: "+error.message)}
  finally{operationPending=false}
 }));
 if(state.tab==="watch")bindWatchAdmin();
}
function bindWatchAdmin(){
 const barracks=$("watch-barracks-select");if(barracks)barracks.addEventListener("change",()=>{state.watchBarracksId=barracks.value;state.watchAddPoint=false;render()});
 document.querySelectorAll("[data-assign-watch-gps]").forEach(button=>button.addEventListener("click",async()=>{
  const site=state.watchSites.find(p=>p.id===button.dataset.assignWatchGps);if(!site)return;
  try{const pos=await getCurrentPosition();site.gpsLatitude=pos.latitude;site.gpsLongitude=pos.longitude;site.gpsAccuracy=pos.accuracy;await db.put("watchSites",site);await refresh();render();toast("Bulunduğunuz konum nöbet yerine atandı.")}catch(error){toast("Konum atanamadı: "+error.message)}
 }));
 document.querySelectorAll("[data-watch-back]").forEach(button=>button.addEventListener("click",()=>{state.tab="home";state.watchAddPoint=false;render()}));
 
 const addInner=$("watch-add-inner"),addOuter=$("watch-add-outer");
 [addInner,addOuter].filter(Boolean).forEach(button=>button.addEventListener("click",()=>{state.watchAddZone=button.id==="watch-add-inner"?"inner":"outer";state.watchAddPoint=true;render();toast((state.watchAddZone==="inner"?"İç":"Dış")+" nöbet yeri için haritada konum seçin.")}));
 const frame=$("watch-map-frame");if(frame){
  frame.addEventListener("click",async event=>{
   if(!state.watchAddPoint||event.target.closest("[data-watch-site]"))return;
   const zone=state.watchAddZone;
   const image=frame.querySelector(".watch-base-map"),rect=image.getBoundingClientRect();
   const x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
   const current=state.watchSites.filter(p=>p.barracksId===state.watchBarracksId),zoneSites=current.filter(p=>p.zone===zone);
   const name=window.prompt("Nöbet yeri adı:");if(name===null)return;
   const code=window.prompt("Nöbet yeri kodu:","NY-"+String(current.length+1).padStart(2,"0"));if(code===null)return;
   const latitudeText=window.prompt("GPS enlem (ondalık derece):","");if(latitudeText===null)return;
   const longitudeText=window.prompt("GPS boylam (ondalık derece):","");if(longitudeText===null)return;
   const gpsLatitude=Number(latitudeText),gpsLongitude=Number(longitudeText);
   if(latitudeText.trim()===""||longitudeText.trim()===""||!Number.isFinite(gpsLatitude)||gpsLatitude< -90||gpsLatitude>90||!Number.isFinite(gpsLongitude)||gpsLongitude< -180||gpsLongitude>180)return toast("Yeni nöbet yeri için geçerli gerçek enlem ve boylam zorunludur.");
   if(!name.trim()||!code.trim())return toast("Ad ve kod boş bırakılamaz.");
   if(current.some(p=>p.code.toLocaleLowerCase("tr-TR")===code.trim().toLocaleLowerCase("tr-TR")))return toast("Bu nöbet yeri kodu zaten kullanılıyor.");
   try{
    await db.put("watchSites",{id:crypto.randomUUID(),barracksId:state.watchBarracksId,zone,name:name.trim(),code:code.trim(),x,y,mgrs:"",gpsLatitude,gpsLongitude,active:true,order:zoneSites.length+1});
    state.watchAddPoint=false;await refresh();render();toast("Nöbet yeri cihazda kaydedildi.");
   }catch(error){toast("Nöbet yeri kaydedilemedi: "+error.message)}
  });
  let draggingPin=null;
  const moveDrag=event=>{
   if(!draggingPin)return;
   const image=frame.querySelector(".watch-base-map"),rect=image.getBoundingClientRect();
   draggingPin.dataset.x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));
   draggingPin.dataset.y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
   draggingPin.style.setProperty("--x",draggingPin.dataset.x+"%");
   draggingPin.style.setProperty("--y",draggingPin.dataset.y+"%");
  };
  const finishDrag=async()=>{
   const pin=draggingPin;if(!pin)return;draggingPin=null;
   window.removeEventListener("pointermove",moveDrag);window.removeEventListener("pointerup",finishDrag);window.removeEventListener("pointercancel",finishDrag);
   window.removeEventListener("mousemove",moveDrag);window.removeEventListener("mouseup",finishDrag);
   const site=state.watchSites.find(p=>p.id===pin.dataset.watchSite);if(!site)return;
   const old={x:site.x,y:site.y};site.x=Number(pin.dataset.x??site.x);site.y=Number(pin.dataset.y??site.y);
   try{await db.put("watchSites",site);await refresh();render();toast("Nöbet yeri konumu kaydedildi.")}
   catch(error){site.x=old.x;site.y=old.y;toast("Konum kaydedilemedi: "+error.message)}
  };
  const beginDrag=(event,isPointer)=>{
   const pin=event.target.closest("[data-watch-site]");if(!pin)return;
   draggingPin=pin;
   if(isPointer){try{pin.setPointerCapture(event.pointerId)}catch{};window.addEventListener("pointermove",moveDrag);window.addEventListener("pointerup",finishDrag);window.addEventListener("pointercancel",finishDrag)}
   else{window.addEventListener("mousemove",moveDrag);window.addEventListener("mouseup",finishDrag)}
  };
  frame.addEventListener("pointerdown",event=>beginDrag(event,true));
  frame.addEventListener("mousedown",event=>beginDrag(event,false));
  frame.addEventListener("pointermove",moveDrag);
  frame.addEventListener("pointerup",finishDrag);
  frame.addEventListener("pointercancel",finishDrag);
  frame.addEventListener("lostpointercapture",finishDrag);
 }
 document.querySelectorAll("[data-edit-watch-name]").forEach(button=>button.addEventListener("click",async()=>{const site=state.watchSites.find(x=>x.id===button.dataset.editWatchName);if(!site)return;const value=window.prompt("Nöbet yeri adı:",site.name);if(value===null)return;if(!value.trim())return toast("Nöbet yeri adı boş bırakılamaz.");site.name=value.trim();try{await db.put("watchSites",site);await refresh();render();toast("Nöbet yeri adı güncellendi.")}catch(error){toast("Ad güncellenemedi: "+error.message)}}));
 document.querySelectorAll("[data-edit-watch-mgrs]").forEach(button=>button.addEventListener("click",async()=>{const site=state.watchSites.find(x=>x.id===button.dataset.editWatchMgrs);if(!site)return;const value=window.prompt("10 m hassasiyetli MGRS:",site.mgrs||"");if(value===null)return;try{site.mgrs=parseMgrs10m(value).canonical;await db.put("watchSites",site);await refresh();render();toast("Nöbet yeri MGRS koordinatı kaydedildi.")}catch(error){toast(error.message)}}));

 document.querySelectorAll("[data-edit-watch-gps]").forEach(button=>button.addEventListener("click",async()=>{
  const site=state.watchSites.find(x=>x.id===button.dataset.editWatchGps);if(!site)return;
  const lat=window.prompt("GPS enlem (ondalık derece):",site.gpsLatitude??"");if(lat===null)return;
  const lon=window.prompt("GPS boylam (ondalık derece):",site.gpsLongitude??"");if(lon===null)return;
  const latitude=lat.trim()===""?null:Number(lat),longitude=lon.trim()===""?null:Number(lon);
  if((latitude===null)!==(longitude===null)||latitude!==null&&(!Number.isFinite(latitude)||latitude< -90||latitude>90||!Number.isFinite(longitude)||longitude< -180||longitude>180))return toast("GPS enlem ve boylam geçerli, birlikte girilmelidir.");
  site.gpsLatitude=latitude;site.gpsLongitude=longitude;
  try{await db.put("watchSites",site);await refresh();render();toast("GPS koordinatları ayrı alanlarda kaydedildi.")}catch(error){toast("GPS kaydedilemedi: "+error.message)}
 }));
 document.querySelectorAll("[data-delete-watch-site]").forEach(button=>button.addEventListener("click",async()=>{const site=state.watchSites.find(x=>x.id===button.dataset.deleteWatchSite);if(!site||!window.confirm(site.name+" silinsin mi?"))return;await db.remove("watchSites",site.id);await refresh();render();toast("Nöbet yeri silindi.")}));
 const month=$("monthly-month");if(month)month.addEventListener("change",()=>{state.monthlyMonth=month.value;state.editTaskId=null;render()});
 const form=$("monthly-patrol-form");if(form)form.addEventListener("submit",async event=>{
  event.preventDefault();const data=new FormData(form),date=data.get("date"),startTime=data.get("startTime"),endTime=data.get("endTime");
  const start=new Date(date+"T"+startTime),end=new Date(date+"T"+endTime);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)return toast("Bitiş saati başlangıç saatinden sonra olmalı.");
  const taskId=String(data.get("taskId")||"");const previous=state.tasks.find(t=>t.id===taskId);const barracksId=String(data.get("barracksId")),routeId=String(data.get("routeId"));
  const task={...(previous||{}),id:taskId||crypto.randomUUID(),title:"Devriye · "+(state.barracks.find(b=>b.id===barracksId)?.name||"Kışla"),kind:"patrol",routeId,barracksId,assignedTo:String(data.get("assignedTo")),startsAt:start.toISOString(),dueAt:end.toISOString(),note:String(data.get("note")||""),priority:"normal",status:previous?.status||"waiting",quick:false,monthly:true};
  try{
   const now=new Date().toISOString(),scheduleId=task.watchScheduleId||crypto.randomUUID();
   const route=state.routes.find(item=>item.id===routeId);const siteIds=state.watchSites.filter(site=>site.barracksId===barracksId&&(!route?.zone||site.zone===route.zone)&&site.active!==false).map(site=>site.id);
   const schedule={id:scheduleId,userId:task.assignedTo,barracksId,siteIds,startsAt:task.startsAt,endsAt:task.dueAt,taskId:task.id,routeId,status:"active",createdAt:previous?.createdAt||now,updatedAt:now};
   task.watchScheduleId=scheduleId;
   const assignedUser=await db.get("users",task.assignedTo);
   if(assignedUser)await db.put("users",{...assignedUser,barracksIds:[...new Set([...(assignedUser.barracksIds||[]),barracksId])]});
   await db.put("tasks",task);await db.put("watchSchedules",schedule);
   state.editTaskId=null;state.monthlyMonth=date.slice(0,7);await refresh();render();toast(previous?"Aylık devriye görevi güncellendi.":"Aylık devriye görevi personele atandı.")
  }catch(error){toast("Görev kaydedilemedi: "+error.message)}
 });
 document.querySelectorAll("[data-edit-monthly-task]").forEach(button=>button.addEventListener("click",()=>{state.editTaskId=button.dataset.editMonthlyTask;render()}));
 document.querySelectorAll("[data-cancel-task-edit]").forEach(button=>button.addEventListener("click",()=>{state.editTaskId=null;render()}));
}
$("role-switch").addEventListener("click",()=>{stopWatchGps();state.role=null;state.tab="today";state.selectedFormId=null;state.staffIdentity=null;state.watchView=false;state.watchScheduleId=null;state.watchFormSiteId=null;state.watchIssueSiteId=null;state.patrolStartTaskId=null;state.watchCheckFeedback={};state.incidentMode=null;state.generalIncidentGps=null;state.generalIncidentPhotoPreview=null;render()});
async function init(){
 try{
  await db.open();await seedDemo(db);
  try{state.theme=localStorage.getItem("devriye-theme")||"dark"}catch{}
  const repo=new DevriyeRepository(db);
  state.userCount=(await repo.listUsers()).filter(user=>user.role==="staff"&&user.active!==false).length;
  await refresh();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(error=>console.warn("Service worker kayıt hatası:",error));
  render();
 }catch(error){
  $("view").innerHTML='<section class="card"><h1 class="page-title">Uygulama başlatılamadı</h1><p class="subtitle">'+esc(error.message)+'</p></section>';
 }
}
installPageSwipe();
init();
