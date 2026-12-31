import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUsername,usernameRegistry,usernameRate,usernameAlarm,usernameLogin,adminUsernames} from '../src/username.js';
import {makeWorker,SheetsDatabase} from '../src/worker.js';
import {Problem,json} from '../src/errors.js';
const origin='https://si-papi-gizi.example.workers.dev';
const secret='a'.repeat(64);
function store(){
 const map=new Map();let queue=Promise.resolve();
 const s={get:async k=>map.get(k),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),
 list:async({prefix,limit})=>new Map([...map].filter(([k])=>k.startsWith(prefix)).slice(0,limit)),
 transaction:fn=>{const out=queue.then(()=>fn(s));queue=out.catch(()=>{});return out;},setAlarm:async()=>{}};
 return s;
}
const record={uid:'uid-1',username:'AgusManik',email:'Agus@example.com'};
const add=(s,r=record)=>usernameRegistry(s,{action:'set',...r});
const lookup=(s,username)=>usernameRegistry(s,{action:'lookup',username});
test('username rules normalize ASCII case and reject invalid/ambiguous values',()=>{
 assert.equal(normalizeUsername(' AgusManik '),'agusmanik');
 for(const v of [null,'ab','@example.com','a b','аgus','../../x','x'.repeat(33)])assert.throws(()=>normalizeUsername(v),{status:400});
});
test('registry binds unique username and email to UID; rename updates both indexes',async()=>{
 const s=store();
 await add(s);await assert.rejects(add(s,{uid:'other',username:'AGUSMANIK',email:'other@example.com'}),{status:409});
 await assert.rejects(add(s,{uid:'other',username:'other',email:record.email}),{status:409});
 await add(s,{...record,username:'agus.new',email:'new@example.com'});
 assert.equal((await lookup(s,'agusmanik')).record,null);
 assert.equal((await lookup(s,'agus.new')).record.uid,record.uid);
 assert.deepEqual((await usernameRegistry(s,{action:'list'})).records,[{uid:record.uid,username:'agus.new',email:'new@example.com'}]);
});
test('concurrent assignment of one username permits only one UID',async()=>{
 const s=store();const result=await Promise.allSettled([add(s),add(s,{...record,uid:'other',email:'other@example.com'})]);
 assert.equal(result.filter(r=>r.status==='fulfilled').length,1);
});
test('rate limit persists, expires and resets without storing raw IP or password',async()=>{
 const s=store();for(let i=0;i<60;i++)await usernameRate(s,1000);
 await assert.rejects(usernameRate(s,1001),{status:429});
 await usernameAlarm(s,301000);assert.equal(await s.get('usernameRate'),undefined);
 assert.equal((await usernameRate(s,301001)).ok,true);
});
function envFor(appOrigin=origin){
 const objects=new Map();
 return {APP_ORIGIN:appOrigin,SESSION_SECRET:secret,SESSION_SECRET_V2:'b'.repeat(64),FIREBASE_WEB_API_KEY:'AIzaTest',FIREBASE_PROJECT_ID:'si-papigizi',
 SHEETS_DB:{idFromName:n=>n,get:n=>{if(!objects.has(n))objects.set(n,new SheetsDatabase({storage:store()},{}));return {fetch:(url,opts)=>objects.get(n).fetch(new Request(url,opts))}}}};
}
const userReq=new Request(origin+'/api/login/username',{headers:{'CF-Connecting-IP':'192.0.2.1'}});
const who={uid:'admin-uid',p:{role:'admin',active:true},token:'admin-token'};
const profileFetch=async(url,opts)=>{assert.match(url,/users\/uid-1$/);assert.equal(opts.headers.Authorization,'Bearer admin-token');return json({fields:{}});};
async function seeded(){const env=envFor();await adminUsernames({action:'set',...record},who,env,profileFetch);return env;}
test('only active admins can map a username, existing Firestore profile required',async()=>{
 const env=envFor();
 for(const p of [{role:'user',active:true},{role:'admin',active:false}])await assert.rejects(adminUsernames({action:'set',...record},{...who,p},env,profileFetch),{status:403});
 await assert.rejects(adminUsernames({action:'set',...record},who,env,async()=>json({},404)),{status:403});
 assert.equal((await adminUsernames({action:'list'},who,env)).records.length,0);
 await adminUsernames({action:'set',...record},who,env,profileFetch);
 assert.equal((await adminUsernames({action:'list'},who,env)).records.length,1);
});
test('public login verifies password at Firebase and requires matching active UID before revealing own email',async()=>{
 const env=await seeded();
 const verify=async token=>{assert.equal(token,'id-token');return {uid:record.uid,p:{active:true}};};
 const fetcher=async(url,opts)=>{assert.match(url,/accounts:signInWithPassword/);assert.deepEqual(JSON.parse(opts.body),{email:'agus@example.com',password:'test-only-password',returnSecureToken:true});return json({localId:record.uid,idToken:'id-token',refreshToken:'never-return-this'});};
 const out=await usernameLogin(userReq,{username:'AGUSMANIK',password:'test-only-password'},env,{fetcher,verify});
 assert.deepEqual(out,{ok:true,email:'agus@example.com',uid:record.uid});
});
test('unknown, invalid password, wrong UID, inactive and revoked are rejected without revealing email',async()=>{
 const env=await seeded();const args={username:'agusmanik',password:'bad'};
 const ok=async()=>json({localId:record.uid,idToken:'token'});
 const active=async()=>({uid:record.uid,p:{active:true}});
 const cases=[
  [{...args,username:'unknown'},ok,active],
  [args,async()=>json({error:{message:'INVALID_LOGIN_CREDENTIALS'}},400),active],
  [args,async()=>json({localId:'other',idToken:'token'}),active],
  [args,ok,async()=>({uid:record.uid,p:{active:false}})],
  [args,ok,async()=>{throw new Problem(403,'inactive')}]
 ];
 for(const [body,fetcher,verify] of cases)await assert.rejects(usernameLogin(userReq,body,env,{fetcher,verify}),{status:401,message:'Username atau password tidak valid, atau akun tidak dapat digunakan.'});
});
test('registry change during password verification invalidates in-flight alias login',async()=>{
 const env=await seeded();
 const fetcher=async()=>{await adminUsernames({action:'set',...record,username:'newname'},who,env,profileFetch);return json({localId:record.uid,idToken:'token'});};
 await assert.rejects(usernameLogin(userReq,{username:'agusmanik',password:'test'},env,{fetcher,verify:async()=>({uid:record.uid,p:{active:true}})}),{status:401});
});
test('Worker protects alias admin routes, requires origin, no public DO access',async()=>{
 const origin='https://si-papigizi.web.id',env=envFor(origin);let role='user',managed=0,logged=0;
 const h=makeWorker({sessionControl:async()=>({remember:true}),read:async raw=>{if(!raw)throw new Problem(401,'unauth');return 'token';},verify:async()=>({uid:'test',p:{role,active:true}}),manage:async()=>{managed++;return {ok:true};},login:async()=>{logged++;return {ok:true};}});
 const call=(path,{cookie=false,requestOrigin=origin,method='POST'}={})=>h(new Request(origin+path,{method,headers:{'Content-Type':'application/json',Origin:requestOrigin,...(cookie?{Cookie:'x=1'}:{})},...(method==='POST'?{body:'{}'}:{})}),env);
 assert.equal((await call('/api/admin/usernames')).status,401);
 assert.equal((await call('/api/admin/usernames',{cookie:true})).status,403);
 role='admin';
 assert.equal((await call('/api/admin/usernames',{cookie:true,requestOrigin:'https://evil.example'})).status,403);
 assert.equal((await call('/api/admin/usernames',{cookie:true})).status,200);assert.equal(managed,1);
 assert.equal((await call('/api/login/username',{requestOrigin:'https://evil.example'})).status,403);
 assert.equal((await call('/api/login/username')).status,200);assert.equal(logged,1);
 assert.equal((await call('/username-registry')).status,404);assert.equal((await call('/username-rate')).status,404);
});
test('actor resolved from registry by verified UID, unknown UID cannot save',async()=>{
 const {actorForUid}=await import('../src/username.js');
 const env=await seeded();
 assert.deepEqual(await actorForUid(record.uid,env),{uid:record.uid,username:'agusmanik'});
 await assert.rejects(actorForUid('unknown',env),{status:409});
});
test('client cannot forge username/UID of spreadsheet write',async()=>{
 let forwarded=null,resolved=null;
 const env=envFor();
 env.SHEETS_DB={idFromName:()=>1,get:()=>({fetch:async(url,opts)=>{forwarded=JSON.parse(opts.body);return json({ok:true});}})};
 const h=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'token',verify:async()=>({uid:'real-uid',p:{role:'user',active:true,accessApp2:true}}),
 resolveActor:async uid=>{resolved=uid;return {uid,username:'realuser'};}});
 const r=await h(new Request(origin+'/api/pasien',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action:'savePatient',args:[{username:'fake'},[],''],actor:{uid:'fake',username:'fake'}})}),env);
 assert.equal(r.status,200);assert.equal(resolved,'real-uid');assert.deepEqual(forwarded.actor,{uid:'real-uid',username:'realuser'});
});
