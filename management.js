/* Yerel idari yönetim modülleri: personel, görev ve denetim.
   Bu modül gerçek kimlik doğrulaması veya merkezi eşzamanlama sağlamaz. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const uid=()=> "adm-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);
  const currentUser=()=>cache.settings?.profileName||"Demo Kullanıcı";
  const people=()=>cache.personnel||[];
  const tasks=()=>cache.tasks||[];
  const inspections=()=>cache.inspections||[];
  const save=(store,obj)=>put(store,obj);
  const show=(title,html)=>openModal(title,html);
  const today=()=>new Date().toISOString().slice(0,10);

  const nav=document.querySelector(".bottom");
  if(nav){
    const b=document.createElement("button");
    b.dataset.screen="management";
    b.innerHTML="<span>▤</span>Yönetim";
    b.addEventListener("click",()=>go("management"));
    const profile=nav.querySelector('[data-screen="profile"]');
    nav.insertBefore(b,profile||null);
    nav.style.gridTemplateColumns="repeat(8,1fr)";
    nav.querySelector('[data-screen="profile"]').innerHTML="<span>☷</span>Ayarlar";
  }
  const profileScreen=$("screen-profile");
  if(profileScreen){
    const section=document.createElement("section");
    section.id="screen-management";
    section.className="screen";
    section.innerHTML=`
      <div class="section-label">İDARİ YÖNETİM</div><h1>Yönetim merkezi</h1>
      <div class="card"><div class="row"><h2>Personel kayıtları</h2><button class="btn small gold" id="addPerson">＋ Personel</button></div><div class="muted" id="peopleSummary"></div><div id="peopleList"></div></div>
      <div class="card"><div class="row"><h2>Görev ve faaliyetler</h2><button class="btn small gold" id="addTask">＋ Görev</button></div><div class="muted" id="taskSummary"></div><div id="taskList"></div></div>
      <div class="card"><div class="row"><h2>Denetim kayıtları</h2><button class="btn small gold" id="addInspection">＋ Denetim</button></div><div class="muted" id="inspectionSummary"></div><div id="inspectionList"></div></div>
      <div class="card"><h2>Veri ve erişim notu</h2><p>Bu sürüm tek tarayıcıda yerel demo verisi tutar. Kullanıcı adı ekranı oturum seçimi sağlar; parola doğrulaması, gerçek rol tabanlı erişim veya cihazlar arası senkronizasyon sağlamaz.</p></div>`;
    profileScreen.parentNode.insertBefore(section,profileScreen);
  }

  const originalGo=window.go;
  if(typeof originalGo==="function")window.go=function(name){originalGo(name);if(name==="management")renderManagement();};
  const originalRefresh=window.refresh;
  if(typeof originalRefresh==="function")window.refresh=async function(){await originalRefresh();renderManagement();renderMyTasks();};

  function renderManagement(){
    if(!$("peopleList"))return;
    $("peopleSummary").textContent=people().length+" kayıtlı personel";
    $("peopleList").innerHTML=people().length?people().slice().sort((a,b)=>a.name.localeCompare(b.name,"tr")).map(p=>`
      <div class="item"><div class="row"><div><strong>${esc(p.name)}</strong><small>${esc(p.role||"Görev belirtilmedi")} · ${esc(p.unit||"Birim belirtilmedi")}</small></div><span class="pill ${p.active?"green":"red"}">${p.active?"Aktif":"Pasif"}</span></div>
      <div class="actions" style="margin-top:7px"><button class="btn small soft" onclick="editPerson('${p.id}')">Düzenle</button><button class="btn small ${p.active?"red":"gold"}" onclick="togglePerson('${p.id}')">${p.active?"Pasifleştir":"Etkinleştir"}</button></div></div>`).join(""):'<div class="empty">Henüz personel kaydı yok.</div>';

    const sorted=tasks().slice().sort((a,b)=>(a.dueDate||"9999").localeCompare(b.dueDate||"9999"));
    const open=sorted.filter(t=>t.status!=="Tamamlandı").length;
    $("taskSummary").textContent=sorted.length+" görev · "+open+" açık";
    $("taskList").innerHTML=sorted.length?sorted.map(t=>taskHTML(t)).join(""):'<div class="empty">Henüz görev oluşturulmadı.</div>';

    $("inspectionSummary").textContent=inspections().length+" denetim kaydı";
    $("inspectionList").innerHTML=inspections().slice().sort((a,b)=>b.date.localeCompare(a.date)).map(i=>`
      <div class="item"><div class="row"><div><strong>${esc(i.title)}</strong><small>${esc(i.date)} · ${esc(i.inspector)}</small></div><span class="pill ${i.status==="Tamamlandı"?"green":"gold"}">${esc(i.status)}</span></div><small>${esc(i.items.filter(x=>x.done).length)}/${i.items.length} kontrol maddesi tamamlandı</small>
      <div class="actions" style="margin-top:7px"><button class="btn small soft" onclick="openInspection('${i.id}')">Ayrıntı</button></div></div>`).join("")||'<div class="empty">Henüz denetim kaydı yok.</div>';
  }
  function taskHTML(t){
    const overdue=t.status!=="Tamamlandı"&&t.dueDate&&t.dueDate<today();
    return `<div class="item"><div class="row"><div><strong>${esc(t.title)}</strong><small>${esc(t.assignee)} · Son tarih: ${esc(t.dueDate||"Belirtilmedi")}</small></div><span class="pill ${t.status==="Tamamlandı"?"green":overdue?"red":"gold"}">${overdue?"Gecikti":esc(t.status)}</span></div>
      <small>Öncelik: ${esc(t.priority)}${t.description?" · "+esc(t.description):""}</small>
      <div class="actions" style="margin-top:7px"><button class="btn small ${t.status==="Tamamlandı"?"soft":"gold"}" onclick="toggleTask('${t.id}')">${t.status==="Tamamlandı"?"Yeniden aç":"Tamamla"}</button><button class="btn small soft" onclick="editTask('${t.id}')">Düzenle</button></div></div>`;
  }
  function personForm(id){
    const p=people().find(x=>x.id===id)||{};
    show(id?"Personel kaydını düzenle":"Personel ekle",`
      <label>Ad soyad</label><input id="personName" maxlength="80" value="${esc(p.name||"")}">
      <label>Görev / unvan</label><input id="personRole" maxlength="80" value="${esc(p.role||"")}">
      <label>Birim</label><input id="personUnit" maxlength="80" value="${esc(p.unit||"")}">
      <button class="btn gold" onclick="savePerson('${id||""}')">Kaydet</button>`);
  }
  $("addPerson").addEventListener("click",()=>personForm(""));
  window.editPerson=id=>personForm(id);
  window.savePerson=async id=>{
    const name=$("personName").value.trim();if(!name){msg("Personel adı zorunludur.");return}
    const old=people().find(x=>x.id===id)||{};
    await save("personnel",{...old,id:id||uid(),name,role:$("personRole").value.trim(),unit:$("personUnit").value.trim(),active:old.active!==false,updatedAt:new Date().toISOString()});
    closeModal();await refresh();msg("Personel kaydı kaydedildi.");
  };
  window.togglePerson=async id=>{
    const p=people().find(x=>x.id===id);if(!p)return;
    await save("personnel",{...p,active:!p.active,updatedAt:new Date().toISOString()});await refresh();msg("Personel durumu güncellendi.");
  };

  function taskForm(id){
    const t=tasks().find(x=>x.id===id)||{};
    const assignees=[...new Set([currentUser(),...people().filter(p=>p.active).map(p=>p.name)])];
    show(id?"Görevi düzenle":"Yeni görev oluştur",`
      <label>Görev başlığı</label><input id="taskTitle" maxlength="100" value="${esc(t.title||"")}">
      <label>Açıklama</label><textarea id="taskDescription" maxlength="500">${esc(t.description||"")}</textarea>
      <label>Sorumlu</label><input id="taskAssignee" list="taskPeople" maxlength="80" value="${esc(t.assignee||currentUser())}"><datalist id="taskPeople">${assignees.map(n=>'<option value="'+esc(n)+'"></option>').join("")}</datalist>
      <label>Son tarih</label><input id="taskDue" type="date" value="${esc(t.dueDate||today())}">
      <label>Öncelik</label><select id="taskPriority"><option ${t.priority==="Düşük"?"selected":""}>Düşük</option><option ${!t.priority||t.priority==="Normal"?"selected":""}>Normal</option><option ${t.priority==="Yüksek"?"selected":""}>Yüksek</option><option ${t.priority==="Acil"?"selected":""}>Acil</option></select>
      <button class="btn gold" onclick="saveTask('${id||""}')">Görevi kaydet</button>`);
  }
  $("addTask").addEventListener("click",()=>taskForm(""));
  window.editTask=id=>taskForm(id);
  window.saveTask=async id=>{
    const title=$("taskTitle").value.trim(),assignee=$("taskAssignee").value.trim();
    if(!title||!assignee){msg("Görev başlığı ve sorumlu zorunludur.");return}
    const old=tasks().find(x=>x.id===id)||{};
    await save("tasks",{...old,id:id||uid(),title,description:$("taskDescription").value.trim(),assignee,dueDate:$("taskDue").value,priority:$("taskPriority").value,status:old.status||"Bekliyor",createdAt:old.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()});
    closeModal();await refresh();msg("Görev kaydedildi.");
  };
  window.toggleTask=async id=>{
    const t=tasks().find(x=>x.id===id);if(!t)return;
    await save("tasks",{...t,status:t.status==="Tamamlandı"?"Bekliyor":"Tamamlandı",completedAt:t.status==="Tamamlandı"?null:new Date().toISOString(),updatedAt:new Date().toISOString()});
    await refresh();msg("Görev durumu güncellendi.");
  };

  $("addInspection").addEventListener("click",()=>inspectionForm(""));
  function inspectionForm(){
    show("Denetim kaydı oluştur",`
      <label>Denetim başlığı</label><input id="inspectionTitle" maxlength="100" placeholder="Genel idari kontrol">
      <label>Denetimi yapan</label><input id="inspectionInspector" maxlength="80" value="${esc(currentUser())}">
      <label>Tarih</label><input id="inspectionDate" type="date" value="${today()}">
      <label>Kontrol maddeleri (her satıra bir madde)</label><textarea id="inspectionItems" rows="6" maxlength="3000" placeholder="Kayıtların güncelliği&#10;İdari evrak düzeni&#10;Genel tesis düzeni"></textarea>
      <button class="btn gold" onclick="saveInspection()">Denetimi kaydet</button>`);
  }
  window.saveInspection=async()=>{
    const title=$("inspectionTitle").value.trim(),inspector=$("inspectionInspector").value.trim();
    const items=$("inspectionItems").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,40);
    if(!title||!inspector||!items.length){msg("Başlık, denetleyen ve kontrol maddeleri zorunludur.");return}
    await save("inspections",{id:uid(),title,inspector,date:$("inspectionDate").value||today(),status:"Devam ediyor",items:items.map(text=>({id:uid(),text,done:false})),createdAt:new Date().toISOString()});
    closeModal();await refresh();msg("Denetim kaydı oluşturuldu.");
  };
  window.openInspection=id=>{
    const x=inspections().find(i=>i.id===id);if(!x)return;
    show("Denetim ayrıntısı",`<p><b>${esc(x.title)}</b><br>${esc(x.inspector)} · ${esc(x.date)}</p>
      ${x.items.map(i=>`<div class="tour-check"><input type="checkbox" ${i.done?"checked":""} ${x.status==="Tamamlandı"?"disabled":""} onchange="toggleInspectionItem('${x.id}','${i.id}',this.checked)"><label>${esc(i.text)}</label></div>`).join("")}
      ${x.status==="Tamamlandı"?'<div class="notice">Denetim tamamlandı.</div>':'<button class="btn gold" onclick="completeInspection(&quot;'+x.id+'&quot;)">Denetimi tamamla</button>'}`);
  };
  window.toggleInspectionItem=async(id,itemId,checked)=>{
    const x=inspections().find(i=>i.id===id);if(!x||x.status==="Tamamlandı")return;
    const item=x.items.find(i=>i.id===itemId);if(!item)return;item.done=!!checked;
    await save("inspections",x);await refresh();window.openInspection(id);
  };
  window.completeInspection=async id=>{
    const x=inspections().find(i=>i.id===id);if(!x)return;
    if(x.items.some(i=>!i.done)){msg("Denetimi kapatmadan önce tüm maddeleri işaretleyin.");return}
    x.status="Tamamlandı";x.completedAt=new Date().toISOString();await save("inspections",x);closeModal();await refresh();msg("Denetim tamamlandı.");
  };

  function renderMyTasks(){
    const screen=$("screen-patrols");if(!screen)return;
    let card=$("myTasksCard");
    if(!card){card=document.createElement("div");card.className="card";card.id="myTasksCard";card.innerHTML='<div class="row"><h2>Görevlerim</h2><span class="pill" id="myTaskCount">0</span></div><div id="myTasksList"></div>';const first=screen.querySelector(".card");screen.insertBefore(card,first||screen.firstChild)}
    const mine=tasks().filter(t=>t.assignee.toLocaleLowerCase("tr-TR")===currentUser().toLocaleLowerCase("tr-TR"));
    $("myTaskCount").textContent=mine.filter(t=>t.status!=="Tamamlandı").length+" açık";
    $("myTasksList").innerHTML=mine.length?mine.map(t=>taskHTML(t)).join(""):'<div class="empty">Adınıza atanmış görev bulunmuyor.</div>';
  }
  const oldHome=window.renderHome;
  if(typeof oldHome==="function")window.renderHome=function(){
    oldHome();
    const h=document.querySelector("#screen-home .hero");
    if(h&&!$("adminSummary")){const el=document.createElement("div");el.id="adminSummary";el.style.cssText="margin-top:8px;font-size:11px;color:#eee5d2";h.appendChild(el)}
    if($("adminSummary"))$("adminSummary").textContent="Açık görev: "+tasks().filter(t=>t.status!=="Tamamlandı").length+" · Bekleyen denetim: "+inspections().filter(i=>i.status!=="Tamamlandı").length;
  };
  setTimeout(()=>{renderManagement();renderMyTasks()},0);
})();