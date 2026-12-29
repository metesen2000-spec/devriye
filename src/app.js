import {DevriyeDB,seedDemo} from "./db.js";
import {DevriyeRepository} from "./repository.js";
import {assessGpsForGrid,positionToMgrs10m} from "./geo.js";

const $=id=>document.getElementById(id);
const db=new DevriyeDB();
const state={
  role:null,tab:"today",staffId:"demo-staff",adminId:"demo-admin",
  user:null,barracks:[],points:[],routes:[],tasks:[],forms:[],records:[],issues:[],patrols:[],events:[],incidentReports:[],
  barracksId:"k1",zone:"inner",addPoint:false,patrolView:"active",selectedFormId:null,incidentMode:null,pendingPhotos:{},gps:null,qrFrame:0,qrStream:null,nfcReader:null
};
let toastTimer=null,operationPending=false;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate=value=>new Date(value).toLocaleDateString("tr-TR",{day:"2-digit",month:"long",year:"numeric"});
const localTime=value=>new Date(value).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2800)}
function activeBarracks(){return state.barracks.find(item=>item.id===state.barracksId)||state.barracks[0]||null}
function pointsFor(barracksId,zone){return state.points.filter(p=>p.barracksId===barracksId&&p.zone===zone&&p.active!==false).sort((a,b)=>(a.order||0)-(b.order||0))}
function activePatrol(userId){return state.patrols.find(p=>p.userId===userId&&p.status==="active")||null}
function assignedTasks(userId){return state.tasks.filter(t=>t.assignedTo===userId).sort((a,b)=>a.startsAt.localeCompare(b.startsAt))}
async function refresh(){
  const repo=new DevriyeRepository(db);
  const [users,barracks,points,routes,tasks,forms,formVersions,records,issues,patrols,events,incidentReports]=await Promise.all([
    db.all("users"),repo.listBarracks(),db.all("points"),db.all("routes"),db.all("tasks"),
    repo.listForms(),db.all("formVersions"),repo.listRecords(),repo.listIssues(),repo.listPatrols(),db.all("events"),db.all("incidentReports")
  ]);
  state.barracks=barracks;state.points=points;state.routes=routes;state.tasks=tasks;
  state.forms=forms;state.formVersions=formVersions;state.records=records;state.issues=issues;state.patrols=patrols;state.events=events;state.incidentReports=incidentReports;
  state.user=users.find(u=>u.id===(state.role==="admin"?state.adminId:state.staffId))||null;
}
function render(){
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
 const tasks=assignedTasks(state.staffId),active=activePatrol(state.staffId);
 const date=new Date();
 const cards=tasks.map(task=>{
  const status=taskStatus(task),b=state.barracks.find(x=>x.id===task.barracksId);
  return '<article class="task-card card"><div class="task-top"><span class="tag '+status.kind+'">'+status.label+'</span>'+(task.quick?'<span class="tag amber">HIZLI</span>':"")+'</div><h2>'+esc(task.title)+'</h2><p class="subtitle">'+esc(b?.name||"Bina tanımsız")+' · '+localTime(task.startsAt)+' – '+localTime(task.dueAt)+'</p><p class="task-note">'+esc(task.note||"Görev notu bulunmuyor.")+'</p><div class="task-bottom"><strong>'+timeRemaining(task.dueAt)+'</strong>'+(task.kind==="patrol"&&task.status!=="completed"&&status.kind!=="red"?'<button class="button primary" data-start-task="'+task.id+'" type="button">◎ Devriyeye başla</button>':task.kind==="form"&&task.status!=="completed"?'<button class="button secondary" data-open-form="'+task.formId+'" type="button">Formu aç</button>':'')+'</div></article>';
 }).join("");
 return pageHeading("SAHA PERSONELİ · BUGÜN","Görevlerin",localDate(date))+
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
 '<div class="nav-grid"><button class="nav-card" data-new-incident type="button"><strong>▣ Olay Tutanağı</strong><small>Yeni olay kaydı oluştur</small></button><button class="nav-card" data-incident-history type="button"><strong>▤ Geçmiş Tutanaklar</strong><small>Kaydedilmiş tutanakları görüntüle</small></button></div>'+
 '<section class="card"><h2>Bugünkü Okumalar</h2>'+(readings.length?readings.map(e=>'<div class="record-row"><strong>'+esc(e.pointName||"Kontrol noktası")+'</strong><small>'+localTime(e.occurredAt)+' · '+esc(e.methodLabel||e.method||"")+' · ±'+Math.round(e.accuracy||0)+' m</small></div>').join(""):emptyState("Bugün henüz okuma yok","Nokta doğrulandığında burada görünecek."))+'</section>'+
 (state.patrolView==="history"&&history.length>1?'<section class="card"><h2>Diğer devriyeler</h2>'+history.slice(1).map(h=>'<div class="record-row"><strong>'+esc(h.routeName)+'</strong><small>'+localDate(h.startedAt)+' · '+localTime(h.startedAt)+'</small></div>').join("")+'</section>':"");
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
 return '<button class="text-button" data-back-forms type="button">← Form listesi</button>'+pageHeading("SAHA PERSONELİ · FORM",esc(form.title),"Sürüm "+form.currentVersion+" · Zorunlu soruları yanıtlayın")+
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
 (open.length?open.map(i=>'<section class="card"><span class="tag '+(i.dueAt&&new Date(i.dueAt)<new Date()?"red":"amber")+'">'+esc(i.status)+'</span><h2>'+esc(i.title)+'</h2><p class="subtitle">'+esc(i.description||"")+'</p></section>').join(""):emptyState("Açık sorun yok","Form tetikleyicileriyle açılan uygunsuzluklar burada görünür."));
}
function adminRecordsView(){
 return pageHeading("YÖNETİCİ","Kayıtlar",state.records.length+" form kaydı")+
 (state.records.length?state.records.map(r=>'<section class="card"><h2>'+esc(r.formTitle||"Form kaydı")+'</h2><p class="subtitle">'+esc(r.createdByName||"")+' · '+localDate(r.createdAt)+'</p></section>').join(""):emptyState("Henüz kayıt yok","Tamamlanan formlar burada listelenecek."));
}
function adminTeamView(){
 const active=state.patrols.filter(p=>p.status==="active").length;
 return pageHeading("YÖNETİCİ · HESABIM","Ekip","Demo personel faaliyetleri")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>1</strong><span>Kişi</span></div><div class="stat"><strong>'+active+'</strong><span>Devriyede</span></div><div class="stat"><strong>'+state.tasks.filter(t=>t.status==="completed").length+'</strong><span>Tamam</span></div></div><p class="subtitle">Aşama 3 kapsamında personel ilerleme, son saat ve kaçırıldı durumları bağlanacaktır.</p></section>';
}
function adminAnalyticsView(){
 return pageHeading("YÖNETİCİ · HESABIM","Analitik","Demo veri kapsamı")+
 '<section class="card"><div class="stat-row"><div class="stat"><strong>'+state.records.length+'</strong><span>Kayıt</span></div><div class="stat"><strong>'+state.issues.length+'</strong><span>Sorun</span></div><div class="stat"><strong>'+state.tasks.length+'</strong><span>Görev</span></div></div><p class="subtitle">Skorlar ve dönem grafikleri Aşama 4 iş kurallarıyla üretilecek. Şu an hesaplanmış analitik sonucu gösterilmemektedir.</p></section>';
}
function adminBuildingsView(){
 const b=activeBarracks();
 if(!b)return pageHeading("YÖNETİCİ · BİNALAR","Binalar")+emptyState("Bina tanımlı değil","Demo veri tabanında bina bulunamadı.");
 const points=pointsFor(b.id,state.zone);
 return pageHeading("YÖNETİCİ · BİNALAR","Harita yönetimi","Kışla ve kuşak kontrol noktaları.")+
 '<label class="field"><span>Kışla seç</span><select id="barracks-select">'+state.barracks.map(x=>'<option value="'+x.id+'" '+(x.id===b.id?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+
 '<section class="card"><h2>'+esc(b.name)+' · Genel harita</h2><div class="map-frame main-map"><img src="'+esc(b.map)+'" alt="'+esc(b.name)+' genel haritası"></div></section>'+
 '<div class="tabs"><button class="tab '+(state.zone==="inner"?"active":"")+'" data-zone="inner" type="button">İç Kuşak</button><button class="tab '+(state.zone==="outer"?"active":"")+'" data-zone="outer" type="button">Dış Kuşak</button></div>'+
 '<section class="card"><h2>'+esc(b.name)+' · '+(state.zone==="inner"?"İç Kuşak":"Dış Kuşak")+'</h2><div class="map-frame admin-map" id="map-frame"><img src="'+esc(state.zone==="inner"?b.innerMap:b.outerMap)+'" alt="'+esc(state.zone==="inner"?"İç Kuşak":"Dış Kuşak")+' haritası">'+points.map(p=>'<button class="map-marker admin-marker" data-point="'+p.id+'" style="--x:'+p.x+'%;--y:'+p.y+'%" title="'+esc(p.name)+'" type="button">'+esc(p.code.slice(-2))+'</button>').join("")+'</div><button class="button primary full" id="add-point" type="button" '+(operationPending?"disabled":"")+' style="margin-top:13px">'+(state.addPoint?"Haritada yer seçin":"＋ Kontrol noktası oluştur")+'</button><p class="footer-note">Yeni nokta eklemek için haritada yer seçin. Var olan işaretleri sürükleyerek konumlarını düzenleyebilirsiniz.</p></section>'+
 '<div class="points-head"><h2>Nöbet yerleri</h2><span class="tag">'+points.length+' NOKTA</span></div>'+
 (points.length?'<div class="point-list">'+points.map(p=>'<div class="point-item"><span class="point-bullet">'+esc(p.code.slice(-2))+'</span><div class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · Haritada %'+Number(p.x).toFixed(1)+', %'+Number(p.y).toFixed(1)+'</small></div><button class="icon-button small" data-delete-point="'+p.id+'" type="button" aria-label="'+esc(p.name)+' sil">×</button></div>').join("")+'</div>':emptyState("Bu kuşakta nöbet yeri yok","Haritada konum seçerek ilk noktayı tanımlayın."));
}
function bindStaff(){
 document.querySelectorAll("[data-start-task]").forEach(button=>button.addEventListener("click",()=>startPatrol(button.dataset.startTask)));
 document.querySelectorAll("[data-open-patrol]").forEach(button=>button.addEventListener("click",()=>{state.tab="patrol";state.patrolView="active";render()}));
 document.querySelectorAll("#view [data-open-form]").forEach(button=>button.addEventListener("click",()=>{state.tab="forms";state.selectedFormId=button.dataset.openForm;render()}));
 document.querySelectorAll("[data-back-forms]").forEach(button=>button.addEventListener("click",()=>{state.selectedFormId=null;render()}));
 document.querySelectorAll("[data-patrol-view]").forEach(button=>button.addEventListener("click",()=>{state.patrolView=button.dataset.patrolView;render()}));
}
async function startPatrol(taskId){
 if(operationPending)return;
 const task=state.tasks.find(t=>t.id===taskId&&t.assignedTo===state.staffId);
 if(!task||task.kind!=="patrol")return toast("Başlatılabilecek devriye görevi bulunamadı.");
 if(activePatrol(state.staffId))return toast("Zaten aktif bir devriyen bulunuyor.");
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
   if(!name.trim()||!code.trim())return toast("Ad ve kod boş bırakılamaz.");
   if(state.points.some(p=>p.barracksId===state.barracksId&&p.code.toLocaleLowerCase("tr-TR")===code.trim().toLocaleLowerCase("tr-TR")))return toast("Bu kontrol noktası kodu zaten kullanılıyor.");
   if(operationPending)return;
   operationPending=true;
   try{
    await db.put("points",{id:crypto.randomUUID(),barracksId:state.barracksId,zone:state.zone,name:name.trim(),code:code.trim(),x,y,mgrs:"",nfcTagId:"",qrToken:"DEMO-"+code.trim(),active:true,order:current.length+1});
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
  if(operationPending)return;
  const point=state.points.find(p=>p.id===button.dataset.deletePoint);if(!point)return;
  if(!window.confirm(point.name+" noktası silinsin mi?"))return;
  operationPending=true;
  try{await db.remove("points",point.id);await refresh();render();toast("Kontrol noktası silindi.")}
  catch(error){toast("Nokta silinemedi: "+error.message)}
  finally{operationPending=false}
 }));
}
$("role-switch").addEventListener("click",()=>{state.role=null;state.tab="today";state.selectedFormId=null;render()});
async function init(){
 try{
  await db.open();await seedDemo(db);
  const repo=new DevriyeRepository(db);
  state.userCount=(await repo.listUsers()).length;
  await refresh();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(error=>console.warn("Service worker kayıt hatası:",error));
  render();
 }catch(error){
  $("view").innerHTML='<section class="card"><h1 class="page-title">Uygulama başlatılamadı</h1><p class="subtitle">'+esc(error.message)+'</p></section>';
 }
}
init();
