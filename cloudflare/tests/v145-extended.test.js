import {test} from 'node:test';
import assert from 'node:assert/strict';
import {issueCookie,readCookie} from '../src/auth.js';
import {draftRequest,loginAudit,expireDraft} from '../src/instalasi/extended.js';
import {scheduleStatus} from '../src/instalasi/management.js';
import {makeWorker} from '../src/worker.js';
const day=86400000;
function storage(){const m=new Map();let alarm=null;const s={get:async k=>m.get(k),put:async(k,v)=>m.set(k,v),delete:async k=>m.delete(k),setAlarm:async v=>alarm=v,deleteAlarm:async()=>alarm=null,transaction:async fn=>fn(s),getAlarm:()=>alarm};return s;}
test('v145 renewable cookie uses explicit 7-day cap, freshness, shorter shared-device policy',async()=>{
 const now=2000000000,secret='a'.repeat(64),id={token:'verified-token',claims:{auth_time:now-6*86400,iat:now,exp:now+3600}};
 const r=await issueCookie(id,secret,now,{remember:true});assert.match(r,/Max-Age=1800; Secure; HttpOnly; SameSite=Lax/);
 assert.equal(await readCookie(r.split(';')[0],secret,now),id.token);
 await assert.rejects(issueCookie({...id,claims:{...id.claims,auth_time:now-7*86400}},secret,now,{remember:true}),{status:401});
 await assert.rejects(issueCookie({...id,claims:{...id.claims,iat:now-301}},secret,now,{remember:true}),{status:401});
 await assert.rejects(issueCookie(id,secret,now,{remember:false}),{status:401});
 const shared=await issueCookie({...id,claims:{...id.claims,auth_time:now-3600}},secret,now,{remember:false});assert.ok(!shared.includes('Max-Age'));
 const nearEnd=await issueCookie({...id,claims:{...id.claims,auth_time:now-7*86400+5}},secret,now,{remember:true});assert.match(nearEnd,/Max-Age=5;/);
});
test('v145 personal draft is versioned, expires, rejects foreign user and unknown fields',async()=>{
 const s=storage(),now=1000000000000,draft={fields:{noRMDewasa:'FIKTIF'},diagnoses:[]};
 const r=await draftRequest(s,{action:'save',uid:'A',draft,expectedVersion:''},now);assert.equal(s.getAlarm(),now+day);
 assert.equal((await draftRequest(s,{action:'get',uid:'A'},now)).draft.fields.noRMDewasa,'FIKTIF');
 await assert.rejects(draftRequest(s,{action:'get',uid:'B'},now),{status:403});
 await assert.rejects(draftRequest(s,{action:'save',uid:'A',draft,expectedVersion:''},now),{status:409});
 await assert.rejects(draftRequest(s,{action:'delete',uid:'A',expectedVersion:'wrong'},now),{status:409});
 await assert.rejects(draftRequest(s,{action:'save',uid:'A',draft:{fields:{other:'x'},diagnoses:[]},expectedVersion:r.version},now),{status:400});
 await expireDraft(s,now+day);assert.equal((await draftRequest(s,{action:'get',uid:'A'},now+day)).draft,null);
});
test('v145 login audit records successful login once, retention filter and no patient fields',async()=>{
 const s=storage(),now=1000000000000,b={action:'record',uid:'A',name:'Demo',authTime:123,provider:'google.com',patient:'NO'};
 await loginAudit(s,b,now);await loginAudit(s,b,now+1);
 const r=await loginAudit(s,{action:'list'},now);assert.equal(r.rows.length,1);assert.equal(r.rows[0].provider,'Google');assert.ok(!('patient'in r.rows[0]));
 assert.equal((await loginAudit(s,{action:'list'},now+31*day)).rows.length,0);
});
test('v145 schedule distinguishes valid zero, missed slot, not yet due, missing temperature',()=>{
 const t='2026-12-17',s=[{room:'A',times:['06:00','10:00','14:00','22:00']}];
 assert.deepEqual(scheduleStatus(s,[{ruangan:'A',tanggal:t,jam:'06:10',suhu:0},{ruangan:'A',tanggal:t,jam:'10:10',suhu:null}],t,'15:00').map(x=>x.status),['Sudah dicatat','Terlewat','Belum dicatat','Belum waktunya']);
});
test('v145 renew bridge exact route only and session UID mismatch never passes authorization',async()=>{
 const origin='https://si-papigizi.web.id',env={APP_ORIGIN:origin,FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly',ASSETS:{fetch:async()=>new Response('<html>broker</html>')}};
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'token',verify:async()=>({uid:'A',p:{active:true,role:'user',accessApp2:true}}),issue:async()=> 'cookie'});
 const req=(path,opt={})=>handler(new Request(origin+path,opt),env);
 const r=await req('/session-renew');assert.equal(r.status,200);assert.equal(r.headers.get('X-Frame-Options'),'SAMEORIGIN');assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
 assert.equal((await req('/session-renew.html')).status,404);
 assert.equal((await req('/api/session',{headers:{'X-SIPAPI-User':'B'}})).status,401);
 assert.equal((await req('/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({idToken:'x',expectedUid:'B',remember:true})})).status,403);
});

test('v145 production SESSION_SECRET_V2 signs and verifies sessions without falling back to the legacy key',async()=>{
 const origin='https://example.test',now=Math.floor(Date.now()/1000),legacy='a'.repeat(64),current='b'.repeat(64);
 const env={APP_ORIGIN:origin,SESSION_SECRET:legacy,SESSION_SECRET_V2:current};
 const identity={uid:'A',p:{active:true,role:'user',accessApp2:true},token:'verified-token',claims:{auth_time:now,iat:now,exp:now+3600}};
 const handler=makeWorker({sessionControl:async()=>({remember:true}),verify:async t=>{assert.equal(t,identity.token);return identity;}});
 const post=()=>new Request(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({idToken:identity.token,expectedUid:'A',remember:true})});
 const get=cookie=>new Request(origin+'/api/session',{headers:{Cookie:cookie,'X-SIPAPI-User':'A'}});
 const issued=await handler(post(),env);assert.equal(issued.status,200);
 const cookie=issued.headers.get('Set-Cookie').split(';')[0];
 assert.equal(await readCookie(cookie,current,now),identity.token);
 await assert.rejects(readCookie(cookie,legacy,now),{status:401});
 assert.equal((await handler(get(cookie),env)).status,200);
 const oldCookie=(await issueCookie(identity,legacy,now,{remember:true})).split(';')[0];
 assert.equal((await handler(get(oldCookie),env)).status,401);
 const legacyOnly={APP_ORIGIN:origin,SESSION_SECRET:legacy};
 assert.equal((await handler(post(),legacyOnly)).status,503);
 assert.equal((await handler(get(cookie),legacyOnly)).status,503);
});
