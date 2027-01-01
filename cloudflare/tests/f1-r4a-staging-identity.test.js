// Definitions only in F1-R.4B.2. All identities, keys, tokens and transports are fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encode64,enc,verifyIdentity} from '../src/auth.js';
import {firebaseWebConfig,projectFirebaseWebConfig} from '../src/firebase-web-config.js';
import {makeWorker} from '../src/worker.js';

const prod={APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly'};
const project='si-papi-gizi-staging',key='AIza'+'T'.repeat(35),sender='1234567890';
const web={apiKey:key,authDomain:project+'.firebaseapp.com',projectId:project,storageBucket:project+'.firebasestorage.app',messagingSenderId:sender,appId:'1:'+sender+':web:abcdef0123456789'};
const stage={APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:project,FIREBASE_WEB_API_KEY:key,FIREBASE_WEB_CONFIG_JSON:JSON.stringify(web)};
const configWith=changes=>({...stage,FIREBASE_WEB_CONFIG_JSON:JSON.stringify({...web,...changes})});
const now=2000000000,uid='fixture-uid';
const b64=o=>encode64(enc.encode(JSON.stringify(o)));
const token=(p,changes={})=>b64({alg:'RS256',kid:'fixture'})+'.'+b64({iss:'https://securetoken.google.com/'+p,aud:p,sub:uid,iat:now,auth_time:now,exp:now+3600,...changes})+'.fixture';
const fields={name:{stringValue:'Fixture'},role:{stringValue:'user'},active:{booleanValue:true},accessNcp:{booleanValue:true},accessApp2:{booleanValue:false}};
function transport(env,expectToken,{account={localId:uid},profile=fields,lookupStatus=200,profileStatus=200}={}){
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push(url);
  if(calls.length===1){
   const u=new URL(url);
   assert.equal(u.origin,'https://identitytoolkit.googleapis.com');
   assert.equal(u.pathname,'/v1/accounts:lookup');
   assert.equal(u.searchParams.get('key'),env.FIREBASE_WEB_API_KEY);
   assert.equal(opts.method,'POST');assert.deepEqual(JSON.parse(opts.body),{idToken:expectToken});
   return Response.json({users:[account]},{status:lookupStatus});
  }
  assert.equal(calls.length,2);
  assert.equal(url,'https://firestore.googleapis.com/v1/projects/'+env.FIREBASE_PROJECT_ID+'/databases/(default)/documents/users/'+uid);
  assert.equal(opts.headers.Authorization,'Bearer '+expectToken);
  return Response.json({fields:profile},{status:profileStatus});
 };
 return {fetcher,calls};
}
const invalidConfigs=[
 {...stage,APP_ORIGIN:prod.APP_ORIGIN},{...stage,FIREBASE_PROJECT_ID:prod.FIREBASE_PROJECT_ID},
 {...prod,APP_ORIGIN:'https://unknown.invalid'},{...stage,APP_ORIGIN:stage.APP_ORIGIN+'/'},
 {...stage,FIREBASE_WEB_CONFIG_JSON:undefined},{...stage,FIREBASE_WEB_CONFIG_JSON:'{invalid'},
 {...stage,FIREBASE_WEB_CONFIG_JSON:'[]'},{...stage,FIREBASE_WEB_CONFIG_JSON:'null'},
 {...stage,FIREBASE_WEB_API_KEY:'GANTI_KEY'},{...prod,FIREBASE_WEB_API_KEY:undefined},
 configWith({projectId:prod.FIREBASE_PROJECT_ID}),configWith({authDomain:'si-papigizi.firebaseapp.com'}),
 configWith({storageBucket:'si-papigizi.firebasestorage.app'}),configWith({apiKey:'AIza'+'X'.repeat(35)}),
 configWith({messagingSenderId:'999'}),configWith({appId:'1:1234567890:web:<script>'}),
 configWith({unexpected:'fixture'}),configWith({appId:undefined})
];

