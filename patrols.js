/* Devriye tur yönetimi — yerel demo modülü.
   GPS, koordinat, rota haritası veya otomatik konum doğrulaması kullanmaz. */
(function(){
  "use strict";
  const style = document.createElement("style");
  style.textContent = `
    .tour-grid{display:grid;grid-template-columns:1fr;gap:10px}
    .tour-card{border:1px solid var(--line);border-radius:14px;padding:13px;background:#fffdf8}
    .tour-card h3{margin:0 0 5px}
    .tour-meta{font-size:11px;color:var(--muted);line-height:1.5}
    .tour-progress{height:7px;background:#e9e2d6;border-radius:10px;overflow:hidden;margin:9px 0}
    .tour-progress span{display:block;height:100%;background:var(--green);border-radius:10px}
    .tour-check{display:flex;gap:10px;align-items:flex-start;padding:11px 0;border-bottom:1px solid var(--line)}
    .tour-check:last-child{border-bottom:0}
    .tour-check input{width:20px;min-height:20px;height:20px;margin:1px 0 0;accent-color:var(--green)}
    .tour-check label{margin:0;flex:1;font-size:13px;color:var(--ink);font-weight:650}
    .tour-check small{display:block;font-size:10px;color:var(--muted);font-weight:400;margin-top:3px}
    .gate{position:fixed;inset:0;z-index:50;background:var(--cream);display:flex;align-items:center;justify-content:center;padding:22px}
    .gate-card{width:min(420px,100%);background:var(--paper);border:1px solid var(--line);border-radius:24px;padding:26px 22px;text-align:center;box-shadow:var(--shadow)}
    .gate-logo{width:88px;height:88px;object-fit:contain;margin:4px auto 16px;display:block}
    .gate-title{font-weight:900;letter-spacing:2px;font-size:18px}
    .gate-sub{font-size:10px;letter-spacing:1.5px;color:var(--muted);margin-top:5px}
    .gate-note{font-size:11px;color:var(--muted);line-height:1.5;margin:14px 0}
    @media(min-width:600px){.tour-grid{grid-template-columns:1fr 1fr}}
  `;
  document.head.appendChild(style);

  // Mevcut simgeyi kullanan yerel demo giriş ekranı.
  const gate=document.createElement("section");
  gate.id="entryGate";
  gate.className="gate";
  gate.innerHTML=`
    <div class="gate-card">
      <img class="gate-logo" src="./icon.svg" alt="Devriye Kontrol simgesi">
      <div class="gate-title">DEVRİYE KONTROL</div>
      <div class="gate-sub">KULLANICI GİRİŞİ</div>
      <label for="gateUser" style="text-align:left">Kullanıcı adı</label>
      <input id="gateUser" maxlength="60" autocomplete="username" placeholder="Adınızı girin">
      <button class="btn gold" id="gateEnter">Giriş yap</button>
      <div class="gate-note">Bu ekran prototip kullanıcı seçimi içindir. Parola, sunucu doğrulaması veya gerçek erişim güvenliği sağlamaz.</div>
    </div>`;
  document.body.appendChild(gate);

  const app=document.querySelector(".app");
  if(app) app.id="appShell";
  function enter(){
    const input=document.getElementById("gateUser");
    const name=(input.value||"").trim();
    if(!name){input.focus();return}
    const profile={...(window.cache?.settings||{}),id:"profile",profileName:name};
    if(typeof window.put==="function"){
      window.put("settings",profile).then(()=>{
        if(window.cache) window.cache.settings=profile;
        showApp();
        if(typeof window.msg==="function")window.msg("Kullanıcı oturumu açıldı.");
      }).catch(()=>{showApp()});
    }else showApp();
  }
  function showApp(){
    gate.classList.add("hidden");
    if(app)app.classList.remove("hidden");
    const p=document.getElementById("profileName");
    if(p && !p.value && document.getElementById("gateUser").value)p.value=document.getElementById("gateUser").value.trim();
  }
  document.getElementById("gateEnter").addEventListener("click",enter);
  document.getElementById("gateUser").addEventListener("keydown",e=>{if(e.key==="Enter")enter()});
  if(app)app.classList.add("hidden");

  // Yeni modül ekranı ve alt menü bağlantısı.
  const nav=document.querySelector(".bottom");
  if(nav){
    const b=document.createElement("button");
    b.dataset.screen="patrols";
    b.innerHTML="<span>◉</span>Turlar";
    b.addEventListener("click",()=>go("patrols"));
    const profileButton=nav.querySelector('[data-screen="profile"]');
    nav.insertBefore(b,profileButton||null);
    nav.style.gridTemplateColumns="repeat(7,1fr)";
  }
  const profileScreen=document.getElementById("screen-profile");
  if(profileScreen){
    const section=document.createElement("section");
    section.id="screen-patrols";
    section.className="screen";
    section.innerHTML=`
      <div class="section-label">KULLANICI PANELİ</div>
      <div class="row"><div><h1>Devriye turları</h1><p>Tanımlı kontrol listelerini manuel olarak başlatın, tamamlayın ve geçmişini inceleyin.</p></div><span class="pill gold">Yerel</span></div>
      <div class="card"><div class="row"><h2>Benim turlarım</h2><span class="pill" id="myTourCount">0 kayıt</span></div><div id="myActiveTours"></div></div>
      <div class="card"><div class="row"><h2>Tur şablonları</h2><button class="btn small gold" id="addTourTemplate">＋ Şablon</button></div><div id="tourTemplates" class="tour-grid"></div></div>
      <div class="card"><div class="row"><h2>Tur geçmişi</h2><span class="muted">Son 30 kayıt</span></div><div id="tourHistory"></div></div>
      <div class="notice">Tur kayıtları kullanıcı tarafından manuel olarak başlatılır ve tamamlanır. GPS, canlı personel takibi, koordinat veya otomatik konum doğrulaması kullanılmaz.</div>`;
    profileScreen.parentNode.insertBefore(section,profileScreen);
  }

  // Modülün ihtiyaç duyduğu IndexedDB koleksiyonları ana uygulama DB'sine eklenir.
  // Ana uygulama bu sürümde DB_VERSION=2 ve STORE_NAMES içine patrolTemplates/patrolRuns eklemelidir.
  const originalGo=window.go;
  if(typeof originalGo==="function"){
    window.go=function(name){
      originalGo(name);
      if(name==="patrols")renderPatrols();
    };
  }
  const originalRefresh=window.refresh;
  if(typeof originalRefresh==="function"){
    window.refresh=async function(){
      await originalRefresh();
      renderPatrols();
    };
  }

  const $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const uid=()=> "tour-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);
  const rows=()=>window.cache||{};
  const currentUser=()=>rows().settings?.profileName||"Demo Kullanıcı";
  const templates=()=>Array.isArray(rows().patrolTemplates)?rows().patrolTemplates:[];
  const runs=()=>Array.isArray(rows().patrolRuns)?rows().patrolRuns:[];
  const save=(store,obj)=>window.put(store,obj);
  const modal=(title,html)=>window.openModal(title,html);

  function renderPatrols(){
    if(!$("tourTemplates"))return;
    const mine=runs().filter(r=>r.operator===currentUser());
    $("myTourCount").textContent=mine.length+" kayıt";
    const active=mine.filter(r=>r.status==="Devam ediyor");
    $("myActiveTours").innerHTML=active.length?active.map(runCard).join(""):'<div class="empty">Devam eden turunuz yok.</div>';
    $("tourTemplates").innerHTML=templates().length?templates().map(t=>`
      <div class="tour-card">
        <h3>${esc(t.name)}</h3>
        <div class="tour-meta">${esc(t.description||"Kontrol listesi")} · ${t.items.length} kontrol maddesi</div>
        <div class="actions" style="margin-top:10px">
          <button class="btn small gold" onclick="startTour('${t.id}')">Turu başlat</button>
          <button class="btn small soft" onclick="editTourTemplate('${t.id}')">Düzenle</button>
          <button class="btn small red" onclick="deleteTourTemplate('${t.id}')">Sil</button>
        </div>
      </div>`).join(""):'<div class="empty">Henüz tur şablonu yok. İlk şablonunuzu oluşturun.</div>';
    const history=mine.filter(r=>r.status!=="Devam ediyor").sort((a,b)=>(b.endedAt||b.startedAt).localeCompare(a.endedAt||a.startedAt)).slice(0,30);
    $("tourHistory").innerHTML=history.length?history.map(runCard).join(""):'<div class="empty">Tamamlanmış tur geçmişi bulunmuyor.</div>';
  }
  function runCard(r){
    const total=r.items.length,done=r.items.filter(x=>x.done).length,pct=total?Math.round(done/total*100):0;
    const date=new Date(r.startedAt).toLocaleString("tr-TR");
    return `<div class="tour-card" style="margin-bottom:9px">
      <div class="row"><h3>${esc(r.name)}</h3><span class="pill ${r.status==="Devam ediyor"?"gold":"green"}">${esc(r.status)}</span></div>
      <div class="tour-meta">${esc(r.operator)} · ${date}${r.endedAt?" · Bitiş: "+new Date(r.endedAt).toLocaleString("tr-TR"):""}</div>
      <div class="tour-progress"><span style="width:${pct}%"></span></div>
      <div class="row"><span class="muted">${done}/${total} kontrol tamamlandı</span><button class="btn small soft" onclick="openTourRun('${r.id}')">Ayrıntı</button></div>
    </div>`;
  }
  function templateForm(id){
    const t=templates().find(x=>x.id===id)||{};
    modal(id?"Tur şablonunu düzenle":"Yeni tur şablonu",`
      <label>Tur adı</label><input id="tourName" maxlength="80" value="${esc(t.name||"")}" placeholder="Örn. Genel idari kontrol">
      <label>Açıklama</label><input id="tourDescription" maxlength="180" value="${esc(t.description||"")}" placeholder="İsteğe bağlı açıklama">
      <label>Kontrol maddeleri (her satıra bir madde)</label>
      <textarea id="tourItems" maxlength="3000" rows="7" placeholder="Genel durum kontrolü&#10;Evrak ve kayıt kontrolü&#10;Tesis/ekipman idari kontrolü">${esc((t.items||[]).map(x=>x.text).join("\n"))}</textarea>
      <p class="muted">Genel ve idari kontrol maddeleri kullanın. Konum, koordinat veya operasyonel güzergâh bilgisi eklenmez.</p>
      <button class="btn gold" onclick="saveTourTemplate('${id||""}')">Şablonu kaydet</button>`);
  }
  $("addTourTemplate").addEventListener("click",()=>templateForm(""));
  window.editTourTemplate=id=>templateForm(id);
  window.saveTourTemplate=async id=>{
    const name=$("tourName").value.trim(),description=$("tourDescription").value.trim();
    const items=$("tourItems").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,40);
    if(!name||!items.length){window.msg("Tur adı ve en az bir kontrol maddesi zorunludur.");return}
    const old=templates().find(x=>x.id===id)||{};
    const itemRows=items.map((text,i)=>({id:old.items?.find(x=>x.text===text)?.id||uid(),text}));
    await save("patrolTemplates",{...old,id:id||uid(),name,description,items:itemRows,updatedAt:new Date().toISOString()});
    window.closeModal();await window.refresh();window.msg("Tur şablonu kaydedildi.");
  };
  window.deleteTourTemplate=async id=>{
    const t=templates().find(x=>x.id===id);if(!t||!confirm('"'+t.name+'" şablonu silinsin mi? Eski tur kayıtları korunur.'))return;
    await window.del("patrolTemplates",id);await window.refresh();window.msg("Tur şablonu silindi.");
  };
  window.startTour=id=>{
    const t=templates().find(x=>x.id===id);if(!t)return;
    modal("Devriye turunu başlat",`<p><b>${esc(t.name)}</b></p>
      <label>Görevli kullanıcı</label><input id="tourOperator" maxlength="60" value="${esc(currentUser())}">
      <label>Başlangıç notu (isteğe bağlı)</label><textarea id="tourStartNote" maxlength="400"></textarea>
      <button class="btn gold" onclick="confirmStartTour('${id}')">Turu başlat</button>`);
  };
  window.confirmStartTour=async id=>{
    const t=templates().find(x=>x.id===id),operator=$("tourOperator").value.trim();
    if(!t||!operator){window.msg("Görevli kullanıcı adı zorunludur.");return}
    const run={id:uid(),templateId:t.id,name:t.name,operator,description:t.description||"",startedAt:new Date().toISOString(),endedAt:null,status:"Devam ediyor",startNote:$("tourStartNote").value.trim(),endNote:"",items:t.items.map(x=>({id:uid(),text:x.text,done:false,doneAt:null,note:""}))};
    await save("patrolRuns",run);window.closeModal();await window.refresh();window.msg("Tur başlatıldı. Kontrolleri elle kaydedebilirsiniz.");
  };
  window.openTourRun=id=>{
    const r=runs().find(x=>x.id===id);if(!r)return;
    const done=r.items.filter(x=>x.done).length;
    const items=r.items.map(x=>`
      <div class="tour-check">
        <input type="checkbox" ${x.done?"checked":""} ${r.status!=="Devam ediyor"?"disabled":""} onchange="toggleTourItem('${r.id}','${x.id}',this.checked)">
        <label>${esc(x.text)}<small>${x.done?"Tamamlandı: "+new Date(x.doneAt).toLocaleString("tr-TR"):"Bekliyor"}${x.note?" · "+esc(x.note):""}</small></label>
      </div>`).join("");
    modal("Tur ayrıntısı",`<p><b>${esc(r.name)}</b><br>${esc(r.operator)} · Başlangıç: ${new Date(r.startedAt).toLocaleString("tr-TR")}</p>
      <div class="tour-progress"><span style="width:${r.items.length?Math.round(done/r.items.length*100):0}%"></span></div>
      <p class="muted">${done}/${r.items.length} kontrol tamamlandı</p>${items}
      ${r.status==="Devam ediyor"?`<label>Bitiş notu (isteğe bağlı)</label><textarea id="tourEndNote" maxlength="500">${esc(r.endNote||"")}</textarea><button class="btn gold" onclick="finishTour('${r.id}')">Turu tamamla</button>`: `<div class="notice">Tur tamamlandı. Bitiş: ${new Date(r.endedAt).toLocaleString("tr-TR")}</div><p>${esc(r.endNote||"")}</p>`}`);
  };
  window.toggleTourItem=async(runId,itemId,checked)=>{
    const r=runs().find(x=>x.id===runId);if(!r||r.status!=="Devam ediyor")return;
    const item=r.items.find(x=>x.id===itemId);if(!item)return;
    item.done=!!checked;item.doneAt=checked?new Date().toISOString():null;
    await save("patrolRuns",r);await window.refresh();window.openModal("Kontrol kaydedildi",'<p>Kontrol maddesinin durumu güncellendi.</p><button class="btn gold" onclick="openTourRun(\''+runId+'\')">Tura dön</button>');
  };
  window.finishTour=async id=>{
    const r=runs().find(x=>x.id===id);if(!r)return;
    if(r.items.some(x=>!x.done)){window.msg("Tur tamamlanmadan önce tüm kontrol maddeleri işaretlenmelidir.");return}
    r.status="Tamamlandı";r.endedAt=new Date().toISOString();r.endNote=$("tourEndNote").value.trim();
    await save("patrolRuns",r);window.closeModal();await window.refresh();window.msg("Tur tamamlandı ve geçmişe kaydedildi.");
  };
  // Başlangıç ekranında tur sayıları.
  const oldRenderHome=window.renderHome;
  if(typeof oldRenderHome==="function"){
    window.renderHome=function(){oldRenderHome();const active=runs().filter(r=>r.status==="Devam ediyor").length;const h=document.querySelector("#screen-home .hero");if(h&&!document.getElementById("homeTourSummary")){const el=document.createElement("div");el.id="homeTourSummary";el.style.cssText="margin-top:12px;padding-top:10px;border-top:1px solid #ffffff24;font-size:12px;color:#eee5d2";h.appendChild(el)}const el=$("homeTourSummary");if(el)el.textContent="Devam eden kullanıcı turları: "+active;}
  }
  // İlk render, IndexedDB açılışından sonra ana uygulama yenilendiğinde yapılır.
  setTimeout(()=>{if(sessionStorage.getItem("devriye-demo-entry")==="1")showApp();renderPatrols()},0);
  // Oturum, tarayıcı sekmesi kapanana kadar sürer; gerçek kimlik doğrulaması değildir.
  const originalShowApp=showApp;
  function showAndRemember(){sessionStorage.setItem("devriye-demo-entry","1");originalShowApp()}
  document.getElementById("gateEnter").removeEventListener("click",enter);
  document.getElementById("gateEnter").addEventListener("click",()=>{
    const input=$("gateUser"),name=(input.value||"").trim();if(!name){input.focus();return}
    const p={...(rows().settings||{}),id:"profile",profileName:name};
    if(typeof window.put==="function")window.put("settings",p).then(()=>{if(window.cache)window.cache.settings=p;showAndRemember();if(typeof window.msg==="function")window.msg("Kullanıcı oturumu açıldı.")}).catch(showAndRemember);else showAndRemember();
  });
  document.getElementById("gateUser").addEventListener("keydown",e=>{if(e.key==="Enter")document.getElementById("gateEnter").click()});
  if(sessionStorage.getItem("devriye-demo-entry")==="1")showApp();
})();
