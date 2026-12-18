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
const keys={home:'home',asuhan:'asuhan',antropometri:'antropometri',suhu_form:'suhu_form',suhu_grafik:'suhu_grafik',admin:'admin',antropometri_admin:'antropometri_admin'};
const urls=['/apps/instalasi?page=home','/apps/ncp','/apps/status-gizi','/apps/instalasi?page=asuhan','/apps/instalasi?page=antropometri','/apps/instalasi?page=suhu_form','/apps/instalasi?page=suhu_grafik','/apps/instalasi?page=admin','/apps/instalasi?page=antropometri_admin','/#manajemen-pengguna','/#keluar'];
test('v147 revised nav uses one shared header, exact active page, escaped identity and logo as only portal shortcut',()=>{
 for(const page of Object.keys(routes)){
  const html=renderPage(page,navigationActor(full),'nonce-test');
  const h=nav(html);assert.ok(h,page);
  for(const url of urls)assert.ok(h.includes('href="'+url+'"'),page+' '+url);
  assert.equal((h.match(/aria-current="page"/g)||[]).length,1,page);
  assert.match(h,new RegExp('href="/apps/instalasi\\?page='+keys[page]+'"[^>]*aria-current="page"'));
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
test('v147 navigation deep links require verified profile and do not automatically sign out or write',()=>{
 const s=read('assets/index.html');
 const code=s.slice(s.indexOf('    function openNavigationDestination()'),s.indexOf("    window.addEventListener('hashchange',openNavigationDestination)"));
 assert.ok(code.includes('history.replaceState'));assert.doesNotMatch(code,/signOut|backend\(|fetch\(/);
 const nodes={dashboardMessage:{textContent:''},tabUsers:{focus:()=>{}},logout:{focus:()=>{}}};
 let tabs=[],replaces=0;const ctx={location:{hash:'#manajemen-pengguna',pathname:'/',search:''},history:{replaceState:()=>replaces++},auth:{currentUser:null},profile:null,profileValid:p=>p?.active===true,adminAllowed:()=>ctx.profile?.role==='admin',selectTab:t=>tabs.push(t),get:k=>nodes[k]};
 runInNewContext(code,ctx);ctx.openNavigationDestination();assert.equal(replaces,0);assert.deepEqual(tabs,[]);
 ctx.auth.currentUser={uid:'u'};ctx.profile={active:true,role:'user'};ctx.openNavigationDestination();assert.match(nodes.dashboardMessage.textContent,/tidak diberikan/);assert.deepEqual(tabs,[]);
 ctx.profile.role='admin';ctx.openNavigationDestination();assert.deepEqual(tabs,['users']);
 ctx.location.hash='#keluar';ctx.openNavigationDestination();assert.match(nodes.dashboardMessage.textContent,/tekan tombol Keluar/);assert.deepEqual(tabs,['users']);
 assert.match(s,/await ensureSession\(user,true,intent\);if\(stamp!==generation\)return;showDashboard\(user,snap.data\(\)\);openNavigationDestination\(\)/);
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