test('Paket A real verifier accepts canonical prod and stage only with matching lookup and profile',async()=>{
 for(const env of [prod,stage]){
  const jwt=token(env.FIREBASE_PROJECT_ID),mock=transport(env,jwt);
  const verified=await verifyIdentity(jwt,env,mock.fetcher,now);
  assert.equal(verified.uid,uid);assert.equal(verified.p.role,'user');
  assert.equal(verified.p.accessNcp,true);assert.equal(verified.p.accessApp2,false);
  assert.equal(mock.calls.length,2);
 }
 assert.equal(firebaseWebConfig(prod),null);
 assert.deepEqual(firebaseWebConfig(stage),web);
 assert.deepEqual(firebaseWebConfig(configWith({storageBucket:project+'.appspot.com'})),{...web,storageBucket:project+'.appspot.com'});
});

test('Paket A invalid, mixed or incomplete configuration fails before any Firebase fetch',async()=>{
 for(const env of invalidConfigs){
  const jwt=token(project),mock=transport(stage,jwt);
  await assert.rejects(verifyIdentity(jwt,env,mock.fetcher,now),{status:503});
  assert.equal(mock.calls.length,0);
 }
});

test('Paket A real verifier rejects foreign claim, expiry, wrong UID, revoked and inactive identity',async()=>{
 for(const changes of [{aud:prod.FIREBASE_PROJECT_ID},{iss:'https://securetoken.google.com/'+prod.FIREBASE_PROJECT_ID},{exp:now-1},{sub:'../fixture'}]){
  const jwt=token(project,changes),mock=transport(stage,jwt);
  await assert.rejects(verifyIdentity(jwt,stage,mock.fetcher,now),{status:401});
  assert.equal(mock.calls.length,0);
 }
 const jwt=token(project);
 for(const scenario of [{account:{localId:'different'}},{account:{localId:uid,disabled:true}},{account:{localId:uid,validSince:String(now+1)}},{lookupStatus:401}]){
  const mock=transport(stage,jwt,scenario);
  await assert.rejects(verifyIdentity(jwt,stage,mock.fetcher,now),{status:401});
  assert.equal(mock.calls.length,1);
 }
 for(const scenario of [{profile:{...fields,active:{booleanValue:false}}},{profileStatus:404}]){
  const mock=transport(stage,jwt,scenario);
  await assert.rejects(verifyIdentity(jwt,stage,mock.fetcher,now),{status:403});
  assert.equal(mock.calls.length,2);
 }
});

const begin='/*SIPAPI_FIREBASE_CONFIG_BEGIN*/',end='/*SIPAPI_FIREBASE_CONFIG_END*/';
const synthetic='<html><head></head><body><script type="module">const firebaseConfig = '+begin+'{"projectId":"synthetic-prod-only"}'+end+';</script><main>fixture-page</main></body></html>';
function assetsFixture(html=synthetic){
 const requests=[];
 return {requests,ASSETS:{fetch:async req=>{
  requests.push([new URL(req.url).pathname,req.method]);
  return new Response(req.method==='HEAD'?null:html,{headers:{'Content-Type':'text/html','Content-Length':String(html.length)}});
 }}};
}

