import {canInspectDatabase} from './database-inspection.js';
// Navigation is presentation only. Permissions originate from a verified server profile;
// the existing Worker routes and RPCs independently enforce authorization.
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const path=page=>'/apps/instalasi?page='+page;
export function navigationActor(profile){
 return {name:profile?.name,admin:profile?.active===true&&profile?.role==='admin',
  ncp:profile?.active===true&&profile?.accessNcp===true,app2:profile?.active===true&&profile?.accessApp2===true,
  asuhan:profile?.active===true&&profile?.accessAsuhan===true,suhu:profile?.active===true&&profile?.accessSuhu===true,readOnlyAsuhan:profile?.readOnlyAsuhan===true,readOnlySuhu:profile?.readOnlySuhu===true,readOnlyApp2:profile?.readOnlyApp2===true};
}
export const accessStamp=a=>['admin','ncp','app2','asuhan','suhu','readOnlyAsuhan','readOnlySuhu','readOnlyApp2'].map(k=>a?.[k]===true?'1':'0').join('');
export const navigationStyle=`<style>
#sipapi-main-nav{--nav-bg:#fff;--nav-ink:#19383e;--nav-muted:#48616a;--nav-border:#d9e5e8;--nav-accent:#096b67;--nav-active:#e0f1ee;position:sticky;top:0;z-index:40;grid-column:1/-1;width:100%;max-width:100%;margin:0 0 12px;padding:0;background:var(--nav-bg)!important;color:var(--nav-ink)!important;border-bottom:1px solid var(--nav-border);font:14px/1.45 system-ui,sans-serif;text-align:left;box-shadow:0 3px 16px #16383f12;overflow:visible;border-radius:0;}
#sipapi-main-nav:before,#sipapi-main-nav:after{content:none!important;display:none!important}
html[data-sipapi-theme="dark"] #sipapi-main-nav{--nav-bg:#193238;--nav-ink:#e5f1f0;--nav-muted:#c5dbdc;--nav-border:#476269;--nav-accent:#a1eadc;--nav-active:#23504f;background:var(--nav-bg)!important}
#sipapi-main-nav *,#sipapi-main-nav *:before,#sipapi-main-nav *:after{box-sizing:border-box}
#sipapi-main-nav .sipapi-nav-inner{max-width:1320px;margin:auto;padding:11px 20px 9px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#sipapi-main-nav .sipapi-brand{display:flex;align-items:center;gap:10px;text-decoration:none!important;color:var(--nav-ink)!important;font-size:14px;font-weight:750;white-space:normal;margin:0}
#sipapi-main-nav .sipapi-mark{width:38px;height:38px;flex:0 0 38px;display:grid;place-items:center;background:linear-gradient(145deg,#087e78,#07525b);color:#fff!important;border-radius:11px;font-size:25px;box-shadow:0 3px 8px #08626926}
#sipapi-main-nav .sipapi-brand small{display:block;color:var(--nav-muted);font-size:11px;font-weight:500}
#sipapi-main-nav .sipapi-tools{display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;flex-wrap:wrap}
#sipapi-main-nav .sipapi-tools button,#sipapi-main-nav .sipapi-menu-toggle,#sipapi-main-nav summary,#sipapi-main-nav .sipapi-nav-link{border:1px solid transparent;border-radius:7px;background:transparent!important;color:var(--nav-ink)!important;box-shadow:none;padding:8px 10px;min-height:36px;line-height:1.35;font:650 13px/1.35 system-ui,sans-serif;text-decoration:none!important;text-align:left;width:auto;height:auto;margin:0;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:6px}
#sipapi-main-nav #sipapiTheme{background:#086269!important;color:#fff!important;border:1px solid #519e95!important;margin:0;min-height:36px}
#sipapi-main-nav .sipapi-tools details{max-width:min(240px,44vw)}
#sipapi-main-nav .sipapi-account-name{overflow:hidden;text-overflow:ellipsis;max-width:155px;display:block;color:var(--nav-ink)!important}
#sipapi-main-nav .sipapi-links{display:flex;gap:3px;flex-wrap:wrap;align-items:center;width:100%;border-top:1px solid var(--nav-border);padding-top:8px;min-width:0}
#sipapi-main-nav details{position:relative;border:0;background:transparent!important;margin:0;padding:0;box-shadow:none}
#sipapi-main-nav summary{list-style:none;user-select:none}
#sipapi-main-nav summary::-webkit-details-marker{display:none}
#sipapi-main-nav summary:after{content:"▾";font-size:11px;color:var(--nav-muted)}
#sipapi-main-nav .sipapi-dropdown{position:absolute;z-index:45;top:calc(100% + 4px);left:0;min-width:205px;background:var(--nav-bg)!important;border:1px solid var(--nav-border);box-shadow:0 8px 22px #142b3c26;border-radius:9px;padding:5px}
#sipapi-main-nav .sipapi-account .sipapi-dropdown{left:auto;right:0}
#sipapi-main-nav .sipapi-dropdown a{display:block;white-space:normal;padding:10px 12px;color:var(--nav-ink)!important;margin:0;text-align:left}
#sipapi-main-nav .sipapi-nav-link:hover,#sipapi-main-nav summary:hover,#sipapi-main-nav summary[data-current="true"],#sipapi-main-nav [aria-current="page"]{background:var(--nav-active)!important;color:var(--nav-accent)!important;border-color:var(--nav-border)}
#sipapi-main-nav [aria-current="page"],#sipapi-main-nav summary[data-current="true"]{box-shadow:inset 0 -2px 0 var(--nav-accent)}
#sipapi-main-nav .sipapi-account summary{border:1px solid var(--nav-border)}
#sipapi-main-nav :is(a,button,summary):focus-visible{outline:3px solid #14a393!important;outline-offset:2px}
#sipapi-main-nav #sipapi-menu-toggle{display:none;border-color:var(--nav-border);touch-action:manipulation}
#sipapi-main-nav .sipapi-menu-toggle .sipapi-toggle-icon{font-size:19px;line-height:1}
@media(max-width:900px){
 #sipapi-main-nav{position:relative}
 #sipapi-main-nav .sipapi-nav-inner{padding:8px 12px;gap:8px}
 #sipapi-main-nav[data-ready="true"] #sipapi-menu-toggle{display:flex;min-height:44px}
 #sipapi-main-nav[data-ready="true"][data-menu-open="false"] #sipapi-module-links{display:none}
 #sipapi-main-nav[data-ready="true"][data-menu-open="true"] #sipapi-module-links{display:flex}
 #sipapi-main-nav .sipapi-links{flex-direction:column;align-items:stretch}
 #sipapi-main-nav .sipapi-links .sipapi-nav-link,#sipapi-main-nav .sipapi-links summary{white-space:normal;min-height:44px}
 #sipapi-main-nav .sipapi-links .sipapi-dropdown{position:static;box-shadow:none;min-width:0;margin-left:10px;background:var(--nav-bg)!important}
 #sipapi-main-nav .sipapi-tools{margin-left:auto}
}
@media screen and (max-width:900px){
 #sipapi-main-nav .sipapi-tools button,#sipapi-main-nav #sipapiTheme,#sipapi-main-nav .sipapi-account summary,#sipapi-main-nav .sipapi-dropdown a{min-height:44px}
 #sipapi-main-nav .sipapi-brand{min-width:0;overflow-wrap:anywhere}
 #sipapi-main-nav .sipapi-dropdown{max-width:calc(100vw - 24px);overflow-wrap:anywhere}
}
@media(max-width:480px){
 #sipapi-main-nav .sipapi-nav-inner{align-items:flex-start}
 #sipapi-main-nav .sipapi-brand{flex:1 1 100%}
 #sipapi-main-nav .sipapi-tools{width:100%;justify-content:flex-start}
 #sipapi-main-nav .sipapi-menu-toggle{margin-left:auto}
 #sipapi-main-nav .sipapi-account-name{max-width:105px}
 #sipapi-main-nav .sipapi-account .sipapi-dropdown{left:0;right:auto;min-width:165px}
}
@media print{#sipapi-main-nav,.sipapi-test-warning{display:none!important}}
</style>`;
const navScript=`<script>
(function(){
 const root=document.getElementById('sipapi-main-nav');if(!root)return;
 const toggle=root.querySelector('#sipapi-menu-toggle'),links=root.querySelector('#sipapi-module-links'),groups=[...root.querySelectorAll('details')];
 if(!toggle||!links)return;
 function setMenu(open){root.dataset.menuOpen=String(open);toggle.setAttribute('aria-expanded',String(open));if(!open)for(const group of groups)if(links.contains(group))group.open=false;}
 toggle.addEventListener('click',()=>setMenu(root.dataset.menuOpen!=='true'));
 for(const group of groups)group.addEventListener('toggle',()=>{if(group.open)for(const other of groups)if(other!==group)other.open=false;});
 document.addEventListener('click',e=>{if(!root.contains(e.target))for(const group of groups)group.open=false;});
 root.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const open=groups.find(g=>g.open&&g.contains(document.activeElement));if(open){open.open=false;open.querySelector('summary').focus();e.preventDefault();return;}if(root.dataset.menuOpen==='true'&&links.contains(document.activeElement)){setMenu(false);toggle.focus();e.preventDefault();}});
 root.dataset.ready='true';setMenu(false);
})();
</script>`;
export function renderNavigation(actor={},current=''){
 const exact=k=>actor[k]===true;
 const link=(key,href,label,aria='')=>'<a class="sipapi-nav-link" href="'+href+'"'+(aria?' aria-label="'+aria+'"':'')+(current===key?' aria-current="page"':'')+'>'+label+'</a>';
 const group=(name,items,active=false,extra='')=>'<details class="sipapi-nav-group '+extra+'"><summary'+(active?' data-current="true"':'')+'>'+name+'</summary><div class="sipapi-dropdown">'+items.join('')+'</div></details>';
 const visible=k=>actor.menus?.[k]!==false;
 const items=visible('home')?[link('home',path('home'),'Dashboard')]:[];
 // Keep the legacy NCP self-navigation unchanged inside NCP, but hide its menu everywhere else.
 if(current==='ncp'&&exact('ncp')&&visible('ncp'))items.push(link('ncp','/apps/ncp','NCP Care Pro'));
 if(exact('app2')&&visible('app2')){
  if(current!=='ncp'&&exact('anakRemaja'))items.push(group('Pemantauan Status Gizi Bayi, Anak &amp; Remaja',[
   link('status-gizi','/apps/status-gizi','Neonatus, Bayi &amp; Balita (usia &lt; 5 tahun)','Pemantauan Status Gizi Neonatus dan Balita'),
   link('status-gizi-anak-remaja','/apps/status-gizi-anak-remaja','Anak &amp; Remaja (usia 5–17 tahun)','Pemantauan Status Gizi Anak dan Remaja')
  ],['status-gizi','status-gizi-anak-remaja'].includes(current)));
  else items.push(link('status-gizi','/apps/status-gizi','Neonatus &amp; Balita','Pemantauan Status Gizi Neonatus dan Balita'));
 }
 if(exact('asuhan')&&visible('asuhan'))items.push(link('asuhan',path('asuhan'),actor.pediatricAdime===true?'Asuhan Gizi':'Asuhan Gizi Dewasa'));
 if(exact('asuhan')&&visible('antropometri'))items.push(link('antropometri',path('antropometri'),'Antropometri'));
 if(current!=='ncp'&&exact('asuhan')&&visible('kebutuhan'))items.push(link('kebutuhan',path('kebutuhan'),'Perhitungan Kebutuhan Gizi'));
 if(current!=='ncp'&&exact('mealplan')&&visible('mealplan'))items.push(link('mealplan','/apps/mealplan','Meal Plan'));
 if(actor.catalog!==false&&(exact('ncp')||exact('app2')||exact('asuhan')||exact('suhu'))&&visible('katalog'))items.push(link(current==='rumus'?'rumus':'katalog',path(current==='rumus'?'rumus':'katalog'),'Katalog &amp; Referensi'));
 if(exact('suhu')&&visible('suhu'))items.push(group('Suhu',[link('suhu_form',path('suhu_form'),'Pencatatan Suhu'),link('suhu_grafik',path('suhu_grafik'),'Grafik Suhu')],['suhu_form','suhu_grafik'].includes(current)));
 if(exact('admin')){
  const adminItems=[];
  if(current!=='ncp'&&exact('cmsFoundation'))adminItems.push(link('cms','/cms','CMS Administrator'));
  if(exact('asuhan')||exact('suhu'))adminItems.push(link('admin',path('admin'),exact('suhu')?'Master &amp; batas suhu':'Master Asuhan'));
  if(exact('asuhan'))adminItems.push(link('antropometri_admin',path('antropometri_admin'),'Manajemen Antropometri'));
  if(current!=='ncp'&&exact('asuhan')&&!actor.readOnlyAsuhan)adminItems.push(link('kebutuhan_admin',path('kebutuhan_admin'),'Manajemen Rumus Kebutuhan Gizi'));
  if(current!=='ncp'&&exact('asuhan'))adminItems.push(link('lab_admin',path('lab_admin'),'Manajemen Pemeriksaan Laboratorium'));
  if(current!=='ncp'&&exact('asuhan')&&!actor.readOnlyAsuhan)adminItems.push(link('clinical_refs','/apps/clinical-references','Manajemen eNCPT'));
  if(current!=='ncp'&&canInspectDatabase(actor))adminItems.push(link('database_admin',path('database_admin'),'Manajemen Database &amp; Arsip'));
  adminItems.push(link('users','/#manajemen-pengguna','Manajemen Pengguna'));
  items.push(group('Administrasi',adminItems,['admin','antropometri_admin','kebutuhan_admin','lab_admin','clinical_refs','database_admin'].includes(current)));
 }
 const account=group('<span class="sipapi-account-name">'+escapeHtml(actor.name||'Akun')+'</span>',[link('logout','/#keluar',current==='ncp'?'Keluar…':'Logout')],false,'sipapi-account');
 return '<header id="sipapi-main-nav"><div class="sipapi-nav-inner"><a class="sipapi-brand" href="/" aria-label="Kembali ke halaman utama SI-PAPI GIZI"><span class="sipapi-mark" aria-hidden="true">+</span><span>Instalasi Gizi RSMS<small>SI-PAPI GIZI</small></span></a><div id="sipapi-nav-tools" class="sipapi-tools">'+account+'<button type="button" id="sipapi-menu-toggle" class="sipapi-menu-toggle" aria-controls="sipapi-module-links" aria-expanded="false"><span class="sipapi-toggle-icon" aria-hidden="true">☰</span>Menu</button></div><nav id="sipapi-module-links" class="sipapi-links" aria-label="Navigasi utama">'+items.join('')+'</nav></div></header>'+navScript;
}
