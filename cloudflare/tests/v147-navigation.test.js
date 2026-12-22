import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {makeWorker} from '../src/worker.js';
import {navigationActor,renderNavigation,navigationStyle} from '../src/navigation.js';
import {renderPage,routes} from '../src/instalasi/ui.js';
const origin='https://test.example';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nav=html=>html.match(/<header id="sipapi-main-nav">[\s\S]*?<\/header>/)?.[0];
const full={name:'<uji>& "abc"',role:'admin',active:true,accessNcp:true,accessApp2:true,accessAsuhan:true,accessSuhu:true};
const keys={database_admin:'database_admin',lab_admin:'lab_admin',kebutuhan:'kebutuhan',kebutuhan_admin:'kebutuhan_admin',katalog:'katalog',rumus:'rumus',home:'home',asuhan:'asuhan',antropometri:'antropometri',suhu_form:'suhu_form',suhu_grafik:'suhu_grafik',admin:'admin',antropometri_admin:'antropometri_admin'};
const urls=['/apps/instalasi?page=home','/apps/ncp','/apps/status-gizi','/apps/instalasi?page=asuhan','/apps/instalasi?page=antropometri','/apps/instalasi?page=suhu_form','/apps/instalasi?page=suhu_grafik','/apps/instalasi?page=admin','/apps/instalasi?page=antropometri_admin','/#manajemen-pengguna','/#keluar'];
test('v147 revised nav uses one shared header, exact active page, escaped identity and logo as only portal shortcut',()=>{
 for(const page of Object.keys(routes)){
  const html=renderPage(page,{...navigationActor(full),databaseInspection:true},'nonce-test');
  const h=nav(html);assert.ok(h,page);
  for(const url of urls){if(url==='/apps/ncp')assert.ok(!h.includes('href="'+url+'"'),page+' hides NCP menu');else assert.ok(h.includes('href="'+url+'"'),page+' '+url);}
  assert.equal((h.match(/aria-current="page"/g)||[]).length,1,page);
  assert.match(h,new RegExp('href="/apps/instalasi\\?page='+keys[page]+'"[^>]*aria-current="page"'));
  assert.match(h,/page=lab_admin"/);assert.match(h,/href="\/apps\/clinical-references"/);
  assert.match(h,/class="sipapi-brand" href="\/" aria-label="Kembali ke halaman utama SI-PAPI GIZI"/);
  assert.doesNotMatch(h,/>Portal SI-PAPI<\/a>|<!--SIPAPI_NAV-->|<uji>/);
  assert.match(h,/&lt;uji&gt;&amp; &quot;abc&quot;/);
  assert.equal((html.match(/id="sipapi-main-nav"/g)||[]).length,1);
  assert.match(html,/id="sipapi-menu-toggle"[^>]*aria-controls="sipapi-module-links"/);
  for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce="nonce-test"/);new Script(m[2]);}
 }
 assert.match(navigationStyle,/@media\(max-width:900px\)/);assert.match(navigationStyle,/@media print\{#sipapi-main-nav/);
});
test('v147 nav groups follow verified exact rights and admin status cannot infer ungranted modules',()=>{
 const authorizations=[
  [{...full,role:'user'},['/#manajemen-pengguna','/apps/instalasi?page=admin','/apps/instalasi?page=antropometri_admin']],
  [{name:'U',active:true,role:'admin',accessNcp:true},urls.slice(2,9)],
  [{name:'U',active:true,role:'user',accessApp2:true},[urls[1],...urls.slice(3,10)]],
  [{name:'U',active:true,role:'user',accessAsuhan:true,accessSuhu:'true'},[urls[1],urls[2],...urls.slice(5,10)]],
 ];
 for(const [p,absent] of authorizations){const h=renderNavigation(navigationActor(p),'home');for(const url of absent)assert.ok(!h.includes('href="'+url+'"'),url);}
 const inactive=navigationActor({...full,active:false});assert.equal(inactive.admin,false);for(const k of ['ncp','app2','asuhan','suhu'])assert.equal(inactive[k],false);
});
test('v147 protected NCP and monitoring render server nav and retain original route permissions and CSP',async()=>{
 let profile={...full};
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'test',verify:async()=>({uid:'u',p:profile})});
 const env={APP_ORIGIN:origin,ASSETS:{fetch:async r=>new Response(read('assets'+new URL(r.url).pathname))}};
 const call=path=>handler(new Request(origin+path,{headers:{Cookie:'test=1'}}),env);
 for(const app of ['ncp','status-gizi']){
  const r=await call('/apps/'+app);assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  const h=await r.text();assert.ok(nav(h));assert.doesNotMatch(h,/<!--SIPAPI_NAV-->/);
  assert.match(nav(h),new RegExp('href="/apps/'+app+'"[^>]*aria-current="page"'));
  assert.match(h,/sipapi-test-warning/);
  assert.match(h,/name="sipapi-user" content="u"/);
 }
 profile={...full,accessApp2:false,accessNcp:true,accessAsuhan:false,accessSuhu:false};
 const r=await call('/apps/ncp');const h=nav(await r.text());assert.ok(h.includes('href="/apps/instalasi?page=home"'));assert.ok(!h.includes('/apps/status-gizi'));assert.ok(!h.includes('page=admin'));
 assert.equal((await call('/apps/status-gizi')).status,303);
 assert.equal((await call('/private/status-gizi.html')).status,404);
});
function portalNavigationHarness(hash='#manajemen-pengguna'){
 const s=read('assets/index.html');
 const code=s.slice(s.indexOf('    function replacePortalFragment('),s.indexOf('    const notifyAdmin='));
 const make=()=>({hidden:false,textContent:'',focusCount:0,focus(){this.focusCount++},attrs:{},setAttribute(k,v){this.attrs[k]=v},classList:{toggle(){}}});
 const nodes=Object.fromEntries(['dashboardMessage','tabApps','tabUsers','appSection','adminSection','logout'].map(k=>[k,make()]));
 let loads=0,replaces=0,hashchange;
 const ctx={location:{hash,pathname:'/',search:''},history:{replaceState:(_state,_title,url)=>{replaces++;ctx.location.hash=new URL(url,origin).hash;}},auth:{currentUser:null},profile:null,profileValid:p=>p?.active===true,adminAllowed:()=>!!ctx.auth.currentUser&&ctx.profile?.active===true&&ctx.profile?.role==='admin',get:k=>nodes[k],activeTab:'apps',adminLoaded:false,loadUsers:()=>{loads++;ctx.adminLoaded=true;},window:{addEventListener:(name,fn)=>{if(name==='hashchange')hashchange=fn;}}};
 runInNewContext(code,ctx);
 return {s,code,ctx,nodes,loads:()=>loads,replaces:()=>replaces,hashchange:()=>hashchange()};
}
test('v147 navigation deep links require verified profile and do not automatically sign out or write',()=>{
 const {s,code,ctx,nodes,loads,replaces}=portalNavigationHarness();
 assert.ok(code.includes('history.replaceState'));assert.doesNotMatch(code,/signOut|backend\(|fetch\(/);
 ctx.openNavigationDestination();assert.equal(replaces(),0);assert.equal(loads(),0);
 ctx.auth.currentUser={uid:'u'};ctx.profile={active:true,role:'user'};ctx.openNavigationDestination();assert.match(nodes.dashboardMessage.textContent,/tidak diberikan/);assert.equal(loads(),0);assert.equal(ctx.location.hash,'');
 ctx.profile.role='admin';ctx.location.hash='#manajemen-pengguna';ctx.openNavigationDestination();assert.equal(ctx.activeTab,'users');assert.equal(loads(),1);assert.equal(ctx.location.hash,'#manajemen-pengguna');
 ctx.location.hash='#keluar';ctx.openNavigationDestination();assert.match(nodes.dashboardMessage.textContent,/tekan tombol Logout/);assert.equal(loads(),1);assert.equal(ctx.location.hash,'');
 assert.match(s,/await ensureSession\(user,true,intent\);if\(stamp!==generation\)return;showDashboard\(user,snap.data\(\)\);const hadDestination=!!location.hash;openNavigationDestination\(\)/);
});
test('user management restores requested tab after cached Firestore snapshot resets permissions, never loads on unverified profile',()=>{
 const {s,ctx,nodes,loads,hashchange}=portalNavigationHarness();
 ctx.auth.currentUser={uid:'u'};ctx.profile={active:true,role:'admin'};ctx.openNavigationDestination();
 assert.equal(ctx.activeTab,'users');assert.equal(nodes.adminSection.hidden,false);assert.equal(nodes.appSection.hidden,true);assert.equal(loads(),1);
 // The production listener clears sensitive UI and profile on an unverified cached snapshot.
 ctx.profile=null;ctx.activeTab='apps';ctx.adminLoaded=false;nodes.adminSection.hidden=true;nodes.appSection.hidden=false;
 ctx.openNavigationDestination(false);assert.equal(loads(),1);assert.equal(nodes.adminSection.hidden,true);
 ctx.profile={active:true,role:'admin'};ctx.openNavigationDestination(false);
 assert.equal(ctx.activeTab,'users');assert.equal(nodes.adminSection.hidden,false);assert.equal(loads(),2);assert.equal(nodes.tabUsers.focusCount,1);
 ctx.openNavigationDestination(false);assert.equal(loads(),2);
 nodes.tabApps.onclick();assert.equal(ctx.location.hash,'');assert.equal(ctx.activeTab,'apps');
 ctx.openNavigationDestination(false);assert.equal(loads(),2);
 nodes.tabUsers.onclick();assert.equal(ctx.location.hash,'#manajemen-pengguna');assert.equal(loads(),3);
 ctx.location.hash='';hashchange();assert.equal(ctx.activeTab,'apps');assert.equal(nodes.adminSection.hidden,true);
 // Confirm the real listener restores intent only after the cached and invalid-profile gates.
 assert.match(s,/if\(next.metadata.fromCache\)\{profile=null;[^\n]+return;\}\s*if\(!next.exists\(\)\|\|!profileValid\(next.data\(\)\)\)\{[^\n]+return;\}\s*showDashboard\(user,next.data\(\)\);openNavigationDestination\(false\);/);
});
test('v147 mobile and dropdown script toggles visibility state, supports Escape and outside click',()=>{
 const findCode=renderNavigation(navigationActor(full),'home').match(/<script>([\s\S]*?)<\/script>/)[1];
 const eventTarget=()=>({handlers:{},addEventListener(k,fn){this.handlers[k]=fn},emit(k,e={}){this.handlers[k]?.(e)}});
 const toggle={...eventTarget(),attrs:{},setAttribute(k,v){this.attrs[k]=v},focus(){document.activeElement=this}};
 const summaryA={focus(){document.activeElement=this}},summaryB={focus(){document.activeElement=this}};
 const mkGroup=s=>({...eventTarget(),open:false,contains(el){return el===s},querySelector(){return s}});
 const A=mkGroup(summaryA),B=mkGroup(summaryB);
 const links={contains(el){return el===A||el===summaryA||el===B||el===summaryB}};
 const root={...eventTarget(),dataset:{},querySelector(s){return s==='#sipapi-menu-toggle'?toggle:links},querySelectorAll(){return [A,B]},contains(el){return el===toggle||links.contains(el)}};
 const document={...eventTarget(),activeElement:toggle,getElementById(){return root}};
 runInNewContext(findCode,{document});
 assert.equal(root.dataset.ready,'true');assert.equal(toggle.attrs['aria-expanded'],'false');
 toggle.emit('click');assert.equal(root.dataset.menuOpen,'true');assert.equal(toggle.attrs['aria-expanded'],'true');
 A.open=true; A.emit('toggle');B.open=true;B.emit('toggle');assert.equal(A.open,false);
 document.activeElement=summaryB;let prevented=false;
 root.emit('keydown',{key:'Escape',preventDefault(){prevented=true}});assert.equal(B.open,false);assert.equal(prevented,true);assert.equal(document.activeElement,summaryB);
 root.emit('keydown',{key:'Escape',preventDefault(){}});assert.equal(toggle.attrs['aria-expanded'],'false');assert.equal(document.activeElement,toggle);
 A.open=true;document.emit('click',{target:{}});assert.equal(A.open,false);
});

test('v147 menu hotfix uses ID specificity: desktop hides toggle, mobile shows toggle and changes links visibility',()=>{
 const mobile=navigationStyle.indexOf('@media(max-width:900px)');
 assert.ok(mobile>0);
 const desktop=navigationStyle.slice(0,mobile);
 const responsive=navigationStyle.slice(mobile,navigationStyle.indexOf('@media(max-width:480px)'));
 // Shared button rule has one ID, one class and one type selector.
 // Two IDs in the toggle-specific rule must outrank the shared display:flex.
 assert.match(desktop,/#sipapi-main-nav \.sipapi-tools button,[^{}]*\{[^{}]*display:flex/);
 assert.match(desktop,/#sipapi-main-nav #sipapi-menu-toggle\{display:none[;}]/);
 assert.match(responsive,/#sipapi-main-nav\[data-ready="true"\] #sipapi-menu-toggle\{display:flex[;}]/);
 assert.match(responsive,/#sipapi-main-nav\[data-ready="true"\]\[data-menu-open="false"\] #sipapi-module-links\{display:none\}/);
 assert.match(responsive,/#sipapi-main-nav\[data-ready="true"\]\[data-menu-open="true"\] #sipapi-module-links\{display:flex\}/);
});

test('Meal Plan top navigation uses only the verified user module ACL, menu visibility and feature flag; NCP remains identical',async()=>{
 const href='href="/apps/mealplan"';
 let profile={...full},permissions=['module'],broken=false,lookups=0;
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'test',verify:async()=>({uid:'verified-u',p:profile})});
 const db={prepare(sql){assert.equal(sql,'SELECT permissions FROM mp147_acl WHERE uid=?');return {bind(uid){assert.equal(uid,'verified-u');return {async first(){lookups++;if(broken)throw Error('D1 unavailable');return permissions===null?null:{permissions:JSON.stringify(permissions)};}};}};}};
 const env={APP_ORIGIN:origin,MEALPLAN_BETA:'true',MEALPLAN_DB:db,ASSETS:{fetch:async r=>new Response(read('assets'+new URL(r.url).pathname))}};
 const call=(path,e=env)=>handler(new Request(e.APP_ORIGIN+path,{headers:{Cookie:'test=1'}}),e);
 const getNav=async(path,e)=>{const response=await call(path,e);assert.equal(response.status,200);return nav(await response.text());};
 for(const page of ['home','asuhan','antropometri','kebutuhan','katalog','suhu_form','admin'])assert.ok((await getNav('/apps/instalasi?page='+page)).includes(href),page);
 assert.ok((await getNav('/apps/status-gizi')).includes(href));
 const count=lookups,ncp=await getNav('/apps/ncp');assert.ok(!ncp.includes(href));assert.equal(lookups,count);
 assert.equal(ncp,await getNav('/apps/ncp',{...env,MEALPLAN_BETA:'false'}));
 // No implicit administrator grant, or grant based on other individual Meal Plan permissions.
 permissions=[];assert.ok(!(await getNav('/apps/instalasi?page=home')).includes(href));
 permissions=['catalog'];assert.ok(!(await getNav('/apps/instalasi?page=home')).includes(href));
 permissions=null;assert.ok(!(await getNav('/apps/instalasi?page=home')).includes(href));
 permissions=['module'];profile={...full,role:'user'};assert.ok((await getNav('/apps/instalasi?page=home')).includes(href));
 const disabledLookups=lookups;assert.ok(!(await getNav('/apps/instalasi?page=home',{...env,MEALPLAN_BETA:'false'})).includes(href));assert.equal(lookups,disabledLookups);
 broken=true;assert.ok(!(await getNav('/apps/instalasi?page=home')).includes(href));assert.ok(!(await getNav('/apps/status-gizi')).includes(href));broken=false;
 const lock={idFromName:()=>1,get:()=>({fetch:async()=>new Response(JSON.stringify({menus:{mealplan:false},catalog:true}))})};
 const hidden={...env,APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',UAT_UI_SETTINGS:'true',INSTALASI_WRITE_LOCK:lock};
 const before=lookups;assert.ok(!(await getNav('/apps/instalasi?page=home',hidden)).includes(href));assert.equal(lookups,before);
 // Navigation is display only. Direct access still requires the existing module ACL.
 permissions=null;assert.equal((await call('/apps/mealplan')).status,303);
 permissions=['module'];assert.equal((await call('/apps/mealplan')).status,200);
});

test('NCP menu remains hidden from the shared navigation without disabling authorised legacy access',async()=>{
 const link='href="/apps/ncp"';const allowed=navigationActor(full);
 for(const view of [...Object.keys(routes),'status-gizi'])assert.ok(!renderNavigation({...allowed,menus:{ncp:true}},view).includes(link),view);
 assert.ok(renderNavigation(allowed,'ncp').includes(link));
 let profile={...full};
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'test',verify:async()=>({uid:'u',p:profile})});
 const env={APP_ORIGIN:origin,ASSETS:{fetch:async r=>new Response(read('assets'+new URL(r.url).pathname))}};
 const call=path=>handler(new Request(origin+path,{headers:{Cookie:'test=1'}}),env);
 const existing=await call('/apps/ncp');assert.equal(existing.status,200);assert.ok(nav(await existing.text()).includes(link));
 profile={...full,accessNcp:false};assert.equal((await call('/apps/ncp')).status,303);
});

test('shared account menu and portal action use Logout label while retaining the existing safe logout destination',()=>{
 const allowed=navigationActor(full);assert.match(renderNavigation(allowed,'home'),/href="\/#keluar">Logout<\/a>/);
 assert.match(read('assets/index.html'),/id="logout">Logout<\/button>/);
 assert.match(renderNavigation(allowed,'ncp'),/href="\/#keluar">Keluar…<\/a>/);
});

test('portal Logout confirms server revocation before announcing success, preserves the active session on failure and avoids duplicate clicks',async()=>{
 const s=read('assets/index.html'),code=s.slice(s.indexOf("    get('logout').onclick=async()=>"),s.indexOf("    for(const [id,permission,path]"));
 const user={uid:'fictive-user'},nodes={logout:{disabled:false},dashboardMessage:{textContent:''}};
 let revokeCalls=0,signOutCalls=0,reply={revoked:true},revokeError,signOutError,pending;
 const messages=[];
 const ctx={auth:{currentUser:user},get:k=>nodes[k],logoutInProgress:false,
  revokeSession:async u=>{assert.equal(u,user);revokeCalls++;if(pending)await pending;if(revokeError)throw revokeError;return reply;},
  A:{async signOut(auth){signOutCalls++;if(signOutError)throw signOutError;auth.currentUser=null;}},
  message:(text,ok=false)=>messages.push({text,ok}),location:{hash:'#manajemen-pengguna'},replacePortalFragment:()=>{ctx.location.hash='';}};
 runInNewContext(code,ctx);
 let release;pending=new Promise(r=>release=r);
 const first=nodes.logout.onclick();assert.equal(nodes.logout.disabled,true);await nodes.logout.onclick();assert.equal(revokeCalls,1);release();await first;pending=null;
 assert.equal(signOutCalls,1);assert.equal(messages.at(-1).ok,true);assert.equal(ctx.location.hash,'');assert.equal(nodes.logout.disabled,false);
 // If no proof of a server-side revocation, local sign-out still occurs, but no false success.
 ctx.auth.currentUser=user;reply={ok:true,revoked:false};await nodes.logout.onclick();assert.equal(signOutCalls,2);assert.match(messages.at(-1).text,/belum dapat dikonfirmasi/);assert.equal(messages.at(-1).ok,false);
 // Network/server failure must not falsely confirm logout or abandon an unrevoked session.
 ctx.auth.currentUser=user;revokeError=Error('offline');await nodes.logout.onclick();assert.equal(signOutCalls,2);assert.equal(ctx.auth.currentUser,user);assert.match(nodes.dashboardMessage.textContent,/belum terkonfirmasi/);assert.equal(nodes.logout.disabled,false);
 // A stale portal cannot revoke a different server account; even local sign-out failure is handled.
 revokeError={status:409};signOutError=Error('local signOut failure');await nodes.logout.onclick();assert.equal(signOutCalls,3);assert.equal(ctx.auth.currentUser,user);assert.match(nodes.dashboardMessage.textContent,/belum terkonfirmasi/);assert.equal(nodes.logout.disabled,false);
 signOutError=null;await nodes.logout.onclick();assert.equal(signOutCalls,4);assert.equal(ctx.auth.currentUser,null);assert.match(messages.at(-1).text,/Sesi server lain tidak diubah/);
 // Concurrent account replacement must never sign out the new account.
 ctx.auth.currentUser=user;reply={revoked:true};revokeError=null;pending=new Promise(r=>release=r);
 const changed=nodes.logout.onclick();ctx.auth.currentUser={uid:'other-user'};release();await changed;
 assert.equal(signOutCalls,4);assert.equal(ctx.auth.currentUser.uid,'other-user');assert.match(nodes.dashboardMessage.textContent,/Akun yang baru aktif tidak diakhiri/);
});
test('staging monitoring menu groups under-five and school-age routes, keeps ACL, exact active page and NCP legacy navigation',()=>{
 const actor={...navigationActor(full),anakRemaja:true};
 const name='Pemantauan Status Gizi Bayi, Anak &amp; Remaja';
 for(const current of ['home','status-gizi','status-gizi-anak-remaja']){
  const h=nav(renderNavigation(actor,current));
  assert.equal(h.split(name).length-1,1);
  assert.match(h,/Neonatus, Bayi &amp; Balita \(usia &lt; 5 tahun\)/);
  assert.match(h,/Anak &amp; Remaja \(usia 5–17 tahun\)/);
  assert.doesNotMatch(h,/Anak &amp; Remaja \(UAT\)/);
  if(current!=='home')assert.match(h,new RegExp('href="/apps/'+current+'"[^>]*aria-current="page"'));
 }
 const legacy=nav(renderNavigation({...actor,anakRemaja:false},'home'));
 assert.ok(!legacy.includes(name));assert.ok(!legacy.includes('/apps/status-gizi-anak-remaja'));assert.match(legacy,/Neonatus &amp; Balita/);
 const ncp=nav(renderNavigation(actor,'ncp'));assert.ok(!ncp.includes(name));assert.ok(!ncp.includes('/apps/status-gizi-anak-remaja'));assert.match(ncp,/Neonatus &amp; Balita/);
 for(const a of [{...actor,app2:false},{...actor,menus:{app2:false}}]){
  const h=nav(renderNavigation(a,'home'));assert.ok(!h.includes('/apps/status-gizi'));assert.ok(!h.includes(name));
 }
 const home=renderPage('home',actor,'n');assert.match(home,/class="btn" href="\/apps\/status-gizi">Neonatus, Bayi &amp; Balita/);assert.match(home,/class="btn" href="\/apps\/status-gizi-anak-remaja">Anak &amp; Remaja/);
 assert.match(home,/<h2>Pemantauan Status Gizi Neonatus dan Balita<\/h2>/);
 assert.doesNotMatch(renderPage('home',{...actor,anakRemaja:false},'n'),/\/apps\/status-gizi-anak-remaja/);
});
test('portal monitoring card only expands for verified staging access, respects disabled menus and clears on loss of access',async()=>{
 const s=read('assets/index.html'),nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:''});return nodes.get(id);};
 const user={uid:'fixture'},ctx={get,profile:{active:true,accessApp2:true},menuConfig:{menus:{}},auth:{currentUser:user},backend:async()=>({enabled:true,allowed:true})};
 runInNewContext(s.slice(s.indexOf('const monitoringMenuTitle='),s.indexOf('function resetDashboard()'))+s.slice(s.indexOf('async function refreshAnakAccess(user)'),s.indexOf('async function refreshMealplanAccess')),ctx);
 await ctx.refreshAnakAccess(user);
 assert.equal(get('anakRemajaLink').hidden,false);assert.equal(get('monitoringTitle').textContent,'Pemantauan Status Gizi Bayi, Anak & Remaja');assert.match(get('app2Btn').textContent,/Balita/);
 ctx.menuConfig.menus.app2=false;ctx.renderMonitoringMenu();assert.equal(get('anakRemajaLink').hidden,true);
 ctx.menuConfig.menus.app2=true;ctx.renderMonitoringMenu();assert.equal(get('anakRemajaLink').hidden,false);
 ctx.backend=async()=>({enabled:false,allowed:true});await ctx.refreshAnakAccess(user);assert.equal(get('anakRemajaLink').hidden,true);assert.equal(get('monitoringTitle').textContent,'Pemantauan Status Gizi Neonatus dan Balita');
 ctx.backend=async()=>({enabled:true,allowed:true});ctx.profile={active:true,accessApp2:false};await ctx.refreshAnakAccess(user);assert.equal(get('anakRemajaLink').hidden,true);
 ctx.profile={active:true,accessApp2:true};ctx.backend=async()=>{throw Error('unavailable');};await ctx.refreshAnakAccess(user);assert.equal(get('anakRemajaLink').hidden,true);
});