test('Paket A portal and renewal project exactly one validated stage public config; prod remains passthrough',async()=>{
 const worker=makeWorker(),fixture=assetsFixture(),env={...stage,ASSETS:fixture.ASSETS,PWA_ENABLED:'false'};
 for(const path of ['/','/index.html','/session-renew']){
  const res=await worker(new Request(stage.APP_ORIGIN+path),env);
  assert.equal(res.status,200);
  const html=await res.text();
  assert.equal(html,synthetic.replace(begin+'{"projectId":"synthetic-prod-only"}'+end,JSON.stringify(web)));
  assert.doesNotMatch(html,/synthetic-prod-only|SIPAPI_FIREBASE_CONFIG_|function protectedSessionClient/);
  assert.match(html,/fixture-page/);
  assert.match(res.headers.get('Cache-Control'),/private, no-store/);
  assert.match(res.headers.get('Content-Security-Policy'),/https:\/\/apis\.google\.com/);
  assert.equal(res.headers.get('X-Frame-Options'),path==='/session-renew'?'SAMEORIGIN':'DENY');
  assert.match(res.headers.get('Content-Security-Policy'),path==='/session-renew'?/frame-ancestors 'self'/:/frame-ancestors 'none'/);
  assert.equal(res.headers.has('Content-Length'),false);
 }
 for(const path of ['/','/index.html']){
  const res=await worker(new Request(stage.APP_ORIGIN+path,{method:'HEAD'}),env);
  assert.equal(res.status,200);assert.equal(await res.text(),'');
 }
 assert.deepEqual(fixture.requests,[['/index.html','GET'],['/index.html','GET'],['/session-renew.html','GET'],['/index.html','HEAD'],['/index.html','HEAD']]);
 const withPwa=await worker(new Request(stage.APP_ORIGIN+'/'),{...env,PWA_ENABLED:'true'});
 assert.equal(withPwa.status,200);assert.match(await withPwa.text(),/rel="manifest"/);
 const disabled=await worker(new Request(stage.APP_ORIGIN+'/'),env);
 assert.equal(disabled.status,200);assert.doesNotMatch(await disabled.text(),/rel="manifest"/);
 const renew=await worker(new Request(stage.APP_ORIGIN+'/session-renew'),{...env,PWA_ENABLED:'true'});
 assert.equal(renew.status,200);assert.doesNotMatch(await renew.text(),/sipapi-pwa-panel/);
 for(const path of ['/','/session-renew']){
  const response=await worker(new Request(prod.APP_ORIGIN+path),{...prod,ASSETS:fixture.ASSETS,PWA_ENABLED:'false'});
  assert.equal(response.status,200);assert.equal(await response.text(),synthetic);
 }
});

test('Paket A staging bootstrap rejects bad config before assets and invalid marker before serving HTML',async()=>{
 const worker=makeWorker(),fixture=assetsFixture();
 for(const changes of [configWith({authDomain:'si-papigizi.firebaseapp.com'}),{...stage,FIREBASE_WEB_CONFIG_JSON:undefined},{...stage,FIREBASE_PROJECT_ID:prod.FIREBASE_PROJECT_ID}]){
  for(const path of ['/','/index.html','/session-renew']){
   const res=await worker(new Request(stage.APP_ORIGIN+path),{...changes,ASSETS:fixture.ASSETS});
   assert.equal(res.status,503);assert.doesNotMatch(await res.text(),/synthetic-prod-only|<script/);
  }
 }
 assert.equal(fixture.requests.length,0);
 for(const html of ['missing marker',synthetic+synthetic,synthetic.replace(end,begin),synthetic.replace('{"projectId":"synthetic-prod-only"}','null')]){
  const f=assetsFixture(html);
  const res=await worker(new Request(stage.APP_ORIGIN+'/'),{...stage,ASSETS:f.ASSETS});
  assert.equal(res.status,503);assert.doesNotMatch(await res.text(),/synthetic-prod-only|<script/);
  assert.equal(f.requests.length,1);
 }
 for(const path of ['/session-renew.html','/private/ncp.html']){
  const res=await worker(new Request(stage.APP_ORIGIN+path),{...stage,ASSETS:fixture.ASSETS});
  assert.equal(res.status,404);
 }
 assert.equal(fixture.requests.length,0);
});

test('Paket A actual template slots are unique and script serialization escapes unsafe text',()=>{
 for(const file of ['index.html','session-renew.html']){
  const html=readFileSync(new URL('../assets/'+file,import.meta.url),'utf8');
  assert.equal(html.split(begin).length,2);assert.equal(html.split(end).length,2);
  const projected=projectFirebaseWebConfig(html,firebaseWebConfig(stage));
  assert.ok(projected.includes(JSON.stringify(web)));
  assert.ok(!projected.includes('si-papigizi.firebaseapp.com'));
  assert.ok(!projected.includes(begin)&&!projected.includes(end));
 }
 // Defensive serialization is a second layer; environment validation rejects this before projection.
 const unsafe={...web,appId:'</script><script>fixture & >\u2028\u2029'};
 const encoded=projectFirebaseWebConfig(synthetic,unsafe);
 assert.ok(!encoded.includes(unsafe.appId));
 assert.ok(encoded.includes('\\u003c/script\\u003e'));
 assert.deepEqual(JSON.parse(encoded.split('const firebaseConfig = ')[1].split(';</script>')[0]),unsafe);
});
