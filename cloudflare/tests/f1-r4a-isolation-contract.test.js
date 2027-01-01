// Synthetic transport contract only: does not establish live binding isolation.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{makeWorker} from '../src/worker.js';
import {encode64,enc} from '../src/auth.js';

const project='si-papi-gizi-staging',key='AIza'+'F'.repeat(35),uid='fixture-user';
const origin='https://si-papi-gizi-staging.agusmanik25.workers.dev';
const publicConfig={apiKey:key,authDomain:project+'.firebaseapp.com',projectId:project,storageBucket:project+'.firebasestorage.app',messagingSenderId:'987654321',appId:'1:987654321:web:1234abcdef567890'};
const stage={APP_ORIGIN:origin,FIREBASE_PROJECT_ID:project,FIREBASE_WEB_API_KEY:key,FIREBASE_WEB_CONFIG_JSON:JSON.stringify(publicConfig),SESSION_SECRET_V2:'a'.repeat(64)};
const mixed={...stage,FIREBASE_PROJECT_ID:'si-papigizi'};
const noBootstrap={...stage,FIREBASE_WEB_CONFIG_JSON:undefined};
const fields={name:{stringValue:'Synthetic'},role:{stringValue:'user'},active:{booleanValue:true},accessNcp:{booleanValue:true},accessApp2:{booleanValue:false}};
const b64=o=>encode64(enc.encode(JSON.stringify(o)));
function jwtFor(now,p=project){return b64({alg:'RS256',kid:'synthetic'})+'.'+b64({iss:'https://securetoken.google.com/'+p,aud:p,sub:uid,iat:now,auth_time:now,exp:now+3600})+'.fixture';}
const send=(target,env,path,{method='POST',body={},headers={}}={})=>target(new Request(env.APP_ORIGIN+path,{method,headers:{...(method==='POST'?{Origin:env.APP_ORIGIN,'Content-Type':'application/json'}:{}),...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}),env);
function bindings(now){
 const calls=[];
 const record={uid,username:'fixture.user',email:'fixture@example.invalid'};
 const trap={prepare:()=>{calls.push('unexpected D1');assert.fail('unexpected D1');}};
 const env={ASSETS:{fetch:async()=>{calls.push('unexpected assets');assert.fail('unexpected assets');}},
  MEALPLAN_DB:trap,DIAGNOSIS_DB:trap,
  INSTALASI_WRITE_LOCK:{idFromName:()=>{calls.push('unexpected write lock');assert.fail('unexpected write lock');}},
  SHEETS_DB:{idFromName:name=>{calls.push('id:'+name);return name;},get:id=>({fetch:async(url,opt)=>{
   const path=new URL(url).pathname;calls.push(path);
   const body=JSON.parse(opt.body);
   if(path==='/username-rate'){assert.match(id,/^sipapi-username-rate-v1:/);return Response.json({ok:true});}
   if(path==='/username-registry'){assert.equal(id,'sipapi-username-registry-v1');assert.equal(body.action,'lookup');assert.equal(body.username,record.username);return Response.json({record});}
   if(path==='/session-policy'){
    assert.equal(body.uid,uid);assert.equal(body.authTime,now);
    assert.ok(['open','check','revoke'].includes(body.action));
    if(body.action==='revoke')return Response.json({revoked:true,remember:false});
    return Response.json({remember:true,deadline:now+604800});
   }
   if(path==='/session-audit'){assert.equal(body.uid,uid);return Response.json({ok:true});}
   assert.fail('unexpected DO path');
  }})}};
 return {env,calls};
}
function installFetchMock(t,jwt){
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  const u=new URL(url);calls.push(u.pathname);
  if(u.origin==='https://identitytoolkit.googleapis.com'){
   assert.equal(u.searchParams.get('key'),key);
   assert.equal(opt.method,'POST');
   if(u.pathname==='/v1/accounts:signInWithPassword'){
    assert.deepEqual(JSON.parse(opt.body),{email:'fixture@example.invalid',password:'fixture-only-password',returnSecureToken:true});
    return Response.json({localId:uid,idToken:jwt});
   }
   assert.equal(u.pathname,'/v1/accounts:lookup');
   assert.deepEqual(JSON.parse(opt.body),{idToken:jwt});
   return Response.json({users:[{localId:uid}]});
  }
  assert.equal(u.origin,'https://firestore.googleapis.com');
  assert.equal(u.pathname,'/v1/projects/'+project+'/databases/(default)/documents/users/'+uid);
  assert.equal(opt.headers.Authorization,'Bearer '+jwt);
  return Response.json({fields});
 });
 return calls;
}

