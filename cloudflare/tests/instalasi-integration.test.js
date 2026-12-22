import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {makeWorker,InstalasiWriteLock} from '../src/worker.js';
import {profileFromFields} from '../src/auth.js';
import {Problem,json} from '../src/errors.js';
import {instalasiActor,instalasiEnv} from '../src/instalasi/routes.js';
import {executeRpc} from '../src/instalasi/data.js';
import {GoogleSheetsClient,googleToken} from '../src/instalasi/google.js';

const origin='https://si-papi-gizi.example.workers.dev';
const p=(extras={})=>({name:'Tester',role:'user',active:true,accessNcp:false,accessApp2:false,...extras});
const who=(extras={})=>({uid:'uid-real',p:p(extras)});
const env={APP_ORIGIN:origin,SIPAPI_SHEET_ID:'status_test_sheet_001',GOOGLE_SHEETS_CREDENTIALS_V2:'old-secret',INSTALASI_GOOGLE_CREDENTIALS:'new-secret',INSTALASI_ASUHAN_SHEET_ID:'asuhan_test_sheet_001',INSTALASI_SUHU_SHEET_ID:'suhu_test_sheet_001'};
const realUid='uid-real';
function setup(extras={},authenticated=true,{registry=true,binding=true}={}){
 let calls=[],forwarded=[],resolution=[],assets=[];
 let current=who(extras);
 const e={...env,ASSETS:{fetch:async(req)=>{assets.push(new URL(req.url).pathname);return new Response('old protected page');}},SHEETS_DB:{idFromName:n=>n,get:()=>({fetch:async()=>json({ok:true})})},...(binding?{INSTALASI_WRITE_LOCK:{idFromName:n=>n,get:n=>({fetch:async(url,opts)=>{forwarded.push({n,url,...JSON.parse(opts.body)});return json({result:{success:true}});}})}}:{})};
 const h=makeWorker({sessionControl:async()=>({remember:true}),read:async raw=>{if(!raw||!authenticated)throw new Problem(401,'unauth');return 'verified-token';},verify:async()=>current,resolveActor:async uid=>{resolution.push(uid);if(!registry)throw new Problem(409,'Username belum diatur.');return {uid,username:'real.user'};},executeInstalasi:async(method,args,actor,config,opts)=>{calls.push({method,args,actor,config,opts});return {success:true};}});
 const call=(path,{method='GET',body,headers={},auth=true}={})=>h(new Request(origin+path,{method,headers:{...(auth?{Cookie:'x=1'}:{}),...(method==='POST'?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),e);
 const rpc=(method,args=[],opts={})=>call('/api/instalasi/rpc/'+method,{method:'POST',body:{args},...opts});
 return {call,rpc,calls,forwarded,resolution,assets,setProfile:extras=>{current=who(extras);}};
}
test('new permissions are explicit booleans; old profiles/admins get no new access',()=>{
 const fields={name:{stringValue:'Tester'},role:{stringValue:'admin'},active:{booleanValue:true},accessNcp:{booleanValue:true},accessApp2:{booleanValue:false}};
 const old=profileFromFields(fields);assert.equal(old.accessAsuhan,false);assert.equal(old.accessSuhu,false);
 assert.throws(()=>instalasiActor({uid:realUid,p:old}),{status:403});
 const granted=profileFromFields({...fields,accessAsuhan:{booleanValue:true},accessSuhu:{stringValue:'true'}});
 assert.deepEqual(instalasiActor({uid:realUid,p:granted}),{uid:realUid,name:'Tester',asuhan:true,suhu:false,admin:true});
 assert.throws(()=>instalasiActor(who({active:false,accessSuhu:true})),{status:403});
});
test('protected new pages: session, explicit rights, wrong page, no public asset paths',async()=>{
 const u=setup({accessAsuhan:true});
 assert.equal((await u.call('/apps/instalasi',{auth:false})).status,303);
 assert.equal((await u.call('/apps/instalasi?page=asuhan')).status,200);
 assert.equal((await u.call('/apps/instalasi?page=suhu_form')).status,403);
 assert.equal((await u.call('/apps/instalasi?page=suhu_grafik')).status,403);
 assert.equal((await u.call('/apps/instalasi?page=admin')).status,403);
 assert.equal((await u.call('/apps/instalasi?page=antropometri_admin')).status,403);
 const onlySuhuAdmin=setup({role:'admin',accessSuhu:true});assert.equal((await onlySuhuAdmin.call('/apps/instalasi?page=antropometri_admin')).status,403);
 assert.equal((await u.call('/apps/instalasi?page=constructor')).status,404);
 for(const path of ['/private/instalasi.html','/web/instalasi/IndexAsuhan.html','/src/instalasi/core.js','/apps/instalasi/IndexAsuhan.html','/instalasi-write'])assert.equal((await u.call(path)).status,404,path);
 assert.equal(u.assets.length,0);
 const no=setup({role:'admin'});assert.equal((await no.call('/apps/instalasi')).status,303);
});
test('separate role-scoped dashboard, CSP nonces, sanitized name, back navigation',async()=>{
 const u=setup({accessSuhu:true,name:'<script>alert(1)</script>'});
 const r=await u.call('/apps/instalasi');
 assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.match(r.headers.get('X-Frame-Options'),/DENY/);
 const csp=r.headers.get('Content-Security-Policy');const nonce=csp.match(/script-src 'nonce-([^']+)'/)[1];
 const h=await r.text();assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!h.includes('<script>alert(1)</script>'));
 assert.ok(h.includes('href="/apps/instalasi?page=suhu_form"'));assert.ok(!h.includes('href="/apps/instalasi?page=asuhan"'));assert.ok(h.includes('class="sipapi-brand" href="/"'));assert.doesNotMatch(h,/>Portal SI-PAPI<\/a>/);
 assert.doesNotMatch(h,/<!--(?:ROLE:|\/ROLE|INCLUDE:|USER_NAME)|cloudflareaccess|\/cdn-cgi\/access\/logout/);
 for(const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],new RegExp('nonce="'+nonce+'"'));new vm.Script(m[2]);}
 assert.doesNotMatch(csp,/unsafe-eval|script-src[^;]*unsafe-inline/);
 const head=await u.call('/apps/instalasi',{method:'HEAD'});assert.equal(await head.text(),'');
});
test('read and write endpoint authorization, revoked right and module separation',async()=>{
 const u=setup({accessSuhu:true});
 assert.equal((await u.rpc('getAppData',[],{auth:false})).status,401);
 assert.equal((await u.rpc('getRiwayatDewasa')).status,403);
 assert.equal((await u.rpc('hitungGiziDewasa',[{}])).status,403);
 assert.equal((await u.rpc('getConfigurationStatus')).status,403);
 assert.equal(u.calls.length,0);assert.equal(u.forwarded.length,0);
 assert.equal((await u.rpc('getAppData')).status,200);assert.equal(u.calls[0].actor.suhu,true);assert.equal(u.calls[0].actor.asuhan,false);assert.equal(u.calls[0].opts.write,false);
 u.setProfile({accessSuhu:false,role:'admin'});assert.equal((await u.rpc('getAppData')).status,403);assert.equal(u.calls.length,1);
});
test('new RPC enforces method, CSRF, JSON type, body limit and exact operation whitelist',async()=>{
 const u=setup({accessAsuhan:true});
 for(const [status,promise] of [
 [405,u.call('/api/instalasi/rpc/getDaftarRuangan')],
 [403,u.rpc('getDaftarRuangan',[],{headers:{Origin:'https://evil.invalid'}})],
 [403,u.rpc('getDaftarRuangan',[],{headers:{'Sec-Fetch-Site':'cross-site'}})],
 [415,u.rpc('getDaftarRuangan',[],{headers:{'Content-Type':'text/plain'}})],
 [413,u.rpc('getDaftarRuangan',['x'.repeat(66000)])],
 [404,u.rpc('constructor')],
 [404,u.rpc('toString')],
 [400,u.rpc('getDaftarRuangan',[1])],
 [400,u.call('/api/instalasi/rpc/getDaftarRuangan',{method:'POST',body:{}})]
 ])assert.equal((await promise).status,status);
 assert.equal(u.calls.length,0);assert.equal(u.forwarded.length,0);
});
test('write uses private lock and server-resolved attribution; missing registry/binding blocks write',async()=>{
 const u=setup({accessAsuhan:true,accessSuhu:false});
 const r=await u.rpc('hitungGiziDewasa',[{username:'forged'}],{body:{args:[{username:'forged'}],actor:{uid:'evil',username:'fake',suhu:true}}});
 assert.equal(r.status,200);assert.deepEqual(u.resolution,[realUid]);assert.equal(u.forwarded.length,1);assert.equal(u.calls.length,0);
 const out=u.forwarded[0];assert.equal(out.n,'sipapi-instalasi-writer-v1');assert.equal(out.url,'https://internal.invalid/instalasi-write');assert.deepEqual(out.actor,{uid:realUid,name:'Tester',username:'real.user',asuhan:true,suhu:false,admin:false});
 const no=setup({accessAsuhan:true},true,{registry:false});assert.equal((await no.rpc('hitungGiziDewasa',[{}])).status,409);assert.equal(no.forwarded.length,0);
 const lock=setup({accessAsuhan:true},true,{binding:false});assert.equal((await lock.rpc('hitungGiziDewasa',[{}])).status,503);
});
test('private Durable Object serialization, rechecks write role and cannot dispatch reads',async()=>{
 let active=0,max=0,seen=[];
 const lock=new InstalasiWriteLock({},env,{execute:async(method,args,actor,cfg,opts)=>{active++;max=Math.max(max,active);seen.push({method,actor,cfg,opts});await new Promise(r=>setTimeout(r,5));active--;return {success:true};}});
 const actor={uid:realUid,name:'Tester',username:'real.user',asuhan:true,suhu:false,admin:false};
 const call=(method,args=[{}],a=actor,path='/instalasi-write')=>lock.fetch(new Request('https://internal.invalid'+path,{method:'POST',body:JSON.stringify({method,args,actor:a})}));
 const rs=await Promise.all([call('hitungGiziDewasa'),call('hitungGiziDewasa')]);assert.ok(rs.every(r=>r.status===200));assert.equal(max,1);assert.equal(seen.length,2);assert.ok(seen.every(x=>x.opts.write===true));
 for(const res of [await call('getRiwayatDewasa',[]),await call('saveTemperatureRecord'),await call('hitungGiziDewasa',[{}],{...actor,username:'bad username'}),await call('hitungGiziDewasa',[{}],actor,'/other')])assert.equal(res.status,403);
 assert.equal(seen.length,2);
});
test('new database config is separate and never uses old Status Gizi secret or sheet',async()=>{
 const cfg=instalasiEnv(env);assert.equal(cfg.GOOGLE_SERVICE_ACCOUNT_JSON,'new-secret');assert.equal(cfg.ASUHAN_SPREADSHEET_ID,env.INSTALASI_ASUHAN_SHEET_ID);assert.equal(cfg.TEMP_SPREADSHEET_ID,env.INSTALASI_SUHU_SHEET_ID);
 const missing=instalasiEnv({SIPAPI_SHEET_ID:env.SIPAPI_SHEET_ID,GOOGLE_SHEETS_CREDENTIALS_V2:'old-secret'});assert.equal(missing.GOOGLE_SERVICE_ACCOUNT_JSON,undefined);assert.equal(missing.ASUHAN_SPREADSHEET_ID,undefined);
 const colliding={...cfg,ASUHAN_SPREADSHEET_ID:env.SIPAPI_SHEET_ID};let calls=0;
 await assert.rejects(executeRpc('getDaftarRuangan',[],{uid:realUid,name:'Tester',asuhan:true,suhu:false},colliding,{client:{metadata:async()=>{calls++;}}}),{status:503});assert.equal(calls,0);
});
test('Google credential OAuth signature is scoped, sheet requests typed, no cross-host ID',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64');
 const cred={type:'service_account',client_email:'instalasi@demo-project.iam.gserviceaccount.com',private_key_id:'fake',private_key:'-----BEGIN PRIVATE KEY-----\n'+key+'\n-----END PRIVATE KEY-----'};
 const cfg={GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify(cred)};let writes=0;
 const fetcher=async function(raw,opts){
  assert.equal(this,undefined,'fetch callback must not receive client as this');
  const url=new URL(raw);
  if(url.hostname==='oauth2.googleapis.com'){
   const [h,p,s]=new URLSearchParams(opts.body).get('assertion').split('.');const claims=JSON.parse(Buffer.from(p,'base64url'));assert.equal(claims.scope,'https://www.googleapis.com/auth/spreadsheets');assert.equal(claims.iss,cred.client_email);assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pair.publicKey,Buffer.from(s,'base64url'),new TextEncoder().encode(h+'.'+p)));
   return json({access_token:'synthetic-token',expires_in:3600});
  }
  assert.equal(url.hostname,'sheets.googleapis.com');assert.equal(opts.headers.Authorization,'Bearer synthetic-token');
  if(opts.method==='POST'){writes++;assert.equal(JSON.parse(opts.body).requests[0].appendCells.rows[0].values[0].userEnteredValue.stringValue,'=1+1');}
  return json({sheets:[]});
 };
 assert.equal(await googleToken(cfg,fetcher),'synthetic-token');
 const client=new GoogleSheetsClient(cfg,fetcher);
 await client.batchUpdate('fake_sheet_id_1234',[{appendCells:{rows:[{values:[{userEnteredValue:{stringValue:'=1+1'}}]}]}}]);assert.equal(writes,1);
 assert.throws(()=>client.metadata('https://evil.invalid'),{status:503});
});
test('portal cards only after login, new rights handled in admin UI and rules narrowly extended',()=>{
 const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 const login=html.slice(0,html.indexOf('<main id="dashboard"'));assert.doesNotMatch(login,/id="asuhanBtn"|id="suhuBtn"/);
 const dash=html.slice(html.indexOf('<main id="dashboard"'));
 for(const id of ['kebutuhanBtn','app2Btn','asuhanBtn','suhuBtn','editAsuhan','editSuhu'])assert.equal((dash.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const token of ['accessAsuhan:get(\'editAsuhan\').checked','accessSuhu:get(\'editSuhu\').checked','showNewApps(null,true)','accessAsuhan:\'/apps/instalasi?page=asuhan\'','accessSuhu:\'/apps/instalasi?page=suhu_form\''])assert.ok(html.includes(token),token);
 const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];new vm.Script('(async()=>{'+script+'})()');
 const rules=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');assert.match(rules,/accessAsuhan is bool/);assert.match(rules,/accessSuhu is bool/);assert.match(rules,/allow update: if isAdmin\(\) && request.auth.uid != uid/);assert.match(rules,/allow delete: if false/);assert.match(rules,/allow read, write: if false/);
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));assert.equal(config.assets.run_worker_first,true);assert.equal(config.preview_urls,false);assert.deepEqual(config.migrations,[{tag:'v1',new_sqlite_classes:['SheetsDatabase']},{tag:'v2',new_sqlite_classes:['InstalasiWriteLock']}]);
});
test('all eight templates compile; portal and module navigation is same-origin only',async()=>{
 const u=setup({role:'admin',accessAsuhan:true,accessSuhu:true});
 for(const page of ['home','asuhan','suhu_form','suhu_grafik','admin','antropometri','antropometri_admin']){
  const r=await u.call('/apps/instalasi?page='+page),h=await r.text();assert.equal(r.status,200,page);
  assert.doesNotMatch(h,/<!--(?:INCLUDE:|ROLE:|\/ROLE|USER_NAME)|\son[a-z]+\s*=\s*["']|google\.script\.run|\/cdn-cgi\/access\/logout|href="\/\?page=/i);
  for(const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce="/);new vm.Script(m[2]);}
 }
 const denied=setup({accessAsuhan:true});const r=await denied.call('/apps/instalasi?page=suhu_form');assert.equal(r.status,403);assert.match(await r.text(),/Kembali ke Portal SI-PAPI/);
});

test('adult-only UI and API reject retired child assessment even for admins',async()=>{
 const u=setup({accessAsuhan:true,accessSuhu:true,role:'admin'});
 for(const method of ['getRiwayatAnak','cariPasienAnakByRM','simpanDanHitung','getDaftarReferensiPESAnak'])
  assert.equal((await u.rpc(method,[])).status,404);
 assert.equal(u.calls.length,0);assert.equal(u.forwarded.length,0);
 const adult=await (await u.call('/apps/instalasi?page=asuhan')).text();
 assert.match(adult,/id="formDewasa"/);
 assert.match(adult,/id="tbodyRiwayatDewasa"/);
 assert.doesNotMatch(adult,/formAnak|tab-anak|whoCurveChart|getRiwayatAnak|simpanDanHitung|cariPasienAnakByRM|getDaftarReferensiPESAnak/);
 const landing=await (await u.call('/apps/instalasi?page=home')).text();
 assert.doesNotMatch(landing,/Asesmen anak|totalAnak/);
 assert.match(landing,/Asesmen dewasa/);
});

test('database diagnostics report safe phase without leaking runtime error',async()=>{
 const result=await executeRpc('getConfigurationStatus',[],{uid:realUid,name:'Tester',asuhan:true,suhu:true,admin:true},instalasiEnv(env),{client:{metadata:async()=>{throw new TypeError('SENSITIVE_TEXT');}}});
 assert.ok(result.checks.length>0);
 assert.equal(result.checks.find(x=>x.label==='Pencatat asuhan').ok,true);
 assert.ok(result.checks.filter(x=>x.label!=='Pencatat asuhan').every(x=>!x.ok&&x.detail.includes('metadata atau zona waktu gagal [TYPE]')));
 assert.doesNotMatch(JSON.stringify(result),/SENSITIVE_TEXT/);
});
test('v142 category shortcuts never bypass Asuhan permission or session',async()=>{
 const a=setup({accessAsuhan:true}),b=setup({accessSuhu:true}),c=setup({role:'admin',accessSuhu:true});
 for(const key of ['imt','bb','tb','gizi','constructor']){
  const path='/apps/instalasi?page=antropometri&category='+key;
  assert.equal((await a.call(path)).status,200);
  assert.equal((await a.call(path,{auth:false})).status,303);
  assert.equal((await b.call(path)).status,403);assert.equal((await c.call(path)).status,403);
 }
 const permitted=await (await a.call('/apps/instalasi?page=home')).text();
 assert.doesNotMatch(permitted,/Kategori antropometri|Modul pelayanan|category=imt/);
 assert.doesNotMatch(await (await b.call('/apps/instalasi?page=home')).text(),/Kategori antropometri|category=imt/);
});
test('v142 portal hides shortcuts until verified active Asuhan profile and uses same session check',()=>{
 const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 assert.match(html,/<article id="anthroMenu" class="app-card" hidden/);assert.ok(html.indexOf('id="anthroMenu"')>html.indexOf('id="dashboard"'));
 const src=html.slice(html.indexOf('const ANTHRO_LINKS='),html.indexOf('function resetDashboard()'));
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 const context={get};vm.runInNewContext(src,context);
 for(const [profile,waiting,shown] of [[null,false,false],[{active:true,accessAsuhan:true},true,false],[{active:true,accessAsuhan:true},false,true],[{active:true,accessSuhu:true},false,false],[{active:false,accessAsuhan:true},false,false],[{active:true,accessAsuhan:'true'},false,false]]){
  context.showNewApps(profile,waiting);assert.equal(get('anthroMenu').hidden,!shown);
  for(const id of ['anthroAllBtn','anthroImtBtn','anthroBbBtn','anthroTbBtn','anthroGiziBtn'])assert.equal(get(id).disabled,!shown);
 }
 assert.match(html,/\[id,permission,path\].*\.\.\.ANTHRO_LINKS/);assert.match(html,/await ensureSession\(user\);\s*if\(auth.currentUser\?\.uid!==user.uid\|\|!appAllowed\(profile,permission\)\)throw new Error\([^\n]+\);\s*location.assign\(path\|\|APP_PATHS\[permission\]\)/);
});

test('v145 dashboard links monitoring only with its verified access; monitoring-only cannot call Instalasi RPCs or open other modules',async()=>{
 const path='/apps/instalasi?page=home';
 const full=setup({role:'admin',accessApp2:true,accessAsuhan:true,accessSuhu:true});
 const all=await (await full.call(path)).text();
 assert.match(all,/Pemantauan Status Gizi Neonatus dan Balita/);
 assert.match(all,/href="\/apps\/status-gizi"/);
 assert.match(all,/id="totalDewasa"/);assert.match(all,/id="totalSuhu"/);assert.match(all,/id="check"/);
 for(const profile of [{accessAsuhan:true},{accessSuhu:true},{role:'admin',accessAsuhan:true,accessApp2:'true'}]){
  const u=setup(profile);const html=await (await u.call(path)).text();
  assert.doesNotMatch(html,/href="\/apps\/status-gizi"|Pemantauan Status Gizi Neonatus dan Balita/);
  assert.equal((await u.call('/apps/status-gizi')).status,303);
 }
 for(const role of ['user','admin']){
  const u=setup({role,accessApp2:true});
  assert.equal((await u.call(path,{auth:false})).status,303);
  const r=await u.call(path);assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
  const h=await r.text();assert.match(h,/href="\/apps\/status-gizi"/);
  assert.doesNotMatch(h,/href="\/apps\/instalasi\?page=(asuhan|antropometri|suhu_|admin)|id="(?:reload|status|totalDewasa|totalSuhu|check|recent)"/);
  assert.equal((await u.call('/apps/status-gizi')).status,200);
  for(const page of ['asuhan','antropometri','antropometri_admin','suhu_form','suhu_grafik','admin'])assert.equal((await u.call('/apps/instalasi?page='+page)).status,403,page);
  for(const method of ['getSessionInfo','getDashboardData','getConfigurationStatus','getAnthroFormulaCatalog','getAppData','getRiwayatDewasa','publishAnthroBatch','saveTemperatureRecord'])assert.equal((await u.rpc(method)).status,403,method);
  assert.equal(u.calls.length,0);assert.equal(u.forwarded.length,0);
  u.setProfile({role,accessApp2:false});assert.equal((await u.call(path)).status,303);
  assert.equal((await u.call('/apps/status-gizi')).status,303);
 }
 const denied=setup({accessApp2:true,active:false});assert.equal((await denied.call(path)).status,303);
});
test('v145 monitoring-only landing runs without fetching adult or temperature summaries',async()=>{
 const u=setup({accessApp2:true});const h=await (await u.call('/apps/instalasi?page=home')).text();
 const script=[...h.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].at(-1)[1];
 let requests=0;
 vm.runInNewContext(script,{$:()=>null,run:()=>{requests++;throw Error('Unexpected RPC');}});
 assert.equal(requests,0);
});
test('v145 portal calculator is a peer app card and Dashboard button follows user management',()=>{
 const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 const grid=html.slice(html.indexOf('<div class="app-grid">'),html.indexOf('<p class="warning">',html.indexOf('<div class="app-grid">')));
 assert.equal((grid.match(/class="app-card"/g)||[]).length,7);
 const monitor=grid.match(/<article class="app-card">(?:(?!<\/article>)[\s\S])*?id="monitoringTitle"(?:(?!<\/article>)[\s\S])*?<\/article>/)?.[0];
 assert.ok(monitor);assert.match(monitor,/id="app2Btn"/);assert.match(monitor,/id="anakRemajaLink" class="btn" href="\/apps\/status-gizi-anak-remaja" hidden/);assert.doesNotMatch(grid,/anakRemajaCard/);
 assert.match(grid,/id="mealplanCard" class="app-card" hidden/);
 assert.match(grid,/id="anthroMenu" class="app-card" hidden/);assert.match(grid,/id="anthroAllBtn" disabled>Buka aplikasi/);
 assert.match(grid,/Pintasan perhitungan/);
 assert.match(html,/id="tabUsers"[^>]*>Manajemen Pengguna<\/button><button id="tabDashboard"[^>]*>Dashboard/);
 assert.ok((html.match(/Pemantauan Status Gizi Neonatus dan Balita/g)||[]).length>=2);
 const monitoring=readFileSync(new URL('../assets/private/status-gizi.html',import.meta.url),'utf8');
 assert.match(monitoring,/<title>Pemantauan Status Gizi Neonatus dan Balita<\/title>/);
 assert.match(monitoring,/<h1>Pemantauan Status Gizi Neonatus dan Balita<\/h1>/);
 const src=html.slice(html.indexOf('const ANTHRO_LINKS='),html.indexOf('function resetDashboard()'));
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 const ctx={get};vm.runInNewContext(src,ctx);
 for(const [profile,waiting,shown] of [[null,false,false],[p({accessApp2:true}),false,true],[p({accessAsuhan:true}),false,true],[p({accessSuhu:true}),false,true],[p({accessNcp:true}),false,true],[p({accessApp2:true}),true,false],[p({accessApp2:true,active:false}),false,false],[p({role:'admin',accessApp2:'true'}),false,false]]){
  ctx.showNewApps(profile,waiting);assert.equal(get('tabDashboard').hidden,!shown);assert.equal(get('tabDashboard').disabled,!shown);
 }
 assert.match(html,/get\('tabUsers'\).hidden=!admin/);
 assert.match(html,/get\('sectionTabs'\).hidden=!admin&&!dashboardAllowed\(profile\)/);
});
test('v145 portal Dashboard navigation rechecks server role, active status and access before session/navigation',async()=>{
 const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 const helpers=html.slice(html.indexOf('const ANTHRO_LINKS='),html.indexOf('function resetDashboard()'));
 const handler=html.slice(html.indexOf('    for(const [id,permission,path] of'),html.indexOf('  } catch(error) {page'));
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 let server=p({accessApp2:true}),sessionCalls=0,navigated=[];
 const ctx={get,profile:p({accessApp2:true}),auth:{currentUser:{uid:'uid-real'}},db:{},profileValid:x=>x.active===true&&['admin','user'].includes(x.role),F:{doc:()=>({}),getDocFromServer:async()=>({exists:()=>true,data:()=>server})},ensureSession:async()=>{sessionCalls++;},location:{assign:path=>navigated.push(path)}};
 vm.runInNewContext(helpers+handler,ctx);
 await get('tabDashboard').onclick();assert.equal(sessionCalls,1);assert.deepEqual(navigated,['/apps/instalasi?page=home']);
 for(const bad of [p(),p({accessApp2:'true'}),p({accessApp2:true,active:false}),p({accessApp2:true,role:'unknown'})]){
  server=bad;await get('tabDashboard').onclick();assert.equal(sessionCalls,1);assert.equal(navigated.length,1);assert.match(get('dashboardMessage').textContent,/Akses tidak lagi tersedia/);
 }
});

test('portal replaces only NCP app card with nutrition needs and keeps Asuhan permission, server recheck and NCP administration',async()=>{
 const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 const grid=html.slice(html.indexOf('<div class="app-grid">'),html.indexOf('<p class="warning">',html.indexOf('<div class="app-grid">')));
 assert.match(grid,/<h2>Perhitungan Kebutuhan Gizi<\/h2>/);
 assert.doesNotMatch(grid,/NCP Care Pro|ncpBtn/);
 assert.match(html,/id="editNcp"/);assert.match(html,/accessNcp:'\/apps\/ncp'/);
 const helpers=html.slice(html.indexOf('const ANTHRO_LINKS='),html.indexOf('function resetDashboard()'));
 const handler=html.slice(html.indexOf('    for(const [id,permission,path] of'),html.indexOf('  } catch(error) {page'));
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 let server=p({accessAsuhan:true}),sessionCalls=0,navigated=[];
 const ctx={get,profile:p({accessAsuhan:true}),auth:{currentUser:{uid:'uid-real'}},db:{},profileValid:x=>x.active===true&&['admin','user'].includes(x.role),F:{doc:()=>({}),getDocFromServer:async()=>({exists:()=>true,data:()=>server})},ensureSession:async()=>{sessionCalls++;},location:{assign:path=>navigated.push(path)}};
 vm.runInNewContext(helpers+handler,ctx);
 ctx.showNewApps(p({accessNcp:true}));assert.equal(get('kebutuhanBtn').disabled,true);
 ctx.showNewApps(p({accessAsuhan:true,readOnlyAsuhan:true}));assert.equal(get('kebutuhanBtn').disabled,false);
 ctx.showNewApps(null,true);assert.equal(get('kebutuhanBtn').disabled,true);
 ctx.showNewApps(ctx.profile);await get('kebutuhanBtn').onclick();assert.equal(sessionCalls,1);assert.deepEqual(navigated,['/apps/instalasi?page=kebutuhan']);
 server=p({accessNcp:true});await get('kebutuhanBtn').onclick();assert.equal(sessionCalls,1);assert.equal(navigated.length,1);
});
test('temperature form shows escaped profile name, read-only field, and submits no recorder; private write receives verified actor',async()=>{
 const name='Agus <uji> "profil"';
 const u=setup({name,accessSuhu:true});
 const h=await (await u.call('/apps/instalasi?page=suhu_form')).text();
 assert.match(h,/id="staff" type="text" value="Agus &lt;uji&gt; &quot;profil&quot;" readonly/);
 assert.doesNotMatch(h,/<select id="staff"|petugas:\$\('staff'\).value/);
 assert.match(h,/r\.pencatat/);
 assert.equal((await u.rpc('saveTemperatureRecord',[{ruangan:'Chiller 1',petugas:'Palsu',name:'Palsu'}],{body:{args:[{petugas:'Palsu'}],actor:{uid:'other',name:'Palsu'}}})).status,200);
 assert.equal(u.forwarded[0].actor.name,name);assert.equal(u.forwarded[0].actor.uid,realUid);assert.equal(u.forwarded[0].actor.username,'real.user');
 u.setProfile({accessSuhu:false,name});assert.equal((await u.rpc('saveTemperatureRecord',[{}])).status,403);
 assert.equal(u.forwarded.length,1);
});

test('v147 neonatal monitoring shortcut appears once in every permitted Instalasi navigation',async()=>{
 const pages=['home','asuhan','antropometri','antropometri_admin','suhu_form','suhu_grafik','admin'];
 const marker=/href="\/apps\/status-gizi" aria-label="Pemantauan Status Gizi Neonatus dan Balita">Neonatus &amp; Balita<\/a>/g;
 const u=setup({role:'admin',accessAsuhan:true,accessSuhu:true,accessApp2:true});
 for(const page of pages){
  const r=await u.call('/apps/instalasi?page='+page);
  assert.equal(r.status,200,page);
  const html=await r.text();
  assert.equal((html.match(marker)||[]).length,1,page);
  assert.doesNotMatch(html,/<!--ROLE:/);
 }
 assert.equal((await u.call('/apps/status-gizi')).status,200);
 assert.equal(u.forwarded.length,0);
});
test('v147 neonatal monitoring shortcut neither grants nor infers permission',async()=>{
 const pages=['home','asuhan','antropometri','antropometri_admin','suhu_form','suhu_grafik','admin'];
 for(const permission of [undefined,false,'true']){
  const u=setup({role:'admin',accessAsuhan:true,accessSuhu:true,accessApp2:permission});
  for(const page of pages){
   const r=await u.call('/apps/instalasi?page='+page);
   assert.equal(r.status,200,page);
   assert.doesNotMatch(await r.text(),/href="\/apps\/status-gizi"/,page);
  }
  assert.equal((await u.call('/apps/status-gizi')).status,303);
  assert.equal(u.forwarded.length,0);
 }
});
