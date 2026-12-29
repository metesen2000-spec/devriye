import {DevriyeDB,seedDemo} from "./db.js";
import {DevriyeRepository} from "./repository.js";
import {assessGpsForGrid,positionToMgrs10m,parseMgrs10m} from "./geo.js";
import {normalizeVerificationToken,validateFormAnswers,calculateWeightedScore,triggerQuestions,isNdefSupported,taskWindowStatus,transitionIssue,displayIssueStatus} from "./field-rules.js";
import {readNfcToken,writeNfcToken} from "./field-services.js";
import {calculateAnalytics} from "./analytics.js";
import {buildTaskOccurrences,nextFormVersion} from "./definition-rules.js";

const $=id=>document.getElementById(id);
const db=new DevriyeDB();
const state={
  role:null,tab:"today",staffId:"demo-staff",adminId:"demo-admin",
  user:null,users:[],media:[],institutionName:"Demo Birlik",theme:"dark",barracks:[],buildings:[],points:[],routes:[],tasks:[],forms:[],records:[],issues:[],patrols:[],events:[],incidentReports:[],maps:[],watchSites:[],watchSchedules:[],watchLogs:[],
  barracksId:"k1",zone:"inner",addPoint:false,patrolView:"active",selectedFormId:null,incidentMode:null,pendingPhotos:{},gps:null,qrFrame:0,qrStream:null,nfcReader:null,qrPointId:null,selectedIssueId:null,selectedRecordId:null,watchZone:"inner",watchBarracksId:"k1",watchAddPoint:false,watchAddZone:"inner",watchView:false,watchIssueSiteId:null,editTaskId:null,monthlyMonth:new Date().toISOString().slice(0,7),watchGpsId:null,watchAutoCheckBusy:false,watchCheckPending:{},watchManualPromptedSite:null,watchGpsError:null,watchScheduleId:null,watchIssuePhoto:null,watchMapUrls:{},analyticsFormId:"all",analyticsDays:"30",definitionTab:"forms",definitionFormId:null,definitionQuestions:[],definitionRouteId:null,definitionRouteBarracksId:"k1",definitionTaskId:null
};
let toastTimer=null,operationPending=false;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate=value=>new Date(value).toLocaleDateString("tr-TR",{day:"2-digit",month:"long",year:"numeric"});
const localTime=value=>new Date(value).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2800)}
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
  const [users,barracks,buildings,points,routes,tasks,forms,formVersions,records,issues,patrols,events,incidentReports,media,maps,watchSites,watchSchedules,watchLogs,settings]=await Promise.all([
    db.all("users"),repo.listBarracks(),db.all("buildings"),db.all("points"),db.all("routes"),db.all("tasks"),
    repo.listForms(),db.all("formVersions"),repo.listRecords(),repo.listIssues(),repo.listPatrols(),db.all("events"),db.all("incidentReports"),db.all("media"),db.all("maps"),db.all("watchSites"),db.all("watchSchedules"),db.all("watchLogs"),db.all("settings")
  ]);
  state.users=users;state.barracks=barracks;state.buildings=buildings;state.points=points;state.routes=routes;state.tasks=tasks;
  const refreshNow=Date.now();
  for(const task of tasks){
    if(task.status!=="completed"&&task.status!=="missed"&&taskWindowStatus(task,refreshNow)==="missed"){
      const missed={...task,status:"missed",missedAt:new Date(refreshNow).toISOString()};
      await db.put("tasks",missed);Object.assign(task,missed);
    }
  }
  state.forms=forms;state.formVersions=formVersions;state.records=records;state.issues=issues;state.patrols=patrols;state.events=events;state.incidentReports=incidentReports;state.media=media;state.maps=maps;state.watchSites=watchSites;state.watchSchedules=watchSchedules;state.watchLogs=watchLogs;state.institutionName=settings.find(x=>x.id==="institution")?.name||"Demo Birlik";
  state.user=users.find(u=>u.id===(state.role==="admin"?state.adminId:state.staffId))||null;
}
function applyTheme(theme){
 const selected=theme==="light"?"light":"dark";document.documentElement.dataset.theme=selected;
 try{localStorage.setItem("devriye-theme",selected)}catch{}
}
function render(){
  applyTheme(state.theme);
  const view=$("view"),nav=$("bottom-nav"),switchButton=$("role-switch");
  switchButton.hidden=!state.role;
  document.body.dataset.currentRole=state.role||"guest";
  document.body.dataset.tab=state.tab||"";
  document.body.dataset.form=state.selectedFormId||"";
  if(!state.role){nav.hidden=true;view.innerHTML=welcomeView();bindWelcome();return}
  nav.hidden=false;
  if(state.role==="admin"){
    view.innerHTML=adminView();
    renderNav(["Ana Sayfa","Sorunlar","Kayıtlar","Binalar","Hesabım"],["home","issues","records","buildings","account"],["⌂","!","▤","▦","○"]);
    bindAdmin();
  }else{
    view.innerHTML=staffView();
    renderNav(["Bugün","Form Doldur","Devriye","Sorunlar","Hesabım"],["today","forms","patrol","issues","account"],["⌂","▤","◎","!","○"]);
    bindStaff();
  }
}
function renderNav(labels,keys,icons){
  $("bottom-nav").innerHTML=labels.map((label,i)=>'<button class="nav-item '+(state.tab===keys[i]?"active":"")+'" data-tab="'+keys[i]+'" type="button"><span aria-hidden="true">'+icons[i]+'</span>'+label+(keys[i]==="issues"&&state.role==="admin"&&state.issues.filter(x=>x.status!=="Doğrulandı").length?'<b class="nav-badge">'+state.issues.filter(x=>x.status!=="Doğrulandı").length+'</b>':'')+'</button>').join("");
  document.querySelectorAll("#bottom-nav [data-tab]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tab;state.selectedFormId=null;render()}));
}
function welcomeView(){
 return '<div class="eyebrow">SAHA DENETİMİ · DEVRİYE</div><h1 class="page-title">SAHADAKİ HER KONTROL<br><span class="accent">TEK UYGULAMADA</span></h1><p class="subtitle">Saha görevleri, devriye ve denetim kayıtları.</p><section class="card role-select"><span class="tag amber">DEMO SÜRÜMÜ</span><h2>Devam etmek için rol seçin</h2><div class="role-grid"><button class="role-card" data-role="staff" type="button"><span class="role-icon">◉</span><strong>Saha Personeli</strong><small>Bugün, formlar, devriye ve sorunlar</small></button><button class="role-card" data-role="admin" type="button"><span class="role-icon">▦</span><strong>Yönetici</strong><small>Gözetim, kayıtlar ve bina tanımları</small></button></div></section><p class="footer-note">Bu sürüm yerel demo verileriyle çalışır. Rol seçimi gerçek kimlik doğrulaması değildir.</p>';
}
function bindWelcome(){
 document.querySelectorAll("#view .role-card[data-role]").forEach(button=>button.addEventListener("click",async()=>{
  state.role=button.dataset.role;state.tab=state.role==="admin"?"home":"today";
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
 if(state.tab==="issues")return staffIssuesView();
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
 if(state.watchView)return staffWatchView();
 if(state.incidentMode==="new")return incidentFormView();
 if(state.incidentMode==="history")return incidentHistoryView();
 const active=activePatrol(state.staffId),history=state.patrols.filter(p=>p.userId===state.staffId&&p.status!=="active");
 const patrol=state.patrolView==="active"?active:history[0]||null;
 const points=patrol?patrol.pointIds.map(id=>state.points.find(p=>p.id===id)).filter(Boolean):[];
 const done=patrol?Object.keys(patrol.checks||{}).length:0;
 const readings=state.events.filter(e=>e.type==="patrol.point.checked"&&(!patrol||e.patrolId===patrol.id)).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
 const gps=state.gps?("±"+Math.round(state.gps.accuracy)+" m · "+state.gps.latitude.toFixed(5)+", "+state.gps.longitude.toFixed(5)):"Henüz konum alınmadı";
 return pageHeading("SAHA PERSONELİ","Devriye","Atanan rota ve geçmiş kayıtları.")+
 '<div class="tabs"><button class="tab '+(state.patrolView==="active"?"active":"")+'" data-patrol-view="active" type="button">Devriye</button><button class="tab '+(state.patrolView==="history"?"active":"")+'" data-patrol-view="history" type="button">Geçmiş</button></div>'+
 (patrol?'<section class="card"><div class="task-top"><span class="tag '+(active?"green":"muted")+'">'+(active?"DEVAM EDİYOR":"GEÇMİŞ KAYIT")+'</span><span class="tag">'+done+"/"+points.length+'</span></div><h2>'+esc(patrol.routeName||"Devriye rotası")+'</h2><p class="subtitle">'+esc(state.barracks.find(b=>b.id===patrol.barracksId)?.name||"")+' · Başlangıç '+localTime(patrol.startedAt)+'</p><div class="progress-track"><div class="progress-fill" style="width:'+(points.length?done/points.length*100:0)+'%"></div></div>'+pointList(points,patrol)+'</section>'+
 '<section class="card scan-card"><div class="eyebrow">KONTROL NOKTASI</div><h2>DEVRİYE NOKTASI OKUTUN</h2><p class="subtitle">Sıradaki nokta: '+esc(points.find(p=>!patrol.checks?.[p.id])?.name||"Rota tamamlandı")+'</p><div class="gps-panel"><strong>GPS: '+(state.gps?"Aktif":"Bekliyor")+'</strong><small>'+esc(gps)+'</small><button class="button secondary full" data-refresh-gps type="button">GPS durumunu yenile</button></div><div class="scan-actions"><button class="button primary" data-qr-scan type="button">QR okut</button><button class="button secondary" data-nfc-scan type="button">NFC kart okut</button><button class="button secondary" data-manual-code type="button">Elle kod gir</button></div><div id="qr-reader" class="qr-reader" hidden><video id="qr-video" autoplay playsinline></video><button class="button secondary full" data-stop-qr type="button">Okuyucuyu kapat</button></div></section>':
 state.patrolView==="history"?emptyState("Geçmiş devriye yok","Tamamlanan devriyeler burada listelenir."):emptyState("Aktif devriye bulunmuyor","Bugün ekranından atanmış bir çevre turu başlatabilirsiniz."))+
 '<div class="nav-grid"><button class="nav-card" data-open-watch-map type="button"><strong>◉ Nöbet Haritası</strong><small>Atanmış nöbet yerlerini kontrol et</small></button><button class="nav-card" data-new-incident type="button"><strong>▣ Olay Tutanağı</strong><small>Yeni olay kaydı oluştur</small></button><button class="nav-card" data-incident-history type="button"><strong>▤ Geçmiş Tutanaklar</strong><small>Kaydedilmiş tutanakları görüntüle</small></button></div>'+
 '<section class="card"><h2>Bugünkü Okumalar</h2>'+(readings.length?readings.map(e=>'<div class="record-row"><strong>'+esc(e.pointName||"Kontrol noktası")+'</strong><small>'+localTime(e.occurredAt)+' · '+esc(e.methodLabel||e.method||"")+' · ±'+Math.round(e.accuracy||0)+' m</small></div>').join(""):emptyState("Bugün henüz okuma yok","Nokta doğrulandığında burada görünecek."))+'</section>'+
 (state.patrolView==="history"&&history.length>1?'<section class="card"><h2>Diğer devriyeler</h2>'+history.slice(1).map(h=>'<div class="record-row"><strong>'+esc(h.routeName)+'</strong><small>'+localDate(h.startedAt)+' · '+localTime(h.startedAt)+'</small></div>').join("")+'</section>':"");
}
function activeWatchSchedule(userId,barracksId=null){
 const now=Date.now();
 return state.watchSchedules.find(x=>x.userId===userId&&x.status!=="cancelled"&&(!barracksId||x.barracksId===barracksId)&&new Date(x.startsAt).getTime()<=now&&new Date(x.endsAt).getTime()>=now)||null;
}
function staffWatchView(){
 const now=new Date(),today=now.toDateString();
 const todaySchedules=state.watchSchedules.filter(item=>item.userId===state.staffId&&new Date(item.startsAt).toDateString()===today&&item.status!=="cancelled");
 const allowedBarracks=staffAllowedBarracks();
 if(!allowedBarracks.length)return pageHeading("SAHA PERSONELİ","Nöbet Haritası","Yetkili olduğunuz kışla bulunmuyor.")+emptyState("Kışla yetkisi tanımlı değil","Yönetici tarafından kışla görevlendirmesi yapılmalıdır.");
 const selectedId=allowedBarracks.some(item=>item.id===state.watchBarracksId)?state.watchBarracksId:(todaySchedules[0]?.barracksId||allowedBarracks[0].id);
 const b=allowedBarracks.find(item=>item.id===selectedId)||allowedBarracks[0];state.watchBarracksId=b.id;
 const activeSchedule=todaySchedules.find(item=>item.barracksId===b.id&&new Date(item.startsAt)<=now&&new Date(item.endsAt)>=now)||null,isAssigned=!!activeSchedule;
 const assignedSiteIds=new Set(todaySchedules.filter(item=>item.barracksId===b.id).flatMap(item=>item.siteIds||[]));
 const sites=state.watchSites.filter(x=>x.barracksId===b.id&&x.active!==false&&assignedSiteIds.has(x.id)).sort((a,b)=>a.order-b.order);
 const innerSites=sites.filter(site=>site.zone==="inner"),outerSites=sites.filter(site=>site.zone==="outer");
 const logs=state.watchLogs.filter(x=>x.userId===state.staffId&&new Date(x.checkedAt).toDateString()===today);
 if(state.watchIssueSiteId)return watchIssueFormView();
 const marker=site=>{const log=logs.find(x=>x.siteId===site.id),icon=site.zone==="inner"?"./içkuşak.PNG":"./dışkuşak.PNG";return '<span class="map-marker staff-watch-marker '+(log?"checked":"unchecked")+'" style="--x:'+site.x+'%;--y:'+site.y+'%" title="'+esc(site.name)+'"><img class="watch-marker-icon" src="'+icon+'" alt="'+(site.zone==="inner"?"İç nöbet yeri":"Dış nöbet yeri")+'"></span>'};
 const mapMarkup='<section class="card"><div class="task-top"><h2>'+esc(b.name)+' · Nöbet Yerleri</h2><span class="tag">'+sites.filter(site=>logs.some(log=>log.siteId===site.id)).length+'/'+sites.length+' KONTROL</span></div><div class="map-frame staff-watch-map" id="staff-watch-map-frame"><img id="staff-watch-map-img" class="watch-base-map" src="'+esc(watchMapSource(b.id))+'" alt="'+esc(b.name)+' varsayılan haritası">'+sites.map(marker).join("")+'</div><p class="footer-note">Soluk simge kontrol bekliyor; canlı simge kontrol edildi.</p></section>';
 return pageHeading("SAHA PERSONELİ","Nöbet Haritası","Kışlanın varsayılan haritasındaki atanmış iç ve dış nöbet yerlerini kontrol edin.")+
 '<button class="text-button" data-close-watch-map type="button">← Devriyeye dön</button><div class="gps-panel"><strong>GPS: '+(state.watchGpsError?"İzin/hata":"İzleniyor")+'</strong><small>'+(state.gps?"±"+Math.round(state.gps.accuracy)+" m · "+state.gps.latitude.toFixed(5)+", "+state.gps.longitude.toFixed(5):esc(state.watchGpsError||"Nöbet haritası açıkken konum otomatik izlenir."))+'</small></div>'+
 '<label class="field"><span>Kışla</span><select id="staff-watch-barracks">'+allowedBarracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 mapMarkup+
 '<section class="card"><div class="task-top"><h2>Nöbet yerleri</h2><span class="tag">'+sites.length+' NOKTA</span></div>'+(sites.length?sites.map(site=>{const log=logs.find(x=>x.siteId===site.id),assigned=activeSchedule?.siteIds?.includes(site.id);return '<div class="watch-site-row"><div><strong>'+esc(site.name)+'</strong><small>'+esc(site.code)+' · '+(site.zone==="inner"?"İç nöbet yeri":"Dış nöbet yeri")+' · '+esc(site.mgrs||"MGRS tanımsız")+'</small>'+(site.gpsLatitude!=null&&site.gpsLongitude!=null?'<small>GPS: '+Number(site.gpsLatitude).toFixed(6)+', '+Number(site.gpsLongitude).toFixed(6)+'</small>':"")+(log?'<small class="success-text">'+localTime(log.checkedAt)+' · '+esc(log.method)+' · '+esc(log.userName||state.user?.displayName||"")+'</small>':"")+'</div><div class="watch-site-actions">'+(log?'<span class="tag green">Kontrol edildi</span>':(assigned&&site.mgrs?'<button class="button primary" data-watch-check="'+site.id+'" type="button">Kontrol et</button>':assigned?'<span class="tag muted">MGRS tanımlanmalı</span>':'<span class="tag muted">Görev atanmadı</span>'))+'<button class="text-button" data-watch-issue="'+site.id+'" type="button">Eksiklik bildir</button></div></div>'}).join(""):emptyState("Nöbet yeri tanımlı değil","Yönetici haritaya nöbet yeri eklediğinde burada görünür."))+'</section>'+
 (isAssigned?'<section class="card"><h2>Görev saatleri</h2><p class="subtitle">'+localDate(activeSchedule.startsAt)+' · '+localTime(activeSchedule.startsAt)+' – '+localTime(activeSchedule.endsAt)+'</p></section>':emptyState("Bugün için nöbet görevi bulunmuyor","Haritayı görüntüleyebilirsiniz; kontrol kaydı için yönetici görevlendirmesi gerekir."));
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
 '<form id="field-form" class="card">'+questions.map(q=>{
  const required=q.required?' <span class="required">*</span>':"";
  if(q.type==="yesno")return '<fieldset class="question-field"><legend>'+q.number+'. '+esc(q.label)+required+'</legend><div class="answer-actions"><label><input type="radio" name="answer-'+q.id+'" value="yes" '+(q.required?"required":"")+'> Evet</label><label><input type="radio" name="answer-'+q.id+'" value="no"> Hayır</label></div></fieldset>';
  if(q.type==="text")return '<label class="field question-field"><span>'+q.number+'. '+esc(q.label)+required+'</span><textarea name="answer-'+q.id+'" rows="3" '+(q.required?"required":"")+'></textarea></label>';
  if(q.type==="photo")return '<label class="field question-field"><span>'+q.number+'. '+esc(q.label)+required+'</span><input type="file" accept="image/*" capture="environment" data-form-photo="'+q.id+'" '+(q.required?"required":"")+'><small class="muted">Fotoğrafa tarih, saat, koordinat ve GPS hata payı damgalanır.</small><div class="photo-preview" data-photo-preview="'+q.id+'"></div></label>';
  return "";
 }).join("")+
 '<div class="form-score-note">Uygunsuz cevaplar otomatik sorun kaydı oluşturur. Puan soru ağırlıklarına göre hesaplanır.</div><button class="button primary full" type="submit">Formu kaydet ve gönder</button></form>';
}
function staffIssuesView(){
 const issues=state.issues.filter(i=>i.assigneeId===state.staffId);
 return pageHeading("SAHA PERSONELİ","Sorunlar","Sorumluluğuna atanmış uygunsuzluklar.")+
 (issues.length?issues.map(i=>'<section class="card"><span class="tag red">'+esc(i.status)+'</span><h2>'+esc(i.title)+'</h2><p class="subtitle">'+esc(i.description||"")+'</p></section>').join(""):emptyState("Açık sorun bulunmuyor","Sana atanmış uygunsuzluklar burada listelenir."));
}
function accountView(role){
 const user=state.user||{displayName:role==="admin"?"Demo Yönetici":"Demo Saha Personeli",phone:""};
 return pageHeading(role==="admin"?"YÖNETİCİ":"SAHA PERSONELİ","Hesabım","Demo oturumu")+
 '<section class="card"><div class="eyebrow">OTURUM BİLGİLERİ</div><h2>'+esc(user.displayName)+'</h2><p class="subtitle">'+esc(role==="admin"?"Yönetici":"Saha Personeli")+'</p><span class="tag amber">DEMO HESAP</span></section>'+
 (role==="admin"?'<div class="nav-grid"><button class="nav-card" data-admin-sub="team" type="button"><strong>♙ Ekip</strong><small>Personel görev durumu</small></button><button class="nav-card" data-admin-sub="analytics" type="button"><strong>▥ Analitik</strong><small>Hesaplanan performans göstergeleri</small></button><button class="nav-card" data-admin-sub="definitions" type="button"><strong>⚙ Tanımlar</strong><small>Form, rota ve görev oluşturma</small></button></div>':"")+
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
 if(state.tab==="definitions")return adminDefinitionsView();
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
 const open=state.issues.filter(x=>x.status!=="Doğrulandı").sort((a,b)=>new Date(a.dueAt||0)-new Date(b.dueAt||0));
 return pageHeading("YÖNETİCİ","Sorunlar",open.length+" açık kayıt")+
 (open.length?open.map(i=>'<button class="card issue-card" data-open-issue="'+i.id+'" type="button"><div class="task-top"><span class="tag '+(i.dueAt&&new Date(i.dueAt)<new Date()?"red":"amber")+'">'+esc(displayIssueStatus(i))+'</span><span class="tag">'+esc(i.priority||"Orta")+'</span></div><h2>'+esc(i.title)+'</h2><p class="subtitle">'+esc(i.description||"")+'</p><small>'+esc(i.assigneeId?state.users?.find(u=>u.id===i.assigneeId)?.displayName||"Atanan kişi":"Atanmamış")+' · Termin '+(i.dueAt?localDate(i.dueAt):"Tanımsız")+'</small></button>').join(""):emptyState("Açık sorun yok","Form tetikleyicileriyle açılan uygunsuzluklar burada görünür."));
}
function adminIssueDetailView(id){
 const issue=state.issues.find(x=>x.id===id);if(!issue){state.selectedIssueId=null;return emptyState("Sorun bulunamadı","Kayıt artık mevcut değil.");}
 const staff=(state.users||[]).filter(u=>u.role==="staff"&&u.active!==false);
 const media=(issue.evidenceIds||[]).map(id=>state.media?.find(m=>m.id===id)).filter(Boolean);
 const photos=media.map(m=>'<img class="evidence-photo" src="'+URL.createObjectURL(m.blob)+'" alt="Sorun çözüm kanıtı">').join("");
 const due=issue.dueAt?localDate(issue.dueAt)+" · "+localTime(issue.dueAt):"Termin tanımlanmadı";
 return '<button class="text-button" data-issues-back type="button">← Sorun listesi</button>'+pageHeading("YÖNETİCİ · SORUN DETAYI",esc(issue.title),esc(issue.sourceSiteName||issue.formTitle||"Form kaydı")+' · '+esc(state.barracks.find(b=>b.id===issue.barracksId)?.name||"Bina tanımsız"))+
 '<section class="card"><div class="task-top"><span class="tag '+(issue.status==="Doğrulandı"?"green":issue.dueAt&&new Date(issue.dueAt)<new Date()?"red":"amber")+'">'+esc(displayIssueStatus(issue))+'</span><span class="tag">'+esc(issue.priority||"Orta")+'</span></div>'+
 '<p>'+esc(issue.description||"Tetikleyen cevap: "+issue.triggerAnswer)+'</p><div class="detail-grid"><div><small>KAYNAK SORU</small><strong>'+esc(issue.title)+'</strong></div><div><small>TETİKLEYEN CEVAP</small><strong>'+esc(issue.triggerAnswer==="yes"?"Evet":issue.triggerAnswer==="no"?"Hayır":issue.triggerAnswer||"—")+'</strong></div><div><small>TERMİN</small><strong>'+due+'</strong></div><div><small>KAYNAK KAYIT</small><strong>'+esc(issue.recordId||"—")+'</strong></div></div>'+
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
 const stats=calculateAnalytics({records:state.records,issues:state.issues,formId:state.analyticsFormId||"all",days:state.analyticsDays||30,now:Date.now()});
 const score=stats.averageScore===null?"—":stats.averageScore.toFixed(1),pass=stats.passRate===null?"—":stats.passRate.toFixed(1)+"%",close=stats.averageCloseHours===null?"—":stats.averageCloseHours.toFixed(1)+" sa",delay=stats.delayRate===null?"—":stats.delayRate.toFixed(1)+"%";
 const trend=stats.dailyTrend.map(day=>'<div class="analytics-day" title="'+day.date+' · '+(day.score===null?"Kayıt yok":day.score.toFixed(1))+'"><div class="analytics-day-bar" style="height:'+Math.max(2,day.score||0)+'%"></div><small>'+day.label+'</small></div>').join("");
 const maxCause=Math.max(1,...stats.rootCauses.map(x=>x.count));
 const causes=stats.rootCauses.map(item=>'<div class="analytics-cause"><div class="task-top"><strong>'+esc(item.label)+'</strong><span>'+item.count+'</span></div><div class="progress-track"><div class="progress-fill" style="width:'+(item.count/maxCause*100)+'%"></div></div></div>').join("");
 return '<button class="text-button" data-admin-sub-back type="button">← Hesabım</button>'+pageHeading("YÖNETİCİ · HESABIM","Analitik","Form ve dönem filtrelerine göre hesaplanan sonuçlar.")+
 '<section class="card"><div class="grid-two"><label class="field"><span>Form</span><select id="analytics-form"><option value="all" '+(state.analyticsFormId==="all"?"selected":"")+'>Tüm formlar</option>'+state.forms.map(form=>'<option value="'+form.id+'" '+(state.analyticsFormId===form.id?"selected":"")+'>'+esc(form.title)+'</option>').join("")+'</select></label><label class="field"><span>Dönem</span><select id="analytics-period"><option value="7" '+(String(state.analyticsDays)==="7"?"selected":"")+'>Son 7 gün</option><option value="30" '+(String(state.analyticsDays)==="30"?"selected":"")+'>Son 30 gün</option><option value="90" '+(String(state.analyticsDays)==="90"?"selected":"")+'>Son 90 gün</option><option value="all" '+(String(state.analyticsDays)==="all"?"selected":"")+'>Tüm zamanlar</option></select></label></div><p class="footer-note">'+stats.recordCount+' form kaydı · '+stats.issueCount+' sorun · '+stats.closedCount+' kapanmış sorun · '+stats.overdueCount+' gecikmiş sorun</p></section>'+
 '<div class="analytics-kpis"><div class="stat"><strong>'+score+'</strong><span>Ortalama skor</span></div><div class="stat"><strong>'+pass+'</strong><span>Geçme oranı</span></div><div class="stat"><strong>'+close+'</strong><span>Ort. kapatma süresi</span></div><div class="stat"><strong>'+delay+'</strong><span>Gecikme oranı</span></div></div>'+
 '<section class="card"><div class="task-top"><h2>Günlük skor eğilimi</h2><span class="tag">'+stats.dailyTrend.length+' GÜN</span></div>'+(stats.recordCount?'<div class="analytics-trend">'+trend+'</div>':'<p class="subtitle">Seçilen filtrede skor kaydı bulunmuyor.</p>')+'</section>'+
 '<section class="card"><h2>Kök neden dağılımı</h2>'+(causes||'<p class="subtitle">Seçilen filtrede uygunsuzluk kaydı bulunmuyor.</p>')+'</section>';
}
function latestFormVersion(formId){
 return state.formVersions.filter(version=>version.formId===formId).sort((a,b)=>b.version-a.version)[0]||null;
}
function definitionQuestionRow(question,index){
 return '<div class="definition-question" data-definition-question><div class="task-top"><strong>Soru '+(index+1)+'</strong><button class="text-button" data-remove-definition-question="'+index+'" type="button">Sil</button></div><label class="field"><span>Soru metni</span><input data-question-label maxlength="240" required value="'+esc(question.label||"")+'" placeholder="Örn. Cihaz çalışıyor mu?"></label><div class="grid-two"><label class="field"><span>Tür</span><select data-question-type><option value="yesno" '+(question.type==="yesno"?"selected":"")+'>Evet / Hayır</option><option value="text" '+(question.type==="text"?"selected":"")+'>Metin</option><option value="photo" '+(question.type==="photo"?"selected":"")+'>Fotoğraf</option></select></label><label class="field"><span>Ağırlık</span><input data-question-weight type="number" min="0" max="100" step="1" value="'+Number(question.weight??10)+'"></label></div><div class="grid-two"><label class="check-field"><input data-question-required type="checkbox" '+(question.required!==false?"checked":"")+'> Zorunlu soru</label><label class="field"><span>Uygunsuz tetikleyici</span><select data-question-trigger><option value="">Yok</option><option value="yes" '+(question.trigger==="yes"?"selected":"")+'>Evet</option><option value="no" '+(question.trigger==="no"?"selected":"")+'>Hayır</option></select></label></div><label class="field"><span>Öncelik</span><select data-question-priority><option value="Düşük" '+(question.priority==="Düşük"?"selected":"")+'>Düşük</option><option value="Orta" '+(!question.priority||question.priority==="Orta"?"selected":"")+'>Orta</option><option value="Yüksek" '+(question.priority==="Yüksek"?"selected":"")+'>Yüksek</option></select></label></div>';
}
function adminDefinitionsView(){
 const tab=state.definitionTab||"forms";
 const tabs='<div class="tab-row"><button class="tab-button '+(tab==="forms"?"active":"")+'" data-definition-tab="forms" type="button">Formlar</button><button class="tab-button '+(tab==="routes"?"active":"")+'" data-definition-tab="routes" type="button">Rotalar</button><button class="tab-button '+(tab==="tasks"?"active":"")+'" data-definition-tab="tasks" type="button">Görevler</button></div>';
 const back='<button class="text-button" data-admin-sub-back type="button">← Hesabım</button>';
 if(tab==="forms"){
  const forms=state.forms.map(form=>{const version=latestFormVersion(form.id);return '<div class="record-row"><div><strong>'+esc(form.title)+'</strong><small>Sürüm '+(version?.version||form.currentVersion||1)+' · '+(version?.questions?.length||0)+' soru · Geçme eşiği '+Number(form.passingScore||0)+'</small></div><button class="text-button" data-edit-form="'+form.id+'" type="button">Düzenle</button></div>'}).join("");
  const editing=state.definitionFormId!==null,form=state.definitionFormId&&state.definitionFormId!=="new"?state.forms.find(x=>x.id===state.definitionFormId):null,questions=state.definitionQuestions||[];
  const editor=editing?'<section class="card"><h2>'+(form?"Formu düzenle · yeni sürüm":"Yeni form oluştur")+'</h2><form id="definition-form-editor"><label class="field"><span>Form adı</span><input name="title" required maxlength="120" value="'+esc(form?.title||"")+'"></label><label class="field"><span>Geçme eşiği (0–100)</span><input name="passingScore" type="number" min="0" max="100" step="1" required value="'+Number(form?.passingScore??80)+'"></label><div id="definition-question-list">'+questions.map(definitionQuestionRow).join("")+'</div><button class="button secondary full" data-add-definition-question type="button">＋ Soru ekle</button><button class="button primary full" type="submit">Form sürümünü kaydet</button><button class="text-button full" data-cancel-definition-editor type="button">İptal</button></form></section>':"";
  return back+pageHeading("YÖNETİCİ · TANIMLAR","Form tanımları","Soru, ağırlık, zorunluluk ve uygunsuzluk tetikleyicileri.")+tabs+'<section class="card"><div class="task-top"><h2>Formlar</h2><button class="button primary" data-new-definition-form type="button">＋ Yeni form</button></div>'+(forms||'<p class="subtitle">Henüz form tanımı yok.</p>')+'</section>'+editor;
 }
 if(tab==="routes"){
  const editing=state.definitionRouteId!==null,route=state.definitionRouteId&&state.definitionRouteId!=="new"?state.routes.find(x=>x.id===state.definitionRouteId):null;
  const barracksId=route?.barracksId||state.definitionRouteBarracksId||state.barracks[0]?.id||"";
  const points=state.points.filter(point=>point.barracksId===barracksId&&point.active!==false);
  const routeList=state.routes.map(item=>'<div class="record-row"><div><strong>'+esc(item.name)+'</strong><small>'+esc(state.barracks.find(b=>b.id===item.barracksId)?.name||"Kışla")+' · '+(item.pointIds||[]).length+' kontrol noktası</small></div><button class="text-button" data-edit-route="'+item.id+'" type="button">Düzenle</button></div>').join("");
  const editor=editing?'<section class="card"><h2>'+(route?"Rotayı düzenle":"Yeni rota oluştur")+'</h2><form id="definition-route-editor"><label class="field"><span>Rota adı</span><input name="name" required maxlength="120" value="'+esc(route?.name||"")+'"></label><label class="field"><span>Kışla</span><select name="barracksId" id="definition-route-barracks">'+state.barracks.map(b=>'<option value="'+b.id+'" '+(b.id===barracksId?"selected":"")+'>'+esc(b.name)+'</option>').join("")+'</select></label><label class="field"><span>Kontrol noktaları (çoklu seçim)</span><select id="definition-route-points" multiple size="6">'+points.map(point=>'<option value="'+point.id+'" '+((route?.pointIds||[]).includes(point.id)?"selected":"")+'>'+esc(point.code+' · '+point.name+' · '+(point.zone==="inner"?"İç":"Dış"))+'</option>').join("")+'</select></label><p class="footer-note">Bir rota en az bir kontrol noktasından oluşmalıdır. Seçilen noktaların sırası listede göründüğü şekilde kaydedilir.</p><button class="button primary full" type="submit">Rotayı kaydet</button><button class="text-button full" data-cancel-definition-editor type="button">İptal</button></form></section>':"";
  return back+pageHeading("YÖNETİCİ · TANIMLAR","Rota tanımları","Kışla ve kontrol noktası sırasına göre devriye rotası oluşturun.")+tabs+'<section class="card"><div class="task-top"><h2>Rotalar</h2><button class="button primary" data-new-definition-route type="button">＋ Yeni rota</button></div>'+(routeList||'<p class="subtitle">Henüz rota tanımı yok.</p>')+'</section>'+editor;
 }
 const editing=state.definitionTaskId!==null,task=state.definitionTaskId&&state.definitionTaskId!=="new"?state.tasks.find(x=>x.id===state.definitionTaskId):null;
 const routes=state.routes.filter(route=>route.active!==false),staff=state.users.filter(user=>user.role==="staff"&&user.active!==false);
 const taskList=state.tasks.filter(x=>x.kind==="patrol").slice().sort((a,b)=>a.startsAt.localeCompare(b.startsAt)).slice(0,30).map(item=>'<div class="record-row"><div><strong>'+esc(item.title)+'</strong><small>'+esc(state.users.find(u=>u.id===item.assignedTo)?.displayName||"Personel")+' · '+localDate(item.startsAt)+' · '+localTime(item.startsAt)+'–'+localTime(item.dueAt)+'</small></div><button class="text-button" data-edit-definition-task="'+item.id+'" type="button">Düzenle</button></div>').join("");
 const editor=editing?'<section class="card"><h2>'+(task?"Görevi düzenle":"Yeni görev oluştur")+'</h2><form id="definition-task-editor"><label class="field"><span>Görev adı</span><input name="title" required maxlength="120" value="'+esc(task?.title||"Devriye görevi")+'"></label><label class="field"><span>Personel</span><select name="assignedTo" required>'+staff.map(user=>'<option value="'+user.id+'" '+(user.id===(task?.assignedTo||staff[0]?.id)?"selected":"")+'>'+esc(user.displayName)+'</option>').join("")+'</select></label><label class="field"><span>Rota</span><select name="routeId" required>'+routes.map(item=>'<option value="'+item.id+'" '+(item.id===(task?.routeId||routes[0]?.id)?"selected":"")+'>'+esc(item.name)+'</option>').join("")+'</select></label><div class="grid-two"><label class="field"><span>Tarih</span><input name="date" type="date" required value="'+esc(task?.startsAt?.slice(0,10)||new Date(Date.now()+86400000).toISOString().slice(0,10))+'"></label><label class="field"><span>Başlangıç</span><input name="startTime" type="time" required value="'+esc(task?new Date(task.startsAt).toTimeString().slice(0,5):"08:00")+'"></label></div><div class="grid-two"><label class="field"><span>Bitiş</span><input name="endTime" type="time" required value="'+esc(task?new Date(task.dueAt).toTimeString().slice(0,5):"09:00")+'"></label><label class="field"><span>Tekrar</span><select name="repeat"><option value="none" '+(!task?.recurrenceType||task.recurrenceType==="none"?"selected":"")+'>Yok</option><option value="daily" '+(task?.recurrenceType==="daily"?"selected":"")+'>Her gün</option><option value="weekly" '+(task?.recurrenceType==="weekly"?"selected":"")+'>Her hafta</option><option value="monthly" '+(task?.recurrenceType==="monthly"?"selected":"")+'>Her ay</option></select></label></div><label class="field"><span>Tekrar bitiş tarihi</span><input name="repeatUntil" type="date" value="'+esc(task?.recurrenceUntil||"")+'"></label><label class="field"><span>Görev notu</span><textarea name="note" rows="2">'+esc(task?.note||"")+'</textarea></label><label class="check-field"><input name="quick" type="checkbox" '+(task?.quick?"checked":"")+'> Hızlı görev</label><button class="button primary full" type="submit">Görevi kaydet</button><button class="text-button full" data-cancel-definition-editor type="button">İptal</button></form></section>':"";
 return back+pageHeading("YÖNETİCİ · TANIMLAR","Görev tanımları","Personel, rota, tekrar ve zaman penceresi atayın.")+tabs+'<section class="card"><div class="task-top"><h2>Görevler</h2><button class="button primary" data-new-definition-task type="button">＋ Yeni görev</button></div>'+(taskList||'<p class="subtitle">Henüz görev tanımı yok.</p>')+'</section>'+editor;
}
function upsertWatchScheduleForTask(task,route){
 const sites=state.watchSites.filter(site=>site.barracksId===task.barracksId&&site.active!==false&&(!route?.zone||route.zone==="all"||site.zone===route.zone)).map(site=>site.id);
 return db.put("watchSchedules",{id:"watch-schedule-"+task.id,userId:task.assignedTo,barracksId:task.barracksId,siteIds:sites,startsAt:task.startsAt,endsAt:task.dueAt,taskId:task.id,routeId:task.routeId,status:"active",createdAt:task.createdAt||task.startsAt});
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
 const mapMarkup='<section class="card watch-map-card"><div class="task-top"><h2>'+esc(b.name)+' · Nöbet Yerleri</h2><span class="tag amber">'+sites.length+' NOKTA</span></div><div class="map-frame admin-map" id="watch-map-frame" data-watch-map-frame="map"><img id="watch-map-img" class="watch-base-map" src="'+esc(watchMapSource(b.id))+'" alt="'+esc(b.name)+' varsayılan haritası">'+sites.map(marker).join("")+'</div><div class="grid-two watch-add-actions"><button class="button primary" id="watch-add-inner" type="button">＋ İç nöbet yeri ekle</button><button class="button secondary" id="watch-add-outer" type="button">＋ Dış nöbet yeri ekle</button></div><p class="footer-note">'+(state.watchAddPoint?(state.watchAddZone==="inner"?"İç":"Dış")+" nöbet yeri eklemek için haritada konum seçin.":"Harita üzerinde birden fazla iç ve dış nöbet noktası oluşturabilirsiniz. İşaretleri sürükleyerek taşıyın.")+' Harita PNG dosyası kışlaya atanmıştır; kuşak PNG dosyaları yalnız işaret simgesidir.</p></section>';
 return pageHeading("YÖNETİCİ","Nöbet Sistemi","Üç kışlanın varsayılan haritasında iç ve dış nöbet yerlerini tanımlayın.")+'<button class="text-button" data-watch-back type="button">← Ana Sayfa</button>'+
 '<label class="field"><span>Kışla seç</span><select id="watch-barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 mapMarkup+
 '<section class="card"><h2>Nöbet yerleri</h2>'+(sites.length?'<div class="point-list">'+sites.map(p=>'<div class="point-item"><span class="point-bullet">'+(p.zone==="inner"?"İ":"D")+'</span><div class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · '+(p.zone==="inner"?"İç nöbet yeri":"Dış nöbet yeri")+' · '+esc(p.mgrs||"MGRS tanımsız")+'</small>'+(p.gpsLatitude!=null&&p.gpsLongitude!=null?'<small>GPS: '+Number(p.gpsLatitude).toFixed(6)+', '+Number(p.gpsLongitude).toFixed(6)+'</small>':'<small>GPS koordinatı girilmedi</small>')+'<div class="point-actions"><button class="text-button" data-edit-watch-name="'+p.id+'" type="button">Adı düzenle</button><button class="text-button" data-edit-watch-mgrs="'+p.id+'" type="button">MGRS düzenle</button><button class="text-button" data-edit-watch-gps="'+p.id+'" type="button">GPS düzenle</button><button class="text-button" data-delete-watch-site="'+p.id+'" type="button">Sil</button></div></div></div>').join("")+'</div>':emptyState("Nöbet yeri tanımlı değil","İç veya dış nöbet yeri ekleyerek haritada konum seçin."))+'</section>'+
 '<section class="card"><div class="task-top"><h2>Aylık devriye planı</h2><span class="tag">'+monthlyTasks.length+' GÖREV</span></div><label class="field"><span>Ay</span><input id="monthly-month" type="month" value="'+esc(month)+'"></label><form id="monthly-patrol-form"><input type="hidden" name="taskId" value="'+esc(editing?.id||"")+'"><label class="field"><span>Personel</span><select name="assignedTo" required>'+staff.map(u=>'<option value="'+u.id+'" '+(u.id===(editing?.assignedTo||staff[0]?.id)?"selected":"")+'>'+esc(u.displayName)+'</option>').join("")+'</select></label><input type="hidden" name="barracksId" value="'+b.id+'"><label class="field"><span>Devriye rotası</span><select name="routeId" required>'+routes.map(r=>'<option value="'+r.id+'" '+(r.id===(editing?.routeId||routes[0]?.id)?"selected":"")+'>'+esc(r.name)+'</option>').join("")+'</select></label><div class="grid-two"><label class="field"><span>Tarih</span><input name="date" type="date" required value="'+esc(editing?.startsAt?.slice(0,10)||new Date().toISOString().slice(0,10))+'"></label><label class="field"><span>Başlangıç saati</span><input name="startTime" type="time" required value="'+esc(editing?new Date(editing.startsAt).toTimeString().slice(0,5):"08:00")+'"></label></div><label class="field"><span>Bitiş saati</span><input name="endTime" type="time" required value="'+esc(editing?new Date(editing.dueAt).toTimeString().slice(0,5):"09:00")+'"></label><label class="field"><span>Görev notu</span><textarea name="note" rows="2">'+esc(editing?.note||"Aylık devriye görevi.")+'</textarea></label><button class="button primary full" type="submit">'+(editing?"Görevi güncelle":"Aylık devriye görevi oluştur")+'</button>'+(editing?'<button class="text-button full" data-cancel-task-edit type="button">Düzenlemeyi iptal et</button>':"")+'</form></section>'+
 '<section class="card"><h2>'+esc(month)+' · Planlanan devriyeler</h2>'+(monthlyTasks.length?monthlyTasks.map(t=>'<div class="record-row"><strong>'+esc(t.title)+'</strong><small>'+esc(state.users.find(u=>u.id===t.assignedTo)?.displayName||"Personel")+' · '+localDate(t.startsAt)+' · '+localTime(t.startsAt)+'–'+localTime(t.dueAt)+'</small><button class="text-button" data-edit-monthly-task="'+t.id+'" type="button">Düzenle</button></div>').join(""):emptyState("Bu ay için devriye planı yok","Yukarıdaki formdan görev oluşturun."))+'</section>';
}
function adminBuildingsView(){
 const b=activeBarracks();
 if(!b)return pageHeading("YÖNETİCİ · BİNALAR","Binalar")+emptyState("Bina tanımlı değil","Demo veri tabanında bina bulunamadı.");
 const points=pointsFor(b.id,state.zone),qrPoint=state.points.find(p=>p.id===state.qrPointId);
 let qrPanel="";
 if(qrPoint){try{qrPanel='<section class="card qr-print" id="qr-print"><div class="eyebrow">KONTROL NOKTASI QR</div><h2>'+esc(qrPoint.name)+'</h2><img id="point-qr" class="point-qr" src="'+pointQrDataUrl(qrPoint)+'" alt="'+esc(qrPoint.name)+' QR kodu"><p class="subtitle">'+esc(qrPoint.code)+' · '+esc(qrPoint.mgrs||"MGRS tanımsız")+'</p><button class="button primary full" data-print-qr type="button">QR kodunu yazdır</button><button class="text-button full" data-close-qr type="button">Kapat</button></section>'}catch(error){qrPanel='<div class="notice">'+esc(error.message)+'</div>'}}
 return pageHeading("YÖNETİCİ · BİNALAR","Harita yönetimi","Kışla haritası üzerinde iç ve dış kontrol noktaları.")+
 '<section class="card"><h2>Binalar</h2><div class="building-list">'+state.buildings.map(x=>'<div class="record-row"><strong>'+esc(x.name)+'</strong><small>'+esc(state.barracks.find(b=>b.id===x.barracksId)?.name||"Kışla")+' · '+esc(x.code)+'</small></div>').join("")+'</div></section><label class="field"><span>Kışla seç</span><select id="barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 '<section class="card"><h2>'+esc(b.name)+' · Genel harita</h2><div class="map-frame main-map"><img src="'+esc(b.map)+'" alt="'+esc(b.name)+' genel haritası"></div></section>'+
 '<div class="tabs"><button class="tab '+(state.zone==="inner"?"active":"")+'" data-zone="inner" type="button">İç Kontrol Noktaları</button><button class="tab '+(state.zone==="outer"?"active":"")+'" data-zone="outer" type="button">Dış Kontrol Noktaları</button></div>'+
 '<section class="card"><h2>'+esc(b.name)+' · Kontrol Noktaları</h2><div class="map-frame admin-map" id="map-frame"><img src="'+esc(b.map||watchMapSource(b.id))+'" alt="'+esc(b.name)+' varsayılan haritası">'+points.map(p=>'<button class="map-marker admin-marker" data-point="'+p.id+'" style="--x:'+p.x+'%;--y:'+p.y+'%" title="'+esc(p.name)+'" type="button">'+esc(p.code.slice(-2))+'</button>').join("")+'</div><button class="button primary full" id="add-point" type="button" '+(operationPending?"disabled":"")+' style="margin-top:13px">'+(state.addPoint?"Haritada yer seçin":"＋ Kontrol noktası oluştur")+'</button><p class="footer-note">Yeni nokta eklemek için haritada yer seçin. Var olan işaretleri sürükleyerek konumlarını düzenleyebilirsiniz.</p></section>'+
 '<div class="points-head"><h2>Kontrol noktaları</h2><span class="tag">'+points.length+' NOKTA</span></div>'+
 (points.length?'<div class="point-list">'+points.map(p=>'<div class="point-item"><span class="point-bullet">'+esc(p.code.slice(-2))+'</span><div class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · '+esc(p.mgrs||"MGRS tanımsız")+'</small><div class="point-actions"><button class="text-button" data-show-qr="'+p.id+'" type="button">QR üret</button><button class="text-button" data-register-nfc="'+p.id+'" type="button">Kart okut/kaydet</button><button class="text-button" data-write-nfc="'+p.id+'" type="button">Karta kod yaz</button><button class="text-button" data-edit-mgrs="'+p.id+'" type="button">MGRS düzenle</button></div></div><button class="icon-button small" data-delete-point="'+p.id+'" type="button" aria-label="'+esc(p.name)+' sil">×</button></div>').join("")+'</div>':emptyState("Bu kuşakta kontrol noktası yok","Haritada konum seçerek ilk noktayı tanımlayın."))+qrPanel;
}
function bindStaff(){
 document.querySelectorAll("[data-start-task]").forEach(button=>button.addEventListener("click",()=>startPatrol(button.dataset.startTask)));
 document.querySelectorAll("[data-open-patrol]").forEach(button=>button.addEventListener("click",()=>{state.tab="patrol";state.patrolView="active";state.incidentMode=null;render()}));
 document.querySelectorAll("#view [data-open-form]").forEach(button=>button.addEventListener("click",()=>{state.tab="forms";state.selectedFormId=button.dataset.openForm;render()}));
 document.querySelectorAll("[data-back-forms]").forEach(button=>button.addEventListener("click",()=>{state.selectedFormId=null;state.pendingPhotos={};render()}));
  document.querySelectorAll("[data-theme-toggle]").forEach(button=>button.addEventListener("click",()=>{state.theme=state.theme==="dark"?"light":"dark";render()}));
 document.querySelectorAll("[data-patrol-view]").forEach(button=>button.addEventListener("click",()=>{state.patrolView=button.dataset.patrolView;state.incidentMode=null;render()}));
 document.querySelectorAll("[data-open-watch-map]").forEach(button=>button.addEventListener("click",()=>{state.watchView=true;state.incidentMode=null;state.watchBarracksId=state.watchSchedules.find(x=>x.userId===state.staffId)?.barracksId||"k1";render()}));
 document.querySelectorAll("[data-close-watch-map]").forEach(button=>button.addEventListener("click",()=>{state.watchView=false;state.watchIssueSiteId=null;stopWatchGps();render()}));
 document.querySelectorAll("[data-watch-zone]").forEach(button=>button.addEventListener("click",()=>{state.watchZone=button.dataset.watchZone;render()}));
 const staffWatchBarracks=$("staff-watch-barracks");if(staffWatchBarracks)staffWatchBarracks.addEventListener("change",()=>{if(!staffAllowedBarracks().some(item=>item.id===staffWatchBarracks.value))return toast("Bu kışla için yetkiniz yok.");state.watchBarracksId=staffWatchBarracks.value;render()});
 document.querySelectorAll("[data-watch-check]").forEach(button=>button.addEventListener("click",()=>checkWatchSite(button.dataset.watchCheck,"Elle kontrol")));
 document.querySelectorAll("[data-watch-issue]").forEach(button=>button.addEventListener("click",()=>{state.watchIssueSiteId=button.dataset.watchIssue;render()}));
 document.querySelectorAll("[data-cancel-watch-issue]").forEach(button=>button.addEventListener("click",()=>{state.watchIssueSiteId=null;render()}));
 document.querySelectorAll("[data-save-watch-issue]").forEach(button=>button.addEventListener("click",saveWatchIssue));
 const watchPhoto=$("watch-issue-photo");if(watchPhoto)watchPhoto.addEventListener("change",()=>{state.watchIssuePhoto=watchPhoto.files?.[0]||null});
 if(state.watchView)startWatchGps();else stopWatchGps();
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
function getCurrentPosition(){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(new Error("Bu cihaz konum hizmeti sunmuyor."));
  navigator.geolocation.getCurrentPosition(
   position=>resolve({latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy,timestamp:position.timestamp}),
   error=>reject(new Error(error.code===1?"Konum izni reddedildi. Tarayıcı ayarlarından konum izni verin.":error.code===2?"Konum alınamadı. GPS sinyalini kontrol edin.":"Konum isteği zaman aşımına uğradı.")),
   {enableHighAccuracy:true,timeout:15000,maximumAge:0}
  );
 });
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
  let position=null;try{position=await getCurrentPosition()}catch(error){toast("Fotoğraf konumu eklenemedi: "+error.message)}
  const blob=await stampPhoto(file,position),id=crypto.randomUUID(),createdAt=new Date().toISOString();
  await db.put("media",{id,ownerId:state.staffId,createdAt,blob,type:"image/jpeg",name:file.name,metadata:position||null});
  state.pendingPhotos[questionId]=id;
  const preview=document.querySelector('[data-photo-preview="'+questionId+'"]');
  if(preview){const url=URL.createObjectURL(blob);preview.innerHTML='<img alt="Damgalanmış fotoğraf önizlemesi" src="'+url+'">'}
  toast("Fotoğraf damgalandı ve cihazda saklandı.");
 }catch(error){toast("Fotoğraf işlenemedi: "+error.message)}
}
async function submitFieldForm(){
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
 const issues=triggered.map(question=>({
  id:crypto.randomUUID(),title:question.label,
  description:"Tetikleyen cevap: "+(answers[question.id]==="yes"?"Evet":"Hayır"),
  status:"Açık",priority:"Orta",assigneeId:"",createdAt,dueAt:new Date(Date.now()+24*3600000).toISOString(),
  formId:form.id,formTitle:form.title,formVersion:version.version,
  sourceQuestionId:question.id,sourceQuestionLabel:question.label,triggerAnswer:answers[question.id],
  barracksId:formTask?.barracksId||"",recordId,sourceRecordId:recordId
 }));
 const record={
  id:recordId,formId:form.id,formTitle:form.title,formVersion:version.version,
  createdBy:state.staffId,createdByName:state.user?.displayName||"Demo Personel",
  createdAt,answers,questions:version.questions.map(q=>({...q})),
  score,passed:score===null?null:score>=Number(form.passingScore||0),
  passingScore:version.passingScore??form.passingScore,photoIds:Object.values(state.pendingPhotos),demo:true
 };
 try{
  const event={id:crypto.randomUUID(),actorId:state.staffId,type:"form.record.created",recordId,occurredAt:createdAt,issueCount:issues.length};
  const completedTask=formTask?{...formTask,status:"completed",completedAt:createdAt}:null;
  await db.saveFormSubmission(record,issues,event,completedTask);
  state.pendingPhotos={};state.selectedFormId=null;await refresh();render();
  toast(issues.length?issues.length+" uygunsuzluk kaydı açıldı. Form puanı: "+(score===null?"—":score):"Form kaydedildi. Puan: "+(score===null?"—":score));
 }catch(error){toast("Form kaydedilemedi: "+error.message)}
}
async function checkWatchSite(siteId,method="Elle kontrol",position=null){
 const site=state.watchSites.find(x=>x.id===siteId&&x.active!==false);
 if(!site)return toast("Nöbet yeri bulunamadı.");
 if(!site.mgrs)return toast("Bu nöbet yeri için yönetici MGRS hedef karesi tanımlamalı.");
 if(state.watchCheckPending[site.id])return toast("Bu nöbet yeri için kontrol işlemi zaten sürüyor.");
 state.watchCheckPending[site.id]=true;
 try{
  const schedule=activeWatchSchedule(state.staffId,site.barracksId);
  if(!schedule||!schedule.siteIds?.includes(site.id))return toast("Bu nöbet yeri için etkin görevlendirmeniz bulunmuyor.");
  const today=new Date().toDateString();
  if(state.watchLogs.some(x=>x.siteId===site.id&&x.userId===state.staffId&&new Date(x.checkedAt).toDateString()===today))return toast("Bu nöbet yeri bugün zaten kontrol edilmiş.");
  let checkedBy=method;
  if(method!=="Elle onay"&&method!=="GPS otomatik"){
   try{position=position||await getCurrentPosition()}catch(error){state.watchGpsError=error.message;render();return toast(error.message)}
   const assessment=assessGpsForGrid(site.mgrs,position,10);
   if(!assessment.accepted){
    if(!assessment.requiresManual)return toast(assessment.reason);
    if(!window.confirm(assessment.reason+"\n\nBu noktada bulunduğunuzu elle teyit ediyor musunuz?"))return;
    checkedBy="Elle onay";
   }else checkedBy="GPS doğrulandı";
  }else if(method==="GPS otomatik"){
   const assessment=assessGpsForGrid(site.mgrs,position,10);
   if(!assessment.accepted){
    if(!assessment.requiresManual)return;
    if(state.watchManualPromptedSite===site.id)return;
    state.watchManualPromptedSite=site.id;
    if(!window.confirm(assessment.reason+"\n\nBu noktada bulunduğunuzu elle teyit ediyor musunuz?"))return;
    checkedBy="Elle onay";
   }
  }
  const checkedAt=new Date().toISOString();
  const log={id:crypto.randomUUID(),siteId:site.id,siteName:site.name,userId:state.staffId,userName:state.user?.displayName||"Demo Personel",barracksId:site.barracksId,zone:site.zone,scheduleId:schedule.id,checkedAt,method:checkedBy,latitude:position?.latitude??null,longitude:position?.longitude??null,accuracy:position?.accuracy??null,mgrs:position?positionToMgrs10m(position.longitude,position.latitude):null};
  try{await db.put("watchLogs",log);await refresh();render();toast("Nöbet yeri kontrolü kaydedildi · "+checkedBy)}
  catch(error){toast("Kontrol kaydedilemedi: "+error.message)}
 }finally{delete state.watchCheckPending[site.id]}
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
  const current={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy,timestamp:position.timestamp};
  state.gps=current;state.watchGpsError=null;
  const schedule=activeWatchSchedule(state.staffId,state.watchBarracksId);
  if(schedule&&!state.watchAutoCheckBusy){
   const sites=state.watchSites.filter(site=>site.barracksId===schedule.barracksId&&schedule.siteIds?.includes(site.id)&&site.active!==false);
   for(const site of sites){
    if(state.watchLogs.some(log=>log.siteId===site.id&&log.userId===state.staffId&&new Date(log.checkedAt).toDateString()===new Date().toDateString()))continue;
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
 if(operationPending)return;
 const task=state.tasks.find(t=>t.id===taskId&&t.assignedTo===state.staffId);
 if(!task||task.kind!=="patrol")return toast("Başlatılabilecek devriye görevi bulunamadı.");
 if(activePatrol(state.staffId))return toast("Zaten aktif bir devriyen bulunuyor.");
 const windowStatus=taskWindowStatus(task);
 if(windowStatus==="upcoming")return toast("Görev başlangıç saati henüz gelmedi.");
 if(windowStatus==="missed"){await db.put("tasks",{...task,status:"missed",missedAt:new Date().toISOString()});await refresh();render();return toast("Görev zaman penceresi sona erdi. Görev kaçırıldı olarak işaretlendi.");}
 const route=state.routes.find(r=>r.id===task.routeId);
 if(!route)return toast("Göreve bağlı rota bulunamadı.");
 const ids=route.pointIds||[];
 if(!ids.length||ids.some(id=>!state.points.some(p=>p.id===id)))return toast("Rota kontrol noktaları eksik.");
 operationPending=true;
 try{
  const patrol={id:crypto.randomUUID(),userId:state.staffId,taskId:task.id,routeId:route.id,routeName:route.name,barracksId:task.barracksId,pointIds:ids,checks:{},status:"active",startedAt:new Date().toISOString()};
  await db.put("patrols",patrol);
  await db.put("tasks",{...task,status:"in_progress"});
  await db.put("events",{id:crypto.randomUUID(),actorId:state.staffId,type:"patrol.started",occurredAt:patrol.startedAt,patrolId:patrol.id});
  await refresh();state.tab="patrol";state.patrolView="active";render();toast("Devriye kaydı oluşturuldu.");
 }catch(error){toast("Devriye başlatılamadı: "+error.message)}
 finally{operationPending=false}
}
function bindAdmin(){
 document.querySelectorAll("[data-tab-go]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tabGo;render()}));
 document.querySelectorAll("[data-admin-sub]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.adminSub;render()}));
 const select=$("barracks-select");if(select)select.addEventListener("change",()=>{state.barracksId=select.value;state.addPoint=false;render()});
 document.querySelectorAll("[data-zone]").forEach(button=>button.addEventListener("click",()=>{state.zone=button.dataset.zone;state.addPoint=false;render()}));
 const add=$("add-point");if(add)add.addEventListener("click",()=>{state.addPoint=!state.addPoint;render();toast(state.addPoint?"Haritada nöbet yeri konumunu seçin.":"Nokta ekleme iptal edildi.")});
 const frame=$("map-frame");
 if(frame){
  frame.addEventListener("click",async event=>{
   if(!state.addPoint||event.target.closest("[data-point]"))return;
   const image=frame.querySelector("img");
   const rect=image.getBoundingClientRect();
   const x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));
   const y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
   const current=pointsFor(state.barracksId,state.zone);
   const name=window.prompt("Kontrol noktası adı:");
   if(name===null)return;
   const prefix=state.zone==="inner"?"IC":"DK";
   const code=window.prompt("Kontrol noktası kodu:",prefix+"-"+String(current.length+1).padStart(2,"0"));
   if(code===null)return;
   const mgrs=window.prompt("MGRS koordinatı (10 m hassasiyet):","35 SMD 2344-2946");
   if(mgrs===null)return;
   try{parseMgrs10m(mgrs)}catch(error){return toast(error.message)}
   if(!name.trim()||!code.trim())return toast("Ad ve kod boş bırakılamaz.");
   if(state.points.some(p=>p.barracksId===state.barracksId&&p.code.toLocaleLowerCase("tr-TR")===code.trim().toLocaleLowerCase("tr-TR")))return toast("Bu kontrol noktası kodu zaten kullanılıyor.");
   if(operationPending)return;
   operationPending=true;
   try{
    await db.put("points",{id:crypto.randomUUID(),barracksId:state.barracksId,zone:state.zone,name:name.trim(),code:code.trim(),x,y,mgrs:parseMgrs10m(mgrs).canonical,nfcTagId:"",qrToken:"DEMO-"+code.trim(),active:true,order:current.length+1});
    state.addPoint=false;await refresh();render();toast("Kontrol noktası kaydedildi.");
   }catch(error){toast("Nokta kaydedilemedi: "+error.message)}
   finally{operationPending=false}
  });
  frame.querySelectorAll("[data-point]").forEach(pin=>{
   let dragging=false;
   pin.addEventListener("pointerdown",event=>{event.preventDefault();dragging=true;pin.setPointerCapture(event.pointerId)});
   pin.addEventListener("pointermove",event=>{
    if(!dragging)return;
    const image=frame.querySelector("img"),rect=image.getBoundingClientRect();
    pin.dataset.x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));
    pin.dataset.y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
    pin.style.setProperty("--x",pin.dataset.x+"%");pin.style.setProperty("--y",pin.dataset.y+"%");
   });
   const finish=async()=>{
    if(!dragging)return;dragging=false;
    const point=state.points.find(p=>p.id===pin.dataset.point);if(!point)return;
    const old={x:point.x,y:point.y};point.x=Number(pin.dataset.x??point.x);point.y=Number(pin.dataset.y??point.y);
    try{await db.put("points",point);await refresh();render();toast("Nöbet yeri konumu kaydedildi.")}
    catch(error){point.x=old.x;point.y=old.y;toast("Konum kaydedilemedi: "+error.message)}
   };
   pin.addEventListener("pointerup",finish);pin.addEventListener("pointercancel",finish);
  });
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
   const mgrs=window.prompt("MGRS koordinatı (10 m hassasiyet):","");if(mgrs===null)return;
   try{parseMgrs10m(mgrs)}catch(error){return toast(error.message)}
   const latitudeText=window.prompt("GPS enlem (ondalık derece, isteğe bağlı):","");if(latitudeText===null)return;
   const longitudeText=window.prompt("GPS boylam (ondalık derece, isteğe bağlı):","");if(longitudeText===null)return;
   const gpsLatitude=latitudeText.trim()===""?null:Number(latitudeText),gpsLongitude=longitudeText.trim()===""?null:Number(longitudeText);
   if((gpsLatitude===null)!==(gpsLongitude===null)||gpsLatitude!==null&&(!Number.isFinite(gpsLatitude)||gpsLatitude< -90||gpsLatitude>90||!Number.isFinite(gpsLongitude)||gpsLongitude< -180||gpsLongitude>180))return toast("GPS enlem ve boylam geçerli, birlikte girilmelidir.");
   if(!name.trim()||!code.trim())return toast("Ad ve kod boş bırakılamaz.");
   if(current.some(p=>p.code.toLocaleLowerCase("tr-TR")===code.trim().toLocaleLowerCase("tr-TR")))return toast("Bu nöbet yeri kodu zaten kullanılıyor.");
   try{
    await db.put("watchSites",{id:crypto.randomUUID(),barracksId:state.watchBarracksId,zone,name:name.trim(),code:code.trim(),x,y,mgrs:parseMgrs10m(mgrs).canonical,gpsLatitude,gpsLongitude,active:true,order:zoneSites.length+1});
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
$("role-switch").addEventListener("click",()=>{state.role=null;state.tab="today";state.selectedFormId=null;render()});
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
init();