test('Paket A username route enforces body/origin/config before the login implementation',async()=>{
 let loginCalls=0;
 const w=makeWorker({login:async()=>{loginCalls++;return {ok:true};}}),mock=bindings(0);
 const env={...stage,...mock.env};
 const request={body:{username:'fixture.user',password:'fixture-only-password'}};
 assert.equal((await send(w,env,'/api/login/username',{...request,method:'GET'})).status,405);
 assert.equal((await send(w,env,'/api/login/username',{...request,headers:{Origin:'https://not-allowed.invalid'}})).status,403);
 assert.equal((await send(w,env,'/api/login/username',{...request,headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await send(w,env,'/api/login/username',{...request,headers:{'Content-Type':'text/plain'}})).status,415);
 assert.equal((await send(w,env,'/api/login/username',{body:'{invalid'})).status,400);
 for(const invalid of [mixed,noBootstrap,{...stage,FIREBASE_WEB_CONFIG_JSON:JSON.stringify({...publicConfig,privateKey:'synthetic-extra'})}]){
  assert.equal((await send(w,{...invalid,...mock.env},'/api/login/username',request)).status,503);
 }
 assert.equal(loginCalls,0);assert.deepEqual(mock.calls,[]);
 assert.equal((await send(w,env,'/api/login/username',request)).status,200);assert.equal(loginCalls,1);
});

test('Paket A default Worker username guard stops actual throttle and registry before any binding or fetch',async t=>{
 const now=Math.floor(Date.now()/1000),jwt=jwtFor(now),network=installFetchMock(t,jwt),mock=bindings(now);
 const request={body:{username:'fixture.user',password:'fixture-only-password'}};
 for(const invalid of [mixed,noBootstrap]){
  const res=await send(worker.fetch,{...invalid,...mock.env},'/api/login/username',request);
  assert.equal(res.status,503);
 }
 assert.deepEqual(network,[]);assert.deepEqual(mock.calls,[]);
 const res=await send(worker.fetch,{...stage,...mock.env},'/api/login/username',request);
 assert.equal(res.status,200);
 assert.deepEqual(await res.json(),{ok:true,email:'fixture@example.invalid',uid});
 assert.deepEqual(network,['/v1/accounts:signInWithPassword','/v1/accounts:lookup','/v1/projects/'+project+'/databases/(default)/documents/users/'+uid]);
 assert.deepEqual(mock.calls.filter(x=>x.startsWith('/')),['/username-rate','/username-registry','/username-registry']);
});

test('Paket A default Worker verifier rejects invalid config and foreign token before session storage',async t=>{
 const now=Math.floor(Date.now()/1000),jwt=jwtFor(now),network=installFetchMock(t,jwt),mock=bindings(now);
 const body={idToken:jwt,expectedUid:uid,remember:true,intent:'login'};
 for(const invalid of [mixed,noBootstrap]){
  assert.equal((await send(worker.fetch,{...invalid,...mock.env},'/api/session',{body})).status,503);
 }
 assert.equal((await send(worker.fetch,{...stage,...mock.env},'/api/session',{body:{...body,idToken:jwtFor(now,'si-papigizi')}})).status,401);
 assert.deepEqual(network,[]);assert.deepEqual(mock.calls,[]);

 const env={...stage,...mock.env};
 const session=await send(worker.fetch,env,'/api/session',{body});
 assert.equal(session.status,200);assert.match(session.headers.get('Set-Cookie'),/^__Host-sipapi=/);
 const cookie=session.headers.get('Set-Cookie').split(';')[0];
 assert.equal((await session.json()).uid,uid);
 assert.ok(mock.calls.includes('/session-policy'));assert.ok(mock.calls.includes('/session-audit'));
 assert.equal((await send(worker.fetch,env,'/api/session',{method:'GET',headers:{Cookie:cookie}})).status,200);
 const before=[network.length,mock.calls.length];
 for(const invalid of [mixed,noBootstrap]){
  assert.equal((await send(worker.fetch,{...invalid,...mock.env},'/api/session',{method:'GET',headers:{Cookie:cookie}})).status,503);
  assert.equal((await send(worker.fetch,{...invalid,...mock.env},'/api/logout',{body:{expectedUid:uid,idToken:jwt},headers:{Cookie:cookie}})).status,503);
 }
 assert.deepEqual([network.length,mock.calls.length],before);
 assert.equal((await send(worker.fetch,env,'/api/session',{method:'GET',headers:{Cookie:cookie,'X-SIPAPI-User':'different'}})).status,401);
});
