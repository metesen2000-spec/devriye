import {DevriyeDB,seedDemo} from "./db.js";
import {DevriyeRepository} from "./repository.js";
import {
 normalizeMgrs,validateMgrsPosition,normalizeVerificationToken,calculateWeightedScore,
 validateFormAnswers,triggerQuestions,isNdefSupported
} from "./field-rules.js";
import {
 getPosition,createStampedPhoto,makeQrSvg,makeQrDeepLink,scanQrCamera,
 writeNfcToken,readNfcToken,stopQrCamera
} from "./field-services.js";

const $=id=>document.getElementById(id);
const db=new DevriyeDB();
const state={
 role:null,tab:"today",staffId:"demo-staff",adminId:"demo-admin",
 user:null,barracks:[],points:[],routes:[],tasks:[],forms:[],formVersions:[],
 records:[],issues:[],patrols:[],events:[],incidents:[],
 barracksId:"k1",zone:"inner",addPoint:false,patrolView:"active",
 selectedFormId:null,formAnswers:{},formTaskId:null,issueSubview:"issues",
 selectedPointId:null,qrPointId:null,incidentPhoto:null,incidentDescription:"",
 theme:"dark",scanMessage:"",scanBusy:false,qrCameraUnsupported:false
};
let toastTimer=null,operationPending=false,activeQrScan=null,pendingQrToken="";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>crypto.randomUUID?crypto.randomUUID():"id-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const localDate=value=>new Date(value).toLocaleDateString("tr-TR",{day:"2-digit",month:"long",year:"numeric"});
const localTime=value=>new Date(value).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3300)}
function applyTheme(){document.documentElement.dataset.theme=state.theme}
function setTheme(value){state.theme=value==="light"?"light":"dark";applyTheme();db.put("settings",{id:"theme",value:state.theme,updatedAt:new Date().toISOString()}).catch(error=>toast("Tema tercihi kaydedilemedi: "+error.message));render()}
function activeBarracks(){return state.barracks.find(item=>item.id===state.barracksId)||state.barracks[0]||null}
function pointsFor(barracksId,zone){return state.points.filter(p=>p.barracksId===barracksId&&p.zone===zone&&p.active!==false).sort((a,b)=>(a.order||0)-(b.order||0))}
function activePatrol(userId){return state.patrols.find(p=>p.userId===userId&&p.status==="active")||null}
function assignedTasks(userId){return state.tasks.filter(t=>t.assignedTo===userId).sort((a,b)=>a.startsAt.localeCompare(b.startsAt))}
function stopCameraIfActive(){
 if(activeQrScan?.stop){activeQrScan.stop();activeQrScan=null;}
}
async function refresh(){
 const repo=new DevriyeRepository(db);
 const [users,barracks,points,routes,tasks,forms,formVersions,records,issues,patrols,events,incidents]=await Promise.all([
  db.all("users"),repo.listBarracks(),db.all("points"),db.all("routes"),db.all("tasks"),
  repo.listForms(),db.all("formVersions"),repo.listRecords(),repo.listIssues(),repo.listPatrols(),
  repo.listEvents(),repo.listIncidents()
 ]);
 state.barracks=barracks;state.points=points;state.routes=routes;state.tasks=tasks;
 state.forms=forms;state.formVersions=formVersions;state.records=records;state.issues=issues;
 state.patrols=patrols;state.events=events;state.incidents=incidents;
 state.user=users.find(u=>u.id===(state.role==="admin"?state.adminId:state.staffId))||null;
 state.userCount=users.filter(u=>u.active!==false).length;
}
function render(){
 stopCameraIfActive();
 const view=$("view"),nav=$("bottom-nav"),switchButton=$("role-switch");
 switchButton.hidden=!state.role;
 document.body.dataset.currentRole=state.role||"guest";
 document.body.dataset.tab=state.tab||"";
 document.body.dataset.form=state.selectedFormId||"";
 applyTheme();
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
 document.querySelectorAll("#bottom-nav [data-tab]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tab;state.selectedFormId=null;state.qrPointId=null;render()}));
}
function welcomeView(){
 return '<div class="eyebrow">SAHA DENETİMİ · DEVRİYE</div><h1 class="page-title">SAHADAKİ HER KONTROL<br><span class="accent">TEK UYGULAMADA</span></h1><p class="subtitle">Saha görevleri, devriye ve denetim kayıtları.</p><section class="card role-select"><span class="tag amber">DEMO SÜRÜMÜ</span><h2>Devam etmek için rol seçin</h2><div class="role-grid"><button class="role-card" data-role="staff" type="button"><span class="role-icon">◉</span><strong>Saha Personeli</strong><small>Bugün, formlar, devriye ve sorunlar</small></button><button class="role-card" data-role="admin" type="button"><span class="role-icon">▦</span><strong>Yönetici</strong><small>Gözetim, kayıtlar ve bina tanımları</small></button></div></section><p class="footer-note">Bu sürüm yerel demo verileriyle çalışır. Rol seçimi gerçek kimlik doğrulaması değildir.</p>';
}
function bindWelcome(){
 document.querySelectorAll("#view .role-card[data-role]").forEach(button=>button.addEventListener("click",async()=>{
  state.role=button.dataset.role;state.tab=state.role==="admin"?"home":"today";
  try{
   await refresh();render();
   if(state.role==="staff"&&pendingQrToken)await processPendingQr();
  }catch(error){state.role=null;toast("Veriler açılamadı: "+error.message);render()}
 }));
}
function pageHeading(kicker,title,subtitle=""){
 return '<div class="eyebrow">'+kicker+'</div><h1 class="page-title">'+title+'</h1>'+(subtitle?'<p class="subtitle">'+subtitle+'</p>':"");
}
function emptyState(title,detail){return '<div class="empty"><strong>'+title+'</strong><p>'+detail+'</p></div>'}
function timeRemaining(dueAt){
 const delta=new Date(dueAt).getTime()-Date.now();
 if(delta<=0)return "Süre doldu";
 const minutes=Math.floor(delta/60000),hours=Math.floor(minutes/60);
 return hours?hours+" sa "+(minutes%60)+" dk kaldı":minutes+" dk kaldı";
}
function taskStatus(task){
 const now=Date.now(),start=new Date(task.startsAt).getTime(),due=new Date(task.dueAt).getTime();
 if(task.status==="completed")return {label:"TAMAMLANDI",kind:"green"};
 if(task.status==="missed"||now>due)return {label:"KAÇIRILDI",kind:"red"};
 if(now<start)return {label:"BEKLİYOR",kind:"muted"};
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
 const tasks=assignedTasks(state.staffId),active=activePatrol(state.staffId),date=new Date();
 const cards=tasks.map(task=>{
  const status=taskStatus(task),b=state.barracks.find(x=>x.id===task.barracksId);
  return '<article class="task-card card"><div class="task-top"><span class="tag '+status.kind+'">'+status.label+'</span>'+(task.quick?'<span class="tag amber">HIZLI</span>':"")+'</div><h2>'+esc(task.title)+'</h2><p class="subtitle">'+esc(b?.name||"Bina tanımsız")+' · '+localTime(task.startsAt)+' – '+localTime(task.dueAt)+'</p><p class="task-note">'+esc(task.note||"Görev notu bulunmuyor.")+'</p><div class="task-bottom"><strong>'+timeRemaining(task.dueAt)+'</strong>'+(task.kind==="patrol"&&task.status!=="completed"&&status.kind!=="red"?'<button class="button primary" data-start-task="'+task.id+'" type="button">◎ Devriyeye başla</button>':task.kind==="form"&&task.status!=="completed"?'<button class="button secondary" data-open-form="'+task.formId+'" type="button">Formu aç</button>':'')+'</div></article>';
 }).join("");
 return pageHeading("SAHA PERSONELİ · BUGÜN","Görevlerin",localDate(date))+
 '<div class="stat-row"><div class="stat"><strong>'+tasks.length+'</strong><span>Görev</span></div><div class="stat"><strong>'+tasks.filter(t=>t.status==="completed").length+'</strong><span>Tamamlandı</span></div><div class="stat"><strong>'+tasks.filter(t=>taskStatus(t).kind==="red").length+'</strong><span>Kaçırıldı</span></div></div>'+
 (active?'<div class="notice">Aktif devriyen devam ediyor. <button class="text-button" data-open-patrol type="button">Devriyeye dön →</button></div>':"")+
 (cards||emptyState("Bugün atanmış görev yok","Yeni bir görev atandığında burada görünecek."));
}
function patrolPoints(patrol){
 return (patrol?.pointIds||[]).map(id=>state.points.find(p=>p.id===id)).filter(Boolean);
}
function pointList(points,patrol,interactive=true){
 if(!points.length)return emptyState("Rota noktası bulunamadı","Yönetici henüz bu rota için kontrol noktası tanımlamamış.");
 const next=points.find(point=>!patrol?.checks?.[point.id]);
 return '<div class="point-list">'+points.map((point,index)=>{
  const checked=Boolean(patrol?.checks?.[point.id]),check=patrol?.checks?.[point.id];
  return '<div class="point-item"><span class="point-bullet '+(checked?"done":"")+'">'+(checked?"✓":String(index+1).padStart(2,"0"))+'</span><div class="point-copy"><strong>'+esc(point.name)+'</strong><small>'+esc(point.code)+' · '+(checked?"Tamamlandı "+localTime(check.checkedAt):point.id===next?.id?"Sıradaki":"Bekliyor")+(checked?" · "+esc(check.method||""):"")+'</small>'+(point.mgrs?'<small>MGRS: '+esc(point.mgrs)+'</small>':'<small class="warning-text">MGRS hedefi yönetici tarafından tanımlanmadı</small>')+'</div>'+(checked?'<span class="tag green">TAMAM</span>':interactive&&point.id===next?.id?'<button class="button primary point-verify" data-verify-point="'+point.id+'" type="button">Noktayı doğrula</button>':'<span class="tag muted">BEKLİYOR</span>')+'</div>';
 }).join("")+'</div>';
}
function verificationPanel(point){
 if(!point)return "";
 return '<section class="card scan-panel"><div class="task-top"><span class="tag amber">KONTROL NOKTASI</span><button class="text-button" data-close-scan type="button">Kapat</button></div><h2>'+esc(point.name)+'</h2><p class="subtitle">'+esc(point.code)+' · MGRS: '+esc(point.mgrs||"Tanımlı değil")+'</p>'+
 '<div class="scan-actions"><button class="button secondary" data-start-qr type="button">▦ QR ile okut</button>'+(isNdefSupported()?'<button class="button secondary" data-start-nfc type="button">◉ NFC okut</button>':'<span class="tag muted">Bu tarayıcıda NFC yok · QR/elle kod kullanın</span>')+'</div>'+
 '<div class="camera-box"><video id="qr-video" playsinline muted aria-label="QR kamera görüntüsü" hidden></video><p id="scan-message" class="subtitle">'+esc(state.scanMessage||"Kodu kamera ile okutun veya elle girin.")+'</p></div>'+
 '<label class="field"><span>Kontrol noktası kodu</span><input id="manual-point-code" autocomplete="off" autocapitalize="characters" placeholder="Örn. IC-01"></label><button class="button primary full" data-submit-manual type="button">Kodu doğrula</button>'+
 '<p class="footer-note">NFC ve QR doğrulaması da MGRS/GPS konum koşuluna tabidir. Konum izni reddedilirse kontrol tamamlanmaz.</p></section>';
}
function dailyScansView(){
 const today=new Date().toISOString().slice(0,10);
 const scans=state.events.filter(event=>event.actorId===state.staffId&&event.type==="patrol.point.checked"&&String(event.occurredAt).slice(0,10)===today).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
 return '<section class="card"><h2>Bugünkü okumalar</h2>'+(scans.length?scans.map(event=>'<div class="record-row"><strong>'+esc(state.points.find(p=>p.id===event.pointId)?.name||"Kontrol noktası")+'</strong><small>'+localTime(event.occurredAt)+' · '+esc(event.method)+' · ±'+Math.round(event.accuracy||0)+' m</small></div>').join(""):emptyState("Bugün henüz okuma yok","Doğrulanan noktalar bu listede görünür."))+'</section>';
}
function staffPatrolView(){
 const active=activePatrol(state.staffId),history=state.patrols.filter(p=>p.userId===state.staffId&&p.status!=="active");
 const patrol=state.patrolView==="active"?active:history[0]||null;
 const points=patrol?patrolPoints(patrol):[];
 const done=patrol?Object.keys(patrol.checks||{}).length:0;
 const selectedPoint=state.selectedPointId?state.points.find(p=>p.id===state.selectedPointId):null;
 return pageHeading("SAHA PERSONELİ","Devriye","Atanan rota ve geçmiş kayıtları.")+
 '<div class="tabs"><button class="tab '+(state.patrolView==="active"?"active":"")+'" data-patrol-view="active" type="button">Devriye</button><button class="tab '+(state.patrolView==="history"?"active":"")+'" data-patrol-view="history" type="button">Geçmiş</button></div>'+
 (patrol?'<section class="card"><div class="task-top"><span class="tag '+(active?"green":"muted")+'">'+(active?"DEVAM EDİYOR":"GEÇMİŞ KAYIT")+'</span><span class="tag">'+done+"/"+points.length+'</span></div><h2>'+esc(patrol.routeName||"Devriye rotası")+'</h2><p class="subtitle">'+esc(state.barracks.find(b=>b.id===patrol.barracksId)?.name||"")+' · Başlangıç '+localTime(patrol.startedAt)+'</p><div class="progress-track"><div class="progress-fill" style="width:'+(points.length?done/points.length*100:0)+'%"></div></div>'+pointList(points,patrol,Boolean(active))+(active&&done===points.length?'<div class="notice">Devriye rotasındaki bütün noktalar doğrulandı.</div>':'')+'</section>'+(active?verificationPanel(selectedPoint):"")+(state.patrolView==="active"?dailyScansView():""):state.patrolView==="history"?emptyState("Geçmiş devriye yok","Tamamlanan devriyeler burada listelenir."):emptyState("Aktif devriye bulunmuyor","Bugün ekranından atanmış bir çevre turu başlatabilirsiniz."))+
 (state.patrolView==="history"&&history.length>1?'<section class="card"><h2>Diğer devriyeler</h2>'+history.slice(1).map(h=>'<div class="record-row"><strong>'+esc(h.routeName)+'</strong><small>'+localDate(h.startedAt)+' · '+localTime(h.startedAt)+'</small></div>').join("")+'</section>':"");
}
function latestFormVersion(formId){
 const form=state.forms.find(x=>x.id===formId);
 return state.formVersions.filter(x=>x.formId===formId&&(!form||x.version<=form.currentVersion)).sort((a,b)=>b.version-a.version)[0]||null;
}
function staffFormsView(){
 const assigned=assignedTasks(state.staffId).filter(t=>t.kind==="form"&&t.status!=="completed");
 const forms=state.forms.filter(f=>assigned.some(t=>t.formId===f.id));
 if(state.selectedFormId)return formResponseView(state.selectedFormId);
 return pageHeading("SAHA PERSONELİ","Form Doldur","Atanmış veya devriye noktasına bağlı denetim formları.")+
 (forms.length?forms.map(form=>'<section class="card"><span class="tag amber">ATANMIŞ FORM</span><h2 style="margin-top:10px">'+esc(form.title)+'</h2><p class="subtitle">Sürüm '+form.currentVersion+' · Geçme eşiği %'+form.passingScore+'</p><button class="button primary full" data-open-form="'+form.id+'" type="button">Formu doldur</button></section>').join(""):emptyState("Atanmış form yok","Bir devriye noktası form ilişkilendirirse veya görev atanırsa burada görünür."));
}
function formResponseView(formId){
 const form=state.forms.find(x=>x.id===formId),version=latestFormVersion(formId);
 if(!form||!version)return emptyState("Form bulunamadı","Form ve sürümü artık mevcut değil.");
 const questions=version.questions||[];
 return '<button class="text-button" data-back-forms type="button">← Form listesi</button>'+pageHeading("FORM DOLDUR",esc(form.title),"Sürüm "+version.version+" · Geçme eşiği %"+version.passingScore)+
 '<form id="field-form" class="card">'+questions.map(q=>{
  const current=state.formAnswers[q.id];
  if(q.type==="yesno")return '<fieldset class="question-field"><legend>'+q.number+'. '+esc(q.label)+(q.required?' <span class="required">*</span>':"")+'</legend><div class="answer-buttons"><label><input type="radio" name="answer-'+q.id+'" value="yes" '+(current==="yes"?"checked":"")+' data-answer-question="'+q.id+'"><span>Evet</span></label><label><input type="radio" name="answer-'+q.id+'" value="no" '+(current==="no"?"checked":"")+' data-answer-question="'+q.id+'"><span>Hayır</span></label></div></fieldset>';
  if(q.type==="text")return '<label class="question-field"><span>'+q.number+'. '+esc(q.label)+(q.required?' <span class="required">*</span>':"")+'</span><textarea rows="3" data-answer-text="'+q.id+'" placeholder="Açıklama girin">'+esc(current||"")+'</textarea></label>';
  if(q.type==="photo")return '<div class="question-field"><label><span>'+q.number+'. '+esc(q.label)+(q.required?' <span class="required">*</span>':"")+'</span><input type="file" accept="image/*" capture="environment" data-answer-photo="'+q.id+'"></label>'+(current?.dataUrl?'<img class="photo-preview" src="'+current.dataUrl+'" alt="Damgalı denetim fotoğrafı"><small class="photo-meta">Tarih: '+localTime(current.capturedAt)+' · ±'+Math.round(current.location.accuracy)+' m · '+esc(current.mgrs)+'</small>':'<small class="subtitle">Fotoğraf seçildiğinde tarih, saat, koordinat, MGRS ve GPS hata payı üzerine işlenir.</small>')+'</div>';
  return "";
 }).join("")+
 '<button class="button primary full" id="submit-field-form" type="submit">Formu kaydet ve gönder</button><p class="footer-note">Fotoğraf damgası için konum izni gerekir. İzin reddedilirse damgalı fotoğraf kaydedilmez.</p></form>';
}
function staffIssuesView(){
 const issues=state.issues.filter(i=>i.assigneeId===state.staffId);
 const myIncidents=state.incidents.filter(i=>i.createdBy===state.staffId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return pageHeading("SAHA PERSONELİ","Sorunlar","Sorumlu sorunlar ve olay tutanakları.")+
 '<div class="tabs"><button class="tab '+(state.issueSubview==="issues"?"active":"")+'" data-issue-view="issues" type="button">Sorunlar</button><button class="tab '+(state.issueSubview==="incident"?"active":"")+'" data-issue-view="incident" type="button">Olay tutanağı</button><button class="tab '+(state.issueSubview==="history"?"active":"")+'" data-issue-view="history" type="button">Geçmiş tutanaklar</button></div>'+
 (state.issueSubview==="incident"?incidentFormView():state.issueSubview==="history"?(myIncidents.length?myIncidents.map(incidentCard).join(""):emptyState("Geçmiş tutanak yok","Oluşturduğun olay tutanakları burada listelenir.")):(issues.length?issues.map(i=>'<section class="card"><span class="tag red">'+esc(i.status)+'</span><h2>'+esc(i.title)+'</h2><p class="subtitle">'+esc(i.description||"")+'</p></section>').join(""):emptyState("Açık sorun bulunmuyor","Sana atanmış uygunsuzluklar burada listelenir.")));
}
function incidentFormView(){
 return '<section class="card"><h2>Yeni olay tutanağı</h2><p class="subtitle">Saat ve GPS bilgisi kaydedilir; fotoğraf eklenirse üzerine damga basılır.</p><label class="field"><span>Açıklama</span><textarea id="incident-description" rows="4" placeholder="Olayın açıklamasını yazın">'+esc(state.incidentDescription)+'</textarea></label><label class="field"><span>Fotoğraf (isteğe bağlı)</span><input id="incident-photo" type="file" accept="image/*" capture="environment"></label>'+(state.incidentPhoto?'<img class="photo-preview" src="'+state.incidentPhoto.dataUrl+'" alt="Olay fotoğrafı"><small class="photo-meta">±'+Math.round(state.incidentPhoto.location.accuracy)+' m · '+esc(state.incidentPhoto.mgrs)+'</small>':"")+'<button class="button primary full" data-submit-incident type="button">Olay tutanağını kaydet</button></section>';
}
function incidentCard(item){
 return '<section class="card"><div class="task-top"><span class="tag amber">'+esc(item.status)+'</span><span class="subtitle">'+localDate(item.createdAt)+' · '+localTime(item.createdAt)+'</span></div><p>'+esc(item.description)+'</p><small class="photo-meta">GPS: '+Number(item.location.latitude).toFixed(5)+', '+Number(item.location.longitude).toFixed(5)+' · ±'+Math.round(item.location.accuracy)+' m</small>'+(item.photo?.dataUrl?'<img class="photo-preview" src="'+item.photo.dataUrl+'" alt="Olay tutanağı fotoğrafı">':"")+'</section>';
}
function accountView(role){
 const user=state.user||{displayName:role==="admin"?"Demo Yönetici":"Demo Saha Personeli",phone:""};
 return pageHeading(role==="admin"?"YÖNETİCİ":"SAHA PERSONELİ","Hesabım","Demo oturumu")+
 '<section class="card"><div class="eyebrow">OTURUM BİLGİLERİ</div><h2>'+esc(user.displayName)+'</h2><p class="subtitle">'+esc(role==="admin"?"Yönetici":"Saha Personeli")+'</p><span class="tag amber">DEMO HESAP</span><div class="toggle-row"><div><strong>Görünüm</strong><small>Açık veya koyu tema</small></div><button id="theme-toggle" class="button secondary" type="button">'+(state.theme==="dark"?"Açık temaya geç":"Koyu temaya geç")+'</button></div></section>'+
 (role==="admin"?'<div class="nav-grid"><button class="nav-card" data-admin-sub="team" type="button"><strong>♙ Ekip</strong><small>Personel görev durumu</small></button><button class="nav-card" data-admin-sub="analytics" type="button"><strong>▥ Analitik</strong><small>Faaliyet özeti</small></button></div>':"")+
 '<p class="footer-note">Bu demo oturumu gerçek kullanıcı doğrulaması veya yetki sınırı sağlamaz.</p>';
}
function adminView(){
 if(state.tab==="account")return accountView("admin");
 if(state.tab==="buildings")return adminBuildingsView();
 if(state.tab==="issues")return adminIssuesView();
 if(state.tab==="records")return adminRecordsView();
 if(state.tab==="team")return adminTeamView();
 if(state.tab==="analytics")return adminAnalyticsView();
 return adminHomeView();
}
function adminHomeView(){
 const open=state.issues.filter(i=>i.status!=="Doğrulandı"),late=open.filter(i=>i.dueAt&&new Date(i.dueAt).getTime()<Date.now());
 const tasks=state.tasks,missed=tasks.filter(t=>taskStatus(t).kind==="red");
 return pageHeading("YÖNETİCİ","Ana Sayfa","Saha faaliyetlerinin genel görünümü.")+
 '<div class="stat-row"><div class="stat"><strong>'+state.userCount+'</strong><span>Personel</span></div><div class="stat"><strong>'+open.length+'</strong><span>Açık sorun</span></div><div class="stat"><strong>'+missed.length+'</strong><span>Kaçırılan</span></div></div>'+
 '<section class="card"><h2>Bugün dikkat isteyenler</h2>'+
 (late.length?'<div class="attention-item"><span class="tag red">GECİKMİŞ</span><strong>'+late.length+' sorun termini geçti</strong></div>': '<p class="subtitle">Gecikmiş sorun bulunmuyor.</p>')+
 (open.length?'<div class="attention-item"><span class="tag amber">AÇIK</span><strong>'+open.length+' açık sorun</strong></div>':'<p class="subtitle">Açık sorun bulunmuyor.</p>')+
 (missed.length?'<div class="attention-item"><span class="tag red">KAÇIRILDI</span><strong>'+missed.length+' görev süresi geçti</strong></div>':'<p class="subtitle">Kaçırılan görev görünmüyor.</p>')+
 '</section><div class="nav-grid"><button class="nav-card" data-tab-go="buildings" type="button"><strong>▦ Binalar</strong><small>Haritalar ve kontrol noktaları</small></button><button class="nav-card" data-tab-go="records" type="button"><strong>▤ Kayıtlar</strong><small>Denetim kayıtları</small></button></div>';
}
function adminIssuesView(){
 const open=state.issues.filter(x=>x.status!=="Doğrulandı");
 return pageHeading("YÖNETİCİ","Sorunlar",open.length+" açık kayıt")+
 (open.length?open.map(i=>'<section class="card"><span class="tag '+(i.dueAt&&new Date(i.dueAt)<new Date()?"red":"amber")+'">'+esc(i.status)+'</span><h2>'+esc(i.title)+'</h2><p class="subtitle">'+esc(i.description||"")+'</p><p class="subtitle">Kaynak: '+esc(i.formTitle||"")+' · '+esc(i.sourceQuestionLabel||"")+'</p></section>').join(""):emptyState("Açık sorun yok","Form tetikleyicileriyle açılan uygunsuzluklar burada görünür."));
}
function answerSummary(record){
 return Object.entries(record.answers||{}).map(([key,value])=>{
  const question=(record.questions||[]).find(q=>q.id===key),label=question?.label||key;
  if(value?.dataUrl)return '<div class="record-answer"><strong>'+esc(label)+'</strong><img class="photo-preview" src="'+value.dataUrl+'" alt="Form fotoğrafı"><small>'+localDate(value.capturedAt)+' · ±'+Math.round(value.location?.accuracy||0)+' m</small></div>';
  return '<div class="record-answer"><strong>'+esc(label)+'</strong><small>'+esc(value==="yes"?"Evet":value==="no"?"Hayır":value||"—")+'</small></div>';
 }).join("");
}
function adminRecordsView(){
 return pageHeading("YÖNETİCİ","Kayıtlar",state.records.length+" form kaydı")+
 (state.records.length?state.records.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(record=>'<section class="card"><div class="task-top"><h2>'+esc(record.formTitle||"Form kaydı")+'</h2><span class="tag '+(record.passed?"green":"red")+'">'+(record.score===null?"Skor yok":"%"+record.score)+'</span></div><p class="subtitle">'+esc(record.createdByName||"")+' · '+localDate(record.createdAt)+' · Sürüm '+record.formVersion+'</p>'+answerSummary(record)+'</section>').join(""):emptyState("Henüz kayıt yok","Tamamlanan formlar burada listelenecek."));
}
function adminTeamView(){
 const active=state.patrols.filter(p=>p.status==="active").length;
 return pageHeading("YÖNETİCİ · HESABIM","Ekip","Demo personel faaliyetleri")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>'+state.userCount+'</strong><span>Kişi</span></div><div class="stat"><strong>'+active+'</strong><span>Devriyede</span></div><div class="stat"><strong>'+state.tasks.filter(t=>t.status==="completed").length+'</strong><span>Tamam</span></div></div><p class="subtitle">Tamamlanan kontroller ve görev durumu.</p></section>';
}
function adminAnalyticsView(){
 const scores=state.records.filter(r=>Number.isFinite(r.score)),average=scores.length?scores.reduce((sum,r)=>sum+r.score,0)/scores.length:0;
 const passed=scores.length?scores.filter(r=>r.passed).length/scores.length*100:0;
 return pageHeading("YÖNETİCİ · HESABIM","Analitik","Yerel demo kayıtlarından hesaplanır.")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>'+average.toFixed(1)+'</strong><span>Ortalama skor</span></div><div class="stat"><strong>'+passed.toFixed(0)+'%</strong><span>Geçme oranı</span></div><div class="stat"><strong>'+state.issues.length+'</strong><span>Sorun</span></div></div></section>';
}
function qrPanelView(point){
 if(!point)return "";
 try{
  const url=makeQrDeepLink(point.qrToken);
  return '<section class="card qr-panel" id="qr-print-area"><div class="task-top"><h2>QR kontrol kartı</h2><button class="text-button" data-close-qr type="button">Kapat</button></div><p class="subtitle">'+esc(point.name)+' · '+esc(point.code)+'</p><div class="qr-svg">'+makeQrSvg(url)+'</div><p class="photo-meta">'+esc(url)+'</p><button class="button secondary full" data-print-qr type="button">QR kodunu yazdır</button></section>';
 }catch(error){return '<section class="card"><p class="warning-text">'+esc(error.message)+'</p></section>';}
}
function adminPointRow(point){
 return '<section class="card admin-point"><div class="task-top"><div><h2>'+esc(point.name)+'</h2><p class="subtitle">'+esc(point.code)+'</p></div><span class="tag">'+esc(point.zone==="inner"?"İÇ KUŞAK":"DIŞ KUŞAK")+'</span></div>'+
 '<label class="field"><span>MGRS hedef karesi (10 m)</span><input data-point-mgrs="'+point.id+'" value="'+esc(point.mgrs||"")+'" placeholder="Örn. 35 SMD 2344-2946" autocapitalize="characters"></label>'+
 '<div class="button-row"><button class="button secondary" data-save-mgrs="'+point.id+'" type="button">MGRS kaydet</button><button class="button secondary" data-show-qr="'+point.id+'" type="button">QR göster</button>'+(isNdefSupported()?'<button class="button secondary" data-read-nfc="'+point.id+'" type="button">NFC kartı okut</button><button class="button secondary" data-write-nfc="'+point.id+'" type="button">NFC karta yaz</button>':"")+'<button class="button danger" data-delete-point="'+point.id+'" type="button">Sil</button></div>'+
 '<small class="subtitle">'+(point.nfcToken?"NFC kartı tanımlı":isNdefSupported()?"NFC kartı tanımlı değil":"Bu cihazda Web NFC yok")+' · '+(point.mgrs?"MGRS tanımlı":"MGRS bekleniyor")+'</small></section>';
}
function adminBuildingsView(){
 const b=activeBarracks();
 if(!b)return pageHeading("YÖNETİCİ · BİNALAR","Binalar")+emptyState("Bina tanımlı değil","Demo veri tabanında bina bulunamadı.");
 const points=pointsFor(b.id,state.zone),qrPoint=state.points.find(p=>p.id===state.qrPointId);
 return pageHeading("YÖNETİCİ · BİNALAR","Harita yönetimi","Kışla, nöbet yeri, MGRS ve doğrulama kartları.")+
 '<label class="field"><span>Kışla seç</span><select id="barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 '<section class="card"><h2>'+esc(b.name)+' · Genel harita</h2><div class="map-frame main-map"><img src="'+esc(b.map)+'" alt="'+esc(b.name)+' genel haritası"></div></section>'+
 '<div class="tabs"><button class="tab '+(state.zone==="inner"?"active":"")+'" data-zone="inner" type="button">İç Kuşak</button><button class="tab '+(state.zone==="outer"?"active":"")+'" data-zone="outer" type="button">Dış Kuşak</button></div>'+
 '<section class="card"><h2>'+esc(b.name)+' · '+(state.zone==="inner"?"İç Kuşak":"Dış Kuşak")+'</h2><div class="map-frame admin-map" id="map-frame"><img src="'+esc(state.zone==="inner"?b.innerMap:b.outerMap)+'" alt="'+esc(state.zone==="inner"?"İç Kuşak":"Dış Kuşak")+' haritası">'+points.map(p=>'<button class="map-marker admin-marker" data-point="'+p.id+'" style="--x:'+p.x+'%;--y:'+p.y+'%" title="'+esc(p.name)+'" type="button">'+esc(p.code.slice(-2))+'</button>').join("")+'</div><button class="button primary full" id="add-point" type="button" '+(operationPending?"disabled":"")+' style="margin-top:13px">'+(state.addPoint?"Haritada yer seçin":"＋ Kontrol noktası oluştur")+'</button><p class="footer-note">Yeni nokta eklemek için haritada yer seçin. Var olan işaretleri sürükleyerek konumlarını düzenleyebilirsiniz.</p></section>'+
 '<div class="points-head"><h2>Nöbet yerleri</h2><span class="tag">'+points.length+' NOKTA</span></div>'+
 (points.length?points.map(adminPointRow).join(""):emptyState("Bu kuşakta nöbet yeri yok","Haritada konum seçerek ilk noktayı tanımlayın."))+
 qrPanelView(qrPoint);
}
function bindStaff(){
 document.querySelectorAll("[data-start-task]").forEach(button=>button.addEventListener("click",()=>startPatrol(button.dataset.startTask)));
 document.querySelectorAll("[data-open-patrol]").forEach(button=>button.addEventListener("click",()=>{state.tab="patrol";state.patrolView="active";render()}));
 document.querySelectorAll("#view [data-open-form]").forEach(button=>button.addEventListener("click",()=>{state.tab="forms";state.selectedFormId=button.dataset.openForm;state.formAnswers={};render()}));
 document.querySelectorAll("[data-back-forms]").forEach(button=>button.addEventListener("click",()=>{state.selectedFormId=null;state.formAnswers={};render()}));
 document.querySelectorAll("[data-patrol-view]").forEach(button=>button.addEventListener("click",()=>{state.patrolView=button.dataset.patrolView;state.selectedPointId=null;render()}));
 document.querySelectorAll("[data-verify-point]").forEach(button=>button.addEventListener("click",()=>{state.selectedPointId=button.dataset.verifyPoint;state.scanMessage="Kodu kamera ile okutun, NFC kullanın veya elle girin.";render()}));
 const closeScan=document.querySelector("[data-close-scan]");if(closeScan)closeScan.addEventListener("click",()=>{state.selectedPointId=null;state.scanMessage="";render()});
 const manualButton=document.querySelector("[data-submit-manual]");
 if(manualButton)manualButton.addEventListener("click",async()=>{
  const code=$("manual-point-code")?.value?.trim()||"";
  const point=state.points.find(p=>p.code.toLocaleLowerCase("tr-TR")===code.toLocaleLowerCase("tr-TR"));
  if(!point)return toast("Bu kodla eşleşen kontrol noktası bulunamadı.");
  await verifyPoint(point,"MANUEL");
 });
 const nfcButton=document.querySelector("[data-start-nfc]");
 if(nfcButton)nfcButton.addEventListener("click",async()=>{
  if(state.scanBusy)return;
  state.scanBusy=true;state.scanMessage="NFC kartı bekleniyor…";render();
  try{const token=await readNfcToken();await verifyToken(token,"NFC");}
  catch(error){state.scanMessage=error.message;toast(error.message);render();}
  finally{state.scanBusy=false;}
 });
 const qrButton=document.querySelector("[data-start-qr]");
 if(qrButton)qrButton.addEventListener("click",async()=>{
  if(state.scanBusy)return;
  const video=$("qr-video");if(!video)return;
  state.scanBusy=true;state.scanMessage="Kamera hazırlanıyor…";render();
  const targetVideo=$("qr-video");
  try{
   const result=await scanQrCamera(targetVideo,raw=>{state.scanBusy=false;verifyRawQr(raw).catch(error=>toast(error.message));});
   if(result.unsupported){state.scanBusy=false;state.scanMessage=result.message;state.qrCameraUnsupported=true;toast(result.message);render();}
   else{activeQrScan=result;state.scanMessage="QR kodu kameranın görüş alanına alın.";const message=$("scan-message");if(message)message.textContent=state.scanMessage;}
  }catch(error){
   state.scanBusy=false;
   const message=error.name==="NotAllowedError"?"Kamera izni reddedildi. Tarayıcı ayarlarından kamera izni verin veya elle kod girin.":"Kamera açılamadı: "+error.message;
   state.scanMessage=message;toast(message);render();
  }
 });
 const theme=$("theme-toggle");if(theme)theme.addEventListener("click",()=>setTheme(state.theme==="dark"?"light":"dark"));
 document.querySelectorAll("[data-issue-view]").forEach(button=>button.addEventListener("click",()=>{state.issueSubview=button.dataset.issueView;state.incidentPhoto=null;state.incidentDescription="";render()}));
 const incidentDescription=$("incident-description");
 if(incidentDescription)incidentDescription.addEventListener("input",()=>{state.incidentDescription=incidentDescription.value});
 const incidentPhoto=$("incident-photo");
 if(incidentPhoto)incidentPhoto.addEventListener("change",async()=>{
  const file=incidentPhoto.files?.[0];if(!file)return;
  try{state.incidentPhoto=await createStampedPhoto(file);render();}
  catch(error){state.incidentPhoto=null;toast(error.message);render();}
 });
 const submitIncidentButton=document.querySelector("[data-submit-incident]");
 if(submitIncidentButton)submitIncidentButton.addEventListener("click",submitIncident);
 document.querySelectorAll("[data-answer-question]").forEach(input=>input.addEventListener("change",()=>{state.formAnswers[input.dataset.answerQuestion]=input.value;}));
 document.querySelectorAll("[data-answer-text]").forEach(input=>input.addEventListener("input",()=>{state.formAnswers[input.dataset.answerText]=input.value;}));
 document.querySelectorAll("[data-answer-photo]").forEach(input=>input.addEventListener("change",async()=>{
  const file=input.files?.[0];if(!file)return;
  const id=input.dataset.answerPhoto;
  try{state.formAnswers[id]=await createStampedPhoto(file);render();}
  catch(error){delete state.formAnswers[id];toast(error.message);}
 }));
 const form=$("field-form");if(form)form.addEventListener("submit",event=>{event.preventDefault();submitForm().catch(error=>toast(error.message));});
}
async function startPatrol(taskId){
 if(operationPending)return;
 const task=state.tasks.find(t=>t.id===taskId&&t.assignedTo===state.staffId);
 if(!task||task.kind!=="patrol")return toast("Başlatılabilecek devriye görevi bulunamadı.");
 if(activePatrol(state.staffId))return toast("Zaten aktif bir devriyen bulunuyor.");
 const now=Date.now(),start=new Date(task.startsAt).getTime(),due=new Date(task.dueAt).getTime();
 if(now<start)return toast("Görev başlangıç saati henüz gelmedi.");
 if(now>due){
  await db.put("tasks",{...task,status:"missed",missedAt:new Date().toISOString()}).catch(error=>toast("Görev durumu güncellenemedi: "+error.message));
  await refresh().catch(()=>{});
  return toast("Görev zaman penceresi sona erdi. Görev kaçırıldı olarak işaretlendi.");
 }
 const route=state.routes.find(r=>r.id===task.routeId);
 if(!route)return toast("Göreve bağlı rota bulunamadı.");
 const ids=route.pointIds||[];
 if(!ids.length||ids.some(id=>!state.points.some(p=>p.id===id)))return toast("Rota kontrol noktaları eksik.");
 operationPending=true;
 let started=false;
 try{
  const patrol={id:uid(),userId:state.staffId,taskId:task.id,routeId:route.id,routeName:route.name,barracksId:task.barracksId,pointIds:ids,checks:{},status:"active",startedAt:new Date().toISOString()};
  await db.put("patrols",patrol);
  await db.put("tasks",{...task,status:"in_progress"});
  await db.put("events",{id:uid(),actorId:state.staffId,type:"patrol.started",occurredAt:patrol.startedAt,patrolId:patrol.id});
  await refresh();state.tab="patrol";state.patrolView="active";render();toast("Devriye kaydı oluşturuldu.");started=true;
 }catch(error){toast("Devriye başlatılamadı: "+error.message)}
 finally{operationPending=false;}
 if(started&&pendingQrToken)await processPendingQr();
}
function expectedPatrolPoint(patrol){
 const ordered=patrolPoints(patrol);
 return ordered.find(point=>!patrol.checks?.[point.id])||null;
}
async function verifyPoint(point,method){
 const patrol=activePatrol(state.staffId);
 if(!patrol)return toast("Önce atanmış devriyeyi başlatın.");
 const expected=expectedPatrolPoint(patrol);
 if(!expected)return toast("Bu devriyedeki bütün noktalar tamamlandı.");
 if(point.id!==expected.id)return toast("Sıradaki kontrol noktası "+expected.code+" olmalıdır.");
 if(!point.mgrs)return toast("Bu nokta için yönetici MGRS hedef karesi tanımlamalı. Konum doğrulaması atlanamaz.");
 if(operationPending)return;
 operationPending=true;state.scanBusy=true;
 try{
  const position=await getPosition();
  const checked=validateMgrsPosition({target:point.mgrs,latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy});
  if(!checked.ok)throw new Error(checked.reason);
  const checkedAt=new Date().toISOString();
  const nextPatrol={...patrol,checks:{...patrol.checks,[point.id]:{
   checkedAt,method,accuracy:position.coords.accuracy,mgrs:checked.measured,
   location:{latitude:position.coords.latitude,longitude:position.coords.longitude}
  }}};
  const finished=nextPatrol.pointIds.every(id=>nextPatrol.checks[id]);
  if(finished){nextPatrol.status="completed";nextPatrol.finishedAt=checkedAt;}
  const task=state.tasks.find(t=>t.id===patrol.taskId);
  const nextTask=finished&&task?{...task,status:"completed",completedAt:checkedAt}:task;
  const event={id:uid(),actorId:state.staffId,type:"patrol.point.checked",pointId:point.id,patrolId:patrol.id,method,accuracy:position.coords.accuracy,mgrs:checked.measured,location:{latitude:position.coords.latitude,longitude:position.coords.longitude},occurredAt:checkedAt};
  await db.savePatrolCheck(nextPatrol,event,nextTask);
  state.selectedPointId=null;state.scanMessage="";
  await refresh();
  if(point.formId){state.tab="forms";state.selectedFormId=point.formId;state.formAnswers={};}
  render();toast(point.name+" doğrulandı · GPS ±"+Math.round(position.coords.accuracy)+" m"+(finished?" · Devriye tamamlandı":""));
 }catch(error){
  const message=error.message||"Nokta doğrulanamadı.";
  state.scanMessage=message;toast(message);render();
 }finally{state.scanBusy=false;operationPending=false;}
}
async function verifyToken(token,method){
 const normalized=normalizeVerificationToken(token);
 const point=state.points.find(item=>{
  const key=method==="NFC"?item.nfcToken:item.qrToken;
  return key&&normalizeVerificationToken(key)===normalized;
 });
 if(!point)throw new Error("Okutulan kart veya QR bu uygulamadaki bir kontrol noktasına kayıtlı değil.");
 await verifyPoint(point,method);
}
async function verifyRawQr(raw){
 await verifyToken(raw,"QR");
}
async function processPendingQr(){
 if(!pendingQrToken)return;
 const token=pendingQrToken;pendingQrToken="";
 const patrol=activePatrol(state.staffId);
 if(!patrol){pendingQrToken=token;toast("QR kod alındı. Önce devriyeyi başlatın, ardından QR kodu yeniden okutun.");return;}
 try{await verifyRawQr(token);}catch(error){toast(error.message);}
}
async function saveFormPointMGRS(pointId){
 const input=document.querySelector('[data-point-mgrs="'+CSS.escape(pointId)+'"]');
 const point=state.points.find(p=>p.id===pointId);
 if(!point||!input)return;
 let normalized;
 try{normalized=normalizeMgrs(input.value);}catch(error){toast(error.message);return;}
 const updated={...point,mgrs:normalized};
 try{await db.put("points",updated);await refresh();render();toast("MGRS 10 m hedef karesi kaydedildi.");}
 catch(error){toast("MGRS kaydedilemedi: "+error.message);}
}
async function readAndRegisterNfc(pointId){
 const point=state.points.find(p=>p.id===pointId);if(!point)return;
 if(!isNdefSupported())return toast("Bu cihaz Web NFC desteklemiyor. QR veya elle kod kullanın.");
 try{
  const token=await readNfcToken();
  if(!token)throw new Error("NFC etiketinde Devriye metin kaydı bulunamadı.");
  await db.put("points",{...point,nfcToken:token,nfcStatus:"registered"});
  await refresh();render();toast(point.name+" NFC kartıyla eşleştirildi.");
 }catch(error){toast("NFC kartı kaydedilemedi: "+error.message);}
}
async function registerNfc(pointId){
 const point=state.points.find(p=>p.id===pointId);
 if(!point)return;
 if(!isNdefSupported())return toast("Bu cihaz Web NFC desteklemiyor. QR kodu veya elle kod kullanın.");
 const token=point.nfcToken||uid().replaceAll("-","");
 try{
  await db.put("points",{...point,nfcToken:token,nfcStatus:"write_pending"});
  await writeNfcToken(token);
  await db.put("points",{...point,nfcToken:token,nfcStatus:"registered"});
  await refresh();render();toast(point.name+" NFC kartı başarıyla tanımlandı.");
 }catch(error){
  await db.put("points",{...point,nfcToken:token,nfcStatus:"write_failed"}).catch(()=>{});
  await refresh();render();toast("NFC karta yazılamadı: "+error.message);
 }
}
async function submitForm(){
 if(operationPending)return;
 const form=state.forms.find(x=>x.id===state.selectedFormId),version=latestFormVersion(state.selectedFormId);
 if(!form||!version)throw new Error("Form sürümü bulunamadı.");
 const validation=validateFormAnswers(version.questions,state.formAnswers);
 if(!validation.ok)throw new Error("Zorunlu sorular eksik: "+validation.missing.join(", "));
 operationPending=true;
 try{
  const now=new Date().toISOString(),recordId=uid();
  const score=calculateWeightedScore(version.questions,state.formAnswers);
  const passed=score===null?null:score>=version.passingScore;
  const triggered=triggerQuestions(version.questions,state.formAnswers);
  const issues=triggered.map(question=>({
   id:uid(),title:form.title+" · "+question.label,description:"Form sorusunun tetikleyici cevabı verildi.",
   status:"Açık",priority:"Yüksek",formId:form.id,formTitle:form.title,formVersion:version.version,
   sourceRecordId:recordId,sourceQuestionId:question.id,sourceQuestionLabel:question.label,
   triggerAnswer:state.formAnswers[question.id],buildingId:state.tasks.find(t=>t.formId===form.id&&t.assignedTo===state.staffId)?.barracksId||null,
   assigneeId:null,dueAt:null,createdAt:now,updatedAt:now
  }));
  const record={
   id:recordId,formId:form.id,formTitle:form.title,formVersion:version.version,
   createdBy:state.staffId,createdByName:state.user?.displayName||"Demo Saha Personeli",
   assignedTo:state.staffId,createdAt:now,answers:JSON.parse(JSON.stringify(state.formAnswers)),
   questions:version.questions.map(q=>({...q})),score,passed,passingScore:version.passingScore,
   issueIds:issues.map(i=>i.id),sourcePointId:state.points.find(p=>p.formId===form.id)?.id||null
  };
  const formTask=assignedTasks(state.staffId).find(t=>t.kind==="form"&&t.formId===form.id);
  const nowMs=Date.now();
  if(formTask&&nowMs<new Date(formTask.startsAt).getTime())throw new Error("Form görevinin başlangıç saati henüz gelmedi.");
  if(formTask&&nowMs>new Date(formTask.dueAt).getTime()){
   if(formTask.status!=="missed")await db.put("tasks",{...formTask,status:"missed",missedAt:new Date().toISOString()});
   throw new Error("Form görevinin zaman penceresi sona erdi; görev kaçırıldı.");
  }
  const completedTask=formTask?{...formTask,status:"completed",completedAt:now}:null;
  const event={id:uid(),actorId:state.staffId,type:"form.record.created",recordId,occurredAt:now,issueCount:issues.length};
  await db.saveFormSubmission(record,issues,event,completedTask);
  state.formAnswers={};state.selectedFormId=null;await refresh();
  state.tab=issues.length?"issues":"forms";render();
  toast("Form kaydedildi · Skor "+(score===null?"hesaplanmadı":"%"+score)+(issues.length?" · "+issues.length+" sorun açıldı":""));
 }catch(error){
  if(error?.name==="QuotaExceededError")throw new Error("Cihaz depolama alanı dolu. Fotoğraf boyutunu azaltıp tekrar deneyin.");
  throw error;
 }finally{operationPending=false;}
}
async function submitIncident(){
 if(operationPending)return;
 const description=$("incident-description")?.value.trim()||state.incidentDescription.trim();
 if(!description)return toast("Olay açıklaması zorunludur.");
 operationPending=true;
 try{
  const photo=state.incidentPhoto;
  const position=photo?.location?{coords:photo.location}:await getPosition();
  const now=new Date().toISOString(),incident={
   id:uid(),createdBy:state.staffId,createdByName:state.user?.displayName||"Demo Saha Personeli",
   createdAt:now,description,status:"Kaydedildi",location:{latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy},
   photo:photo||null
  };
  const event={id:uid(),actorId:state.staffId,type:"incident.created",incidentId:incident.id,occurredAt:now};
  await db.saveIncident(incident,event);
  state.incidentDescription="";state.incidentPhoto=null;state.issueSubview="history";
  await refresh();render();toast("Olay tutanağı kaydedildi.");
 }catch(error){toast("Tutanak kaydedilemedi: "+error.message);}
 finally{operationPending=false;}
}
function bindAdmin(){
 document.querySelectorAll("[data-tab-go]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.tabGo;render()}));
 document.querySelectorAll("[data-admin-sub]").forEach(button=>button.addEventListener("click",()=>{state.tab=button.dataset.adminSub;render()}));
 const select=$("barracks-select");if(select)select.addEventListener("change",()=>{state.barracksId=select.value;state.addPoint=false;state.qrPointId=null;render()});
 document.querySelectorAll("[data-zone]").forEach(button=>button.addEventListener("click",()=>{state.zone=button.dataset.zone;state.addPoint=false;state.qrPointId=null;render()}));
 const add=$("add-point");if(add)add.addEventListener("click",()=>{state.addPoint=!state.addPoint;render();toast(state.addPoint?"Haritada nöbet yeri konumunu seçin.":"Nokta ekleme iptal edildi.")});
 const frame=$("map-frame");
 if(frame){
  frame.addEventListener("click",async event=>{
   if(!state.addPoint||event.target.closest("[data-point]"))return;
   const image=frame.querySelector("img"),rect=image.getBoundingClientRect();
   const x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
   const current=pointsFor(state.barracksId,state.zone);
   const name=window.prompt("Kontrol noktası adı:");if(name===null)return;
   const prefix=state.zone==="inner"?"IC":"DK",code=window.prompt("Kontrol noktası kodu:",prefix+"-"+String(current.length+1).padStart(2,"0"));if(code===null)return;
   if(!name.trim()||!code.trim())return toast("Ad ve kod boş bırakılamaz.");
   if(state.points.some(p=>p.barracksId===state.barracksId&&p.code.toLocaleLowerCase("tr-TR")===code.trim().toLocaleLowerCase("tr-TR")))return toast("Bu kontrol noktası kodu zaten kullanılıyor.");
   if(operationPending)return;operationPending=true;
   try{
    await db.put("points",{id:uid(),barracksId:state.barracksId,zone:state.zone,name:name.trim(),code:code.trim(),x,y,mgrs:"",nfcToken:"",qrToken:uid().replaceAll("-",""),active:true,order:current.length+1});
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
 document.querySelectorAll("[data-delete-point]").forEach(button=>button.addEventListener("click",async()=>{
  if(operationPending)return;const point=state.points.find(p=>p.id===button.dataset.deletePoint);if(!point)return;
  if(!window.confirm(point.name+" noktası silinsin mi?"))return;
  operationPending=true;try{await db.remove("points",point.id);await refresh();render();toast("Kontrol noktası silindi.");}
  catch(error){toast("Nokta silinemedi: "+error.message)}finally{operationPending=false}
 }));
 document.querySelectorAll("[data-save-mgrs]").forEach(button=>button.addEventListener("click",()=>saveFormPointMGRS(button.dataset.saveMgrs)));
 document.querySelectorAll("[data-show-qr]").forEach(button=>button.addEventListener("click",()=>{state.qrPointId=button.dataset.showQr;render()}));
 document.querySelectorAll("[data-close-qr]").forEach(button=>button.addEventListener("click",()=>{state.qrPointId=null;render()}));
 document.querySelectorAll("[data-print-qr]").forEach(button=>button.addEventListener("click",printCurrentQr));
 document.querySelectorAll("[data-read-nfc]").forEach(button=>button.addEventListener("click",()=>readAndRegisterNfc(button.dataset.readNfc)));
 document.querySelectorAll("[data-write-nfc]").forEach(button=>button.addEventListener("click",()=>registerNfc(button.dataset.writeNfc)));
 const theme=$("theme-toggle");if(theme)theme.addEventListener("click",()=>setTheme(state.theme==="dark"?"light":"dark"));
}
function printCurrentQr(){
 const panel=$("qr-print-area");if(!panel)return;
 const popup=window.open("","_blank","width=420,height=640");
 if(!popup)return toast("Yazdırma penceresi açılamadı. Tarayıcı açılır pencere iznini kontrol edin.");
 popup.document.write('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Devriye QR Kartı</title><style>body{font-family:Arial;text-align:center;padding:24px;color:#111}.qr{width:280px;margin:25px auto}.qr svg{width:100%;height:auto}h2{font-size:18px}</style><h2>'+esc(state.points.find(p=>p.id===state.qrPointId)?.name||"Kontrol Noktası")+'</h2><div class="qr">'+panel.querySelector(".qr-svg").innerHTML+'</div><p>Devriye Kontrol</p></html>');
 popup.document.close();popup.focus();popup.print();
}
function openQrSvg(value){try{return makeQrSvg(makeQrDeepLink(value));}catch(error){toast(error.message);return "";}}
function bindAppTheme(){const theme=$("theme-toggle");if(theme)theme.addEventListener("click",()=>setTheme(state.theme==="dark"?"light":"dark"))}
async function handleToken(token,method){
 await verifyToken(token,method);
}
$("role-switch").addEventListener("click",()=>{state.role=null;state.tab="today";state.selectedFormId=null;state.selectedPointId=null;render()});
async function init(){
 try{
  const params=new URLSearchParams(window.location.search);
  pendingQrToken=params.get("verify")||"";
  if(pendingQrToken){const clean=new URL(window.location.href);clean.searchParams.delete("verify");history.replaceState(null,"",clean.toString());}
  await db.open();await seedDemo(db);
  const theme=await db.get("settings","theme");if(theme?.value)state.theme=theme.value;
  const repo=new DevriyeRepository(db);
  await refresh();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(error=>console.warn("Service worker kayıt hatası:",error));
  render();
 }catch(error){
  $("view").innerHTML='<section class="card"><h1 class="page-title">Uygulama başlatılamadı</h1><p class="subtitle">'+esc(error.message)+'</p></section>';
 }
}
init();
