import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {sessionPolicy,sessionPolicyAlarm,PERSONAL,SHARED} from '../src/session-policy.js';
import {makeWorker,SheetsDatabase} from '../src/worker.js';
import {Problem,json} from '../src/errors.js';
import {issueCookie,readCookie,profileFromFields} from '../src/auth.js';
import {API,authorizeMethod} from '../src/instalasi/data.js';
const now=2000000000,origin='https://example.test',secret='b'.repeat(64);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function storage(){
 const m=new Map();let q=Promise.resolve(),alarm=0;
 const s={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k),setAlarm:async a=>alarm=a,getAlarm:()=>alarm,transaction:fn=>{const next=q.then(()=>fn(s));q=next.catch(()=>{});return next;}};return s;
}
const event=(action,remember,extra={})=>({uid:'A',authTime:now,action,remember,...extra});
test('audit6 personal session lasts exactly seven days from authentication, not last renewal, and state expires',async()=>{
 const s=storage();await assert.rejects(sessionPolicy(s,event('check'),now),{status:401});
 const a=await sessionPolicy(s,event('open',true),now);assert.equal(a.deadline,now+PERSONAL);
 assert.equal((await sessionPolicy(s,event('open',false),now+PERSONAL-1)).deadline,now+PERSONAL);
 await assert.rejects(sessionPolicy(s,event('check'),now+PERSONAL),{status:401});
 assert.equal(s.getAlarm(),(now+PERSONAL)*1000);await sessionPolicyAlarm(s,(now+PERSONAL)*1000);
 assert.equal(await s.get('sessionPolicy'),undefined);
});
test('audit6 shared mode cannot be upgraded and expired or revoked state cannot be re-created with refreshed token',async()=>{
 const s=storage();await sessionPolicy(s,event('open',false),now);
 const a=await sessionPolicy(s,event('open',true),now+100);assert.equal(a.remember,false);assert.equal(a.deadline,now+SHARED);
 await assert.rejects(sessionPolicy(s,event('open',true),now+SHARED),{status:401});
 await sessionPolicy(s,event('revoke'),now+SHARED);
 await assert.rejects(sessionPolicy(s,event('open',true),now+SHARED+1),{status:401});
 const fresh=storage();await assert.rejects(sessionPolicy(fresh,event('open',true),now+300),{status:401});
});
test('audit6 logout tombstone wins against concurrent renewals, policy never stores token or patient data',async()=>{
 const s=storage();await sessionPolicy(s,event('open',true,{idToken:'NEVER',patient:'NEVER'}),now);
 await Promise.allSettled([sessionPolicy(s,event('open',true),now+1),sessionPolicy(s,event('revoke'),now+1),sessionPolicy(s,event('open',true),now+1)]);
 assert.deepEqual(await s.get('sessionPolicy'),{uid:'A',authTime:now,remember:false,revoked:true});
 await assert.rejects(sessionPolicy(s,event('check'),now+2),{status:401});
 await assert.rejects(sessionPolicy(s,event('open',true),now+2),{status:401});
});
function harness(){
 const t=Math.floor(Date.now()/1000),sessions=new Map(),objects=new Map(),ops=[];
 const base={name:'Demo',role:'user',active:true,accessNcp:true,accessApp2:true,accessAsuhan:true,accessSuhu:true};
 const identity=(uid,authTime=t)=>({uid,token:uid+'-'+authTime,p:{...base},claims:{auth_time:authTime,iat:t,exp:t+3600}});
 const a=identity('A'),b=identity('B'),c=identity('A',t-20),stale=identity('STALE',t-301);for(const x of [a,b,c,stale])sessions.set(x.token,x);
 const env={APP_ORIGIN:origin,SESSION_SECRET_V2:secret,ASSETS:{fetch:async req=>new Response('<html><head></head><body>private</body></html>')},SHEETS_DB:{idFromName:k=>k,get:k=>{if(!objects.has(k))objects.set(k,new SheetsDatabase({storage:storage()},{}));return {fetch:(url,opt)=>{ops.push([k,new URL(url).pathname]);return objects.get(k).fetch(new Request(url,opt));}}}}};
 const h=makeWorker({verify:async token=>{const x=sessions.get(token);if(!x||!x.p.active)throw new Problem(401,'inactive');return x;},resolveActor:async uid=>({uid,username:'demo.user'}),executeInstalasi:async()=>({success:true})});
 const call=(path,{method='GET',body,cookie,headers={},requestEnv=env}={})=>h(new Request(requestEnv.APP_ORIGIN+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='POST'?{Origin:requestEnv.APP_ORIGIN,'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),requestEnv);
 const login=(x,remember=true,cookie,intent='login')=>call('/api/session',{method:'POST',cookie,body:{idToken:x.token,expectedUid:x.uid,remember,intent}});
 const cookie=r=>r.headers.get('Set-Cookie')?.split(';')[0];
 return {t,a,b,c,stale,env,call,login,cookie,ops};
}
test('audit6 real worker session policy blocks pre-revision cookies, stale initial sign-in and revoked cookie/token replay',async()=>{
 const {a,stale,t,call,login,cookie,env}=harness();
 const old=(await issueCookie(a,secret,t,{remember:true})).split(';')[0];
 assert.equal((await call('/apps/ncp',{cookie:old})).status,303);
 assert.equal((await login(stale)).status,401);
 const r=await login(a),raw=cookie(r);assert.equal(r.status,200);assert.equal(await readCookie(raw,secret,t),a.token);
 assert.equal((await call('/apps/ncp',{cookie:raw})).status,200);
 const logout=await call('/api/logout',{method:'POST',cookie:raw,body:{expectedUid:a.uid,idToken:a.token}});
 assert.equal(logout.status,200);assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
 assert.equal((await call('/api/session',{cookie:raw})).status,401);
 assert.equal((await login(a,true,undefined,'renew')).status,401);
 assert.equal((await call('/session-policy',{method:'POST',body:event('open',true)})).status,404);
 assert.equal((await call('/private/ncp.html',{cookie:raw})).status,404);
});
test('audit6 real worker denies cross-account or same-user new-event background renewal and stale logout',async()=>{
 const {a,b,c,call,login,cookie}=harness();
 const ca=cookie(await login(a));
 assert.equal((await login(b,true,ca,'renew')).status,409);
 assert.equal((await login(c,true,ca,'renew')).status,409);
 const cb=cookie(await login(b,true,ca,'login'));
 assert.ok(cb);
 assert.equal((await call('/api/logout',{method:'POST',cookie:cb,body:{expectedUid:a.uid,idToken:a.token}})).status,409);
 assert.equal((await call('/api/session',{cookie:cb})).status,200);
 assert.equal((await call('/api/session',{cookie:cb,headers:{'X-SIPAPI-User':'A'}})).status,401);
});
test('audit6 shared cookie remains browser session only after forged remember request; outage fails closed',async()=>{
 const {a,call,login,cookie,env}=harness();
 const first=await login(a,false);assert.equal(first.status,200);assert.doesNotMatch(first.headers.get('Set-Cookie'),/Max-Age/);
 const next=await login(a,true,cookie(first),'renew');assert.equal(next.status,200);assert.doesNotMatch(next.headers.get('Set-Cookie'),/Max-Age/);
 env.SHEETS_DB=null;assert.equal((await call('/api/session',{cookie:cookie(next)})).status,503);
 assert.equal((await call('/apps/ncp',{cookie:cookie(next)})).status,503);
});
test('audit6 logout with expired/missing cookie uses Firebase proof; invalid token falls back to verified cookie',async()=>{
 const {a,b,call,login,cookie}=harness();
 const ca=cookie(await login(a));
 assert.equal((await call('/api/logout',{method:'POST',body:{expectedUid:a.uid,idToken:a.token}})).status,200);
 assert.equal((await call('/api/session',{cookie:ca})).status,401);
 const cb=cookie(await login(b));
 assert.equal((await call('/api/logout',{method:'POST',cookie:cb,body:{expectedUid:b.uid,idToken:'invalid'}})).status,200);
 assert.equal((await call('/api/session',{cookie:cb})).status,401);
});
test('audit6 checks every page scope, changed rights and all HTTP route families without admin bypass',async()=>{
 const {a,call,login,cookie}=harness(),raw=cookie(await login(a));
 const views=['home','ncp','status-gizi','asuhan','antropometri','suhu_form','suhu_grafik','admin','antropometri_admin'];
 const view=async v=>call('/api/session?view='+v,{cookie:raw});
 for(const v of views.slice(0,7))assert.equal((await view(v)).status,200,v);
 for(const v of views.slice(7))assert.equal((await view(v)).status,403,v);
 const before=(await (await view('suhu_form')).json()).access;
 a.p.readOnlySuhu=true;const after=(await (await view('suhu_form')).json()).access;assert.notEqual(before,after);
 assert.equal((await call('/api/instalasi/rpc/saveTemperatureRecord',{method:'POST',cookie:raw,body:{args:[{}]}})).status,403);
 a.p.role='admin';assert.equal((await view('admin')).status,200);
 a.p.accessSuhu=false;a.p.accessAsuhan=false;a.p.accessNcp=false;a.p.accessApp2=false;
 for(const v of views)assert.equal((await view(v)).status,403,v);
 assert.equal((await call('/api/pasien',{method:'POST',cookie:raw,body:{action:'listPatients',args:[]}})).status,403);
 a.p.active=false;assert.equal((await view('home')).status,401);
});
test('audit6 read-only matrix denies every write with its own module flag; malformed flags cannot grant write',()=>{
 for(const [method,spec] of Object.entries(API)){
  if(!spec.write)continue;
  const args=spec.moduleArg?[{module:'suhu'}]:spec.args?[{}]:[];
  const module=spec.moduleArg?'suhu':spec.module||spec.role;
  const actor={uid:'A',admin:true,asuhan:true,suhu:true,[module==='suhu'?'readOnlySuhu':'readOnlyAsuhan']:true};
  assert.throws(()=>authorizeMethod(method,args,actor),{status:403},method);
 }
 const p=profileFromFields({name:{stringValue:'D'},active:{booleanValue:true},role:{stringValue:'user'},readOnlySuhu:{stringValue:'false'}});
 assert.equal(p.readOnlySuhu,true);
 assert.throws(()=>authorizeMethod('getSuhuData',[],{uid:'A',suhu:'true'}),{status:403});
});
test('audit6 new guarded pages check scoped rights, lock during connectivity loss and share the same script',()=>{
 const script=read('web/instalasi/Session.html').trim();
 // Production candidate retains the original NCP session guard byte-for-byte; only the
 // print-preview-related cover ID is new on other pages.
 assert.ok(read('assets/private/status-gizi.html').includes(script),'status-gizi');
 assert.ok(read('assets/private/ncp.html').includes(script.replace("cover.id='sipapi-session-cover';",'')),'ncp original guard');
 assert.match(script,/\?view=/);assert.match(script,/data\.access!==stamp/);assert.match(script,/if\(!r\.ok\)\{lockScreen\(\);return;\}/);
 const portal=read('assets/index.html'),renew=read('assets/session-renew.html');
 assert.match(renew,/intent:'renew'/);assert.match(portal,/const intent=explicitLogin\?'login':'renew'/);
 assert.match(portal,/await ensureSession\(user\);const snap=await F.getDocFromServer/);
 const rules=read('../firestore.rules');assert.match(rules,/request\.auth\.token\.auth_time is int/);assert.match(rules,/604800/);assert.match(rules,/allow delete: if false/);
 for(const m of portal.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){if(m[1].includes('module'))continue;new vm.Script(m[2]);}
});
test('audit6 browser mock locks sensitive content on outage, recovers when verified and redirects revoked access',async()=>{
 const source=read('web/instalasi/Session.html').match(/<script>([\s\S]*?)<\/script>/)[1];
 const nodes=[],events={},urls=[],replies=[];
 const node=()=>({style:{},append(...n){nodes.push(...n);},setAttribute(){},addEventListener(){},remove(){}});
 const body=node();let tick,redirect='',reload=0;
 const document={hidden:false,body,querySelector:s=>({content:s.includes('sipapi-user')?'A':s.includes('sipapi-view')?'suhu_grafik':'00110000'}),createElement:node,addEventListener:(k,v)=>events[k]=v};
 const window={addEventListener:(k,v)=>events[k]=v,removeEventListener(){}};
 const context=vm.createContext({document,window,location:{replace:p=>redirect=p,reload:()=>reload++},setInterval:f=>tick=f,fetch:async(url,opts)=>{urls.push([url,opts]);const r=replies.shift();if(r instanceof Error)throw r;return r;}});
 vm.runInContext(source,context);
 replies.push(new Response('{}',{status:503}));await tick();assert.equal(body.style.visibility,'hidden');
 replies.push(json({uid:'A',access:'00110000'}));await tick();assert.equal(body.style.visibility,'');
 window.sipapiRenewSession=async()=>true;replies.push(new Response('{}',{status:401}),new Response('{}',{status:403}));await tick();assert.equal(body.style.visibility,'hidden');assert.equal(redirect,'/');
 assert.equal(urls.length,4);for(const [url,opt] of urls){assert.equal(url,'/api/session?view=suhu_grafik');assert.equal(opt.headers['X-SIPAPI-User'],'A');}
});
test('audit6 no cross-origin session requests and no legacy cookie bypass after rights revoked',async()=>{
 const {a,call,login,cookie,ops}=harness();
 const before=ops.length;
 const r=await call('/api/session',{method:'POST',body:{idToken:a.token,remember:true},headers:{'Sec-Fetch-Site':'cross-site'}});
 assert.equal(r.status,403);assert.equal(ops.length,before);
 const raw=cookie(await login(a));
 a.p.accessApp2=false;
 const readOut=await call('/api/pasien',{cookie:raw,method:'POST',body:{action:'searchPatients',args:['FICTIVE']}});
 assert.equal(readOut.status,403);
 assert.ok(!ops.some(([,path])=>path==='/rpc'));
});

test('session fix: a second tab without Firebase proof uses the cookie and revokes the event for all tabs',async()=>{
 const {a,call,login,cookie,env,ops}=harness(),raw=cookie(await login(a));
 const current=await (await call('/api/session',{cookie:raw})).json();
 assert.deepEqual([current.uid,current.authTime],[a.uid,a.claims.auth_time]);
 const first=await call('/apps/instalasi?page=home',{cookie:raw});
 assert.equal(first.status,200);assert.match(await first.text(),/sipapi\.logout\.event\.v1/);
 const r=await call('/api/logout',{method:'POST',cookie:raw,body:{expectedUid:current.uid,expectedAuthTime:current.authTime}});
 assert.equal(r.status,200);assert.equal((await r.json()).revoked,true);assert.match(r.headers.get('Set-Cookie'),/Max-Age=0/);
 for(const page of ['/apps/ncp','/apps/status-gizi','/apps/instalasi?page=asuhan'])assert.equal((await call(page,{cookie:raw})).status,303);
 for(const path of ['/api/session','/api/mealplan/access'])assert.equal((await call(path,{cookie:raw})).status,401);
 assert.equal((await call('/api/instalasi/rpc/getAsuhanHistory',{method:'POST',cookie:raw,body:{args:[]}})).status,401);
 assert.equal((await login(a,true,undefined,'renew')).status,401);
 assert.equal((await login(a,true,undefined,'login')).status,401);
 assert.ok(ops.some(([,path])=>path==='/session-policy'));
});
test('session fix: a stale tab cannot revoke a later login with the same UID',async()=>{
 const {a,c,b,call,login,cookie}=harness();
 const ca=cookie(await login(c));const newer=cookie(await login(a,true,ca));
 assert.ok(newer);
 assert.equal((await call('/api/logout',{method:'POST',cookie:newer,body:{expectedUid:c.uid,expectedAuthTime:c.claims.auth_time}})).status,409);
 assert.equal((await call('/api/session',{cookie:newer})).status,200);
 assert.equal((await call('/api/logout',{method:'POST',cookie:newer,body:{expectedUid:b.uid,expectedAuthTime:b.claims.auth_time}})).status,409);
 assert.equal((await call('/api/session',{cookie:newer})).status,200);
});
test('session fix: renewal cannot establish a previously unopened authentication event',async()=>{
 const {a,call,login,cookie}=harness();
 assert.equal((await login(a,true,undefined,'renew')).status,401);
 const r=await login(a,false);assert.equal(r.status,200);
 assert.equal((await login(a,true,cookie(r),'renew')).status,200);
});
test('session fix: logout is POST only and origin-bound; an invalid event cannot revoke a valid session',async()=>{
 const {a,call,login,cookie}=harness(),raw=cookie(await login(a));
 assert.equal((await call('/api/logout',{cookie:raw})).status,405);
 assert.equal((await call('/api/logout',{method:'POST',cookie:raw,body:{expectedUid:a.uid,expectedAuthTime:a.claims.auth_time},headers:{Origin:'https://other.test'}})).status,403);
 assert.equal((await call('/api/logout',{method:'POST',cookie:raw,body:{expectedUid:a.uid,expectedAuthTime:'bad'}})).status,400);
 assert.equal((await call('/api/session',{cookie:raw})).status,200);
});
test('session fix: protected HTML uses existing CSP nonce and public portal never receives an embedded stamp',async()=>{
 const {a,call,login,cookie,env}=harness(),raw=cookie(await login(a));
 const r=await call('/apps/instalasi?page=home',{cookie:raw}),html=await r.text();
 const nonce=r.headers.get('Content-Security-Policy').match(/script-src 'nonce-([^']+)'/)[1];
 assert.ok(html.includes('<script nonce="'+nonce+'">(function protectedSessionClient'));
 assert.ok(html.includes(JSON.stringify({uid:a.uid,authTime:a.claims.auth_time})));
 assert.equal(r.headers.get('Cache-Control'),'private, no-store, max-age=0');
 const publicEnv={...env,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly'};
 const publicHtml=await (await call('/',{requestEnv:publicEnv})).text();assert.doesNotMatch(publicHtml,/function protectedSessionClient/);
});
