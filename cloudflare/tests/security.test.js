import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyIdentity,issueCookie,readCookie,encode64,enc} from '../src/auth.js';
import {Problem} from '../src/errors.js';
import {makeWorker,SheetsDatabase} from '../src/worker.js';
import {accessToken} from '../src/google.js';
const now=1700000000;
const secret='a'.repeat(64);
const origin='https://si-papi-gizi.example.workers.dev';
const env={APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaTest',SESSION_SECRET_V2:secret};
const b64=o=>encode64(enc.encode(JSON.stringify(o)));
const token=(changes={})=>b64({alg:'RS256',kid:'test'})+'.'+b64({iss:'https://securetoken.google.com/si-papigizi',aud:'si-papigizi',sub:'uid-test',iat:now,auth_time:now,exp:now+3600,...changes})+'.signature';
const profile={name:{stringValue:'Tester'},role:{stringValue:'user'},active:{booleanValue:true},accessNcp:{booleanValue:true},accessApp2:{booleanValue:false}};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function fetchMock({user={localId:'uid-test',validSince:String(now)},fields=profile,lookupStatus=200,profileStatus=200}={}){
 return async(url,opts)=>{
  if(url.includes('identitytoolkit.googleapis.com')){
   assert.equal(opts.method,'POST');assert.ok(JSON.parse(opts.body).idToken);
   return response({users:[user]},lookupStatus);
  }
  assert.match(url,/firestore.googleapis.com.*users\/uid-test$/);
  assert.ok(opts.headers.Authorization.startsWith('Bearer '));
  return response({fields},profileStatus);
 };
}
test('Firebase REST lookup and Firestore profile both required',async()=>{
 const identity=await verifyIdentity(token(),env,fetchMock(),now);
 assert.equal(identity.uid,'uid-test');assert.equal(identity.p.accessNcp,true);assert.equal(identity.p.accessApp2,false);
});
test('foreign project, expired, revoked, disabled and rejected ID token',async()=>{
 for(const t of [token({aud:'other'}),token({exp:now-1})])await assert.rejects(verifyIdentity(t,env,fetchMock(),now),{status:401});
 for(const mock of [fetchMock({lookupStatus:400}),fetchMock({user:{localId:'uid-test',disabled:true}}),fetchMock({user:{localId:'uid-test',validSince:String(now+1)}}),fetchMock({user:{localId:'other'}})])await assert.rejects(verifyIdentity(token(),env,mock,now),{status:401});
});
test('inactive or absent profile denied',async()=>{
 await assert.rejects(verifyIdentity(token(),env,fetchMock({fields:{...profile,active:{booleanValue:false}}}),now),{status:403});
 await assert.rejects(verifyIdentity(token(),env,fetchMock({profileStatus:404}),now),{status:403});
});
test('signed HttpOnly cookie rejects changed signature, expiry, stale login',async()=>{
 const who=await verifyIdentity(token(),env,fetchMock(),now);
 const cookie=await issueCookie(who,secret,now);
 assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);assert.match(cookie,/Max-Age=1800/);
 const raw=cookie.split(';')[0];
 assert.equal(await readCookie(raw,secret,now),who.token);
 await assert.rejects(readCookie(raw.slice(0,-4)+'aaaa',secret,now),{status:401});
 await assert.rejects(readCookie(raw,secret,now+1800),{status:401});
 await assert.rejects(issueCookie({...who,claims:{...who.claims,auth_time:now-301}},secret,now),{status:401});
});
function setup({p={role:'user',active:true,accessNcp:true,accessApp2:false},authorized=true,appOrigin=origin}={}){
 let assets=0,ops=0;
 const e={...env,APP_ORIGIN:appOrigin,ASSETS:{fetch:async(req)=>{assets++;return new Response(new URL(req.url).pathname);}},SHEETS_DB:{idFromName:()=>1,get:()=>({fetch:async()=>{ops++;return response({ok:true})}})}};
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async(raw)=>{if(!raw||!authorized)throw new Problem(401,'unauth');return 'tok';},verify:async()=>({uid:'test',p}),issue:async()=> 'cookie'});
 const call=(path,{auth=false,method='GET',body,requestOrigin=appOrigin}={})=>handler(new Request(appOrigin+path,{method,headers:{...(auth?{Cookie:'x=1'}:{}),...(method==='POST'?{Origin:requestOrigin,'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}),e);
 return{call,assets:()=>assets,ops:()=>ops};
}
test('protected pages are not served without login, direct asset path denied',async()=>{
 const {call,assets}=setup({appOrigin:env.APP_ORIGIN});
 for(const path of ['/apps/ncp','/apps/status-gizi']){const r=await call(path);assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/');}
 for(const path of ['/private/ncp.html','/private/status-gizi.html','/private/ncp','/private%2Fncp.html','/apps/ncp/index.html'])assert.equal((await call(path)).status,404);
 assert.equal(assets(),0);
 assert.equal((await call('/')).status,200);assert.equal(assets(),1);
});
test('permission scopes, no admin bypass, no-store',async()=>{
 const {call}=setup({p:{role:'admin',active:true,accessNcp:true,accessApp2:false}});
 const r=await call('/apps/ncp',{auth:true});assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.equal((await call('/apps/status-gizi',{auth:true})).status,303);
 assert.equal((await call('/api/pasien',{auth:true,method:'POST',body:{action:'ping',args:[]}})).status,403);
});
test('CSRF, action whitelist and admin lock authorization',async()=>{
 const {call,ops}=setup({p:{role:'user',active:true,accessApp2:true}});
 assert.equal((await call('/api/pasien',{auth:true,method:'POST',requestOrigin:'https://evil.invalid',body:{action:'ping',args:[]}})).status,403);
 assert.equal((await call('/api/pasien',{auth:true,method:'POST',body:{action:'lockClear',args:[]}})).status,400);
 assert.equal((await call('/api/admin/lock',{auth:true,method:'POST',body:{action:'status'}})).status,403);
 assert.equal(ops(),0);assert.equal((await call('/api/pasien',{auth:true,method:'POST',body:{action:'ping',args:[]}})).status,200);assert.equal(ops(),1);
});
test('unconfigured origin and wrong host fail closed',async()=>{
 const h=makeWorker();assert.equal((await h(new Request(origin),{...env,APP_ORIGIN:'GANTI'})).status,503);
 assert.equal((await h(new Request('https://evil.invalid/'),env)).status,403);
});
test('Durable lock identifies owner and is released only by owner',async()=>{
 const map=new Map();
 const store={get:async k=>map.get(k),put:async(k,v)=>map.set(k,v),delete:async k=>map.delete(k),transaction:async fn=>fn(store)};
 const d=new SheetsDatabase({storage:store},{});
 const lock=await d.acquire();
 await assert.rejects(d.acquire(),{status:409});
 await d.release({id:'wrong'});assert.equal(map.get('writeLock').id,lock.id);
 await d.release(lock);assert.equal(map.size,0);
});
test('Google credentials use scoped signed JWT and expected service account only',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pkcs8=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64');
 const cred={type:'service_account',project_id:'si-papigizi',client_email:'sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com',private_key_id:'fake',private_key:'-----BEGIN PRIVATE KEY-----\n'+pkcs8+'\n-----END PRIVATE KEY-----'};
 await assert.rejects(accessToken(JSON.stringify({...cred,client_email:'other@example.com'})),{status:503});
 const out=await accessToken(JSON.stringify(cred),async(url,opts)=>{
  assert.equal(url,'https://oauth2.googleapis.com/token');
  const parts=opts.body.get('assertion').split('.');
  const payload=JSON.parse(Buffer.from(parts[1],'base64url'));
  assert.equal(payload.scope,'https://www.googleapis.com/auth/spreadsheets');assert.equal(payload.iss,cred.client_email);
  assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pair.publicKey,Buffer.from(parts[2],'base64url'),enc.encode(parts[0]+'.'+parts[1])),true);
  return response({access_token:'mock-token',expires_in:3600});
 });
 assert.equal(out,'mock-token');
});
