'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGateway}=require('../gateway');
const origin='https://si-papigizi.web.app';
const cookie='fake-token-for-unit-testing-only.12345';
const user={active:true,role:'user',name:'Test',accessNcp:true,accessApp2:false};
function setup(p=user) {
 let writes=0, issued=0;
 const auth={
  verifySessionCookie:async(c,check)=>{assert.equal(check,true);if(c!==cookie)throw Error();return{uid:'test'};},
  verifyIdToken:async(t,check)=>{assert.equal(check,true);if(t==='expired')return{uid:'test',auth_time:1};if(t!=='valid')throw Error();return{uid:'test',auth_time:Date.now()/1000};},
  createSessionCookie:async()=>{issued++;return cookie;}
 };
 const db={collection:()=>({doc:()=>({get:async()=>({data:()=>p})})})};
 const h=createGateway({auth,db,sheets:()=>({dispatch:async()=>{writes++;return 'test';}}),pages:{ncp:'NCP','status-gizi':'STATUS'},origins:[origin]});
 async function invoke(path,opts={}){
  const r={code:200,headers:{},body:null,cookie:null,cleared:false,set(k,v){this.headers[k]=v;return this;},status(n){this.code=n;return this;},json(x){this.body=x;return this;},type(){return this;},send(x){this.body=x;return this;},redirect(n,x){this.code=n;this.body=x;return this;},cookie(k,v,o){this.saved={k,v,o};return this;},clearCookie(){this.cleared=true;return this;}};
  await h({path,method:opts.method||'GET',headers:{...(opts.auth?{cookie:'__session='+cookie}:{}),...(opts.method==='POST'?{origin:opts.origin||origin,'content-type':'application/json'}:{}),...opts.headers},body:opts.body||{}},r);
  return r;
 }
 return {invoke,writes:()=>writes,issued:()=>issued};
}
test('anonymous app direct access redirects, API returns 401',async()=>{
 const {invoke,writes}=setup();
 const r=await invoke('/apps/ncp');assert.equal(r.code,303);assert.equal(r.body,'/');assert.match(r.headers['Cache-Control'],/no-store/);
 assert.equal((await invoke('/api/pasien',{method:'POST',body:{action:'ping',args:[]}})).code,401);assert.equal(writes(),0);
});
test('app scoped access, no admin bypass',async()=>{
 const {invoke,writes}=setup({...user,role:'admin'});
 assert.equal((await invoke('/apps/ncp',{auth:true})).body,'NCP');
 assert.equal((await invoke('/apps/status-gizi',{auth:true})).code,303);
 assert.equal((await invoke('/api/pasien',{method:'POST',auth:true,body:{action:'ping',args:[]}})).code,403);assert.equal(writes(),0);
});
test('inactive profile rejects both app and session',async()=>{
 const {invoke,issued}=setup({...user,active:false});
 assert.equal((await invoke('/apps/ncp',{auth:true})).code,303);
 assert.equal((await invoke('/api/session',{method:'POST',body:{idToken:'valid'}})).code,403);assert.equal(issued(),0);
});
test('session origin CSRF check and recent sign-in',async()=>{
 const {invoke,issued}=setup();
 assert.equal((await invoke('/api/session',{method:'POST',origin:'https://other.example',body:{idToken:'valid'}})).code,403);
 assert.equal((await invoke('/api/session',{method:'POST',body:{idToken:'expired'}})).code,401);
 const r=await invoke('/api/session',{method:'POST',body:{idToken:'valid'}});
 assert.equal(r.code,200);assert.equal(issued(),1);assert.equal(r.saved.k,'__session');assert.equal(r.saved.o.httpOnly,true);assert.equal(r.saved.o.secure,true);assert.equal(r.saved.o.maxAge,1800000);
 assert.equal((await invoke('/api/logout',{method:'POST'})).cleared,true);
});
test('only allowed actions reach data handler',async()=>{
 const {invoke,writes}=setup({...user,accessApp2:true});
 assert.equal((await invoke('/api/pasien',{method:'POST',auth:true,body:{action:'deleteAll',args:[]}})).code,400);
 assert.equal((await invoke('/api/pasien',{method:'POST',auth:true,body:{action:'ping',args:[]}})).body.result,'test');
 assert.equal(writes(),1);
});
test('malformed cookie and unsupported path fail closed',async()=>{
 const {invoke}=setup();
 assert.equal((await invoke('/apps/ncp',{headers:{cookie:'__session='+cookie+'; __session='+cookie}})).code,303);
 assert.equal((await invoke('/apps/status-gizi/../../index.html',{auth:true})).code,404);
});
