import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {makeWorker} from '../src/worker.js';
import {renderPage} from '../src/instalasi/ui.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const part=(s,start,end)=>{const a=s.indexOf(start),b=s.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);return s.slice(a,b);};
const origin='https://example.workers.dev';
test('v146 Google CSP fix remains on portal and renewal only; private app carries verified read-only flag',async()=>{
 let profile={role:'user',active:true,accessApp2:true,readOnlyApp2:true},calls=0;
 const handler=makeWorker({sessionControl:async()=>({remember:true}),read:async()=> 'token',verify:async()=>({uid:'test-uid',p:profile})});
 const env={APP_ORIGIN:origin,ASSETS:{fetch:async()=>new Response('<html><head></head><body>Test</body></html>')},SHEETS_DB:{idFromName:()=>1,get:()=>({fetch:async()=>{calls++;return new Response('{}')}})}};
 const publicEnv={...env,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly'};
 const get=(p,requestEnv=env)=>handler(new Request(requestEnv.APP_ORIGIN+p,{headers:{Cookie:'test=1'}}),requestEnv);
 for(const path of ['/','/session-renew']){
  const r=await get(path,publicEnv);assert.equal(r.status,200);assert.match(r.headers.get('Content-Security-Policy'),/script-src [^;]*https:\/\/apis\.google\.com/);
  assert.match(r.headers.get('Content-Security-Policy'),path==='/'?/frame-ancestors 'none'/:/frame-ancestors 'self'/);
 }
 const r=await get('/apps/status-gizi');assert.equal(r.status,200);assert.doesNotMatch(r.headers.get('Content-Security-Policy'),/apis\.google\.com/);
 assert.match(await r.text(),/name="sipapi-readonly-app2" content="true"/);
 const denied=await handler(new Request(origin+'/api/pasien',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'test=1'},body:JSON.stringify({action:'savePatient',args:[]})}),env);
 assert.equal(denied.status,403);assert.equal(calls,0);
 profile={...profile,readOnlyApp2:false};assert.match(await (await get('/apps/status-gizi')).text(),/name="sipapi-readonly-app2" content="false"/);
});
test('v146 login diagnostics are allowlisted and do not echo unknown input',()=>{
 const context=vm.createContext({});
 vm.runInContext(part(read('assets/index.html'),'function googleLoginMessage(code)','function page(name)'),context);
 assert.match(context.googleLoginMessage('auth/popup-blocked'),/Pop-up/);
 assert.match(context.googleLoginMessage('auth/unauthorized-domain'),/Domain/);
 for(const s of ['<img onerror=bad>','__proto__','constructor','unknown-123'])assert.ok(!context.googleLoginMessage(s).includes(s));
});
test('v146 rendered Instalasi capabilities come from server flags; legacy flags default false',()=>{
 const html=renderPage('suhu_form',{uid:'person',name:'Demo',suhu:true,readOnlySuhu:true},'safe');
 assert.match(html,/name="sipapi-readonly-suhu" content="true"/);assert.match(html,/name="sipapi-readonly-asuhan" content="false"/);
 const legacy=renderPage('asuhan',{uid:'person',asuhan:true},'safe');
 assert.match(legacy,/name="sipapi-readonly-asuhan" content="false"/);
 for(const page of ['admin','antropometri_admin'])assert.match(renderPage(page,{admin:true,asuhan:true,readOnlyAsuhan:true},'safe'),/name="sipapi-readonly-asuhan" content="true"/);
});
test('v146 temperature save is disabled until session and rooms verified, and disabled for read-only users',()=>{
 const nodes={};const ctx=vm.createContext({$:k=>nodes[k]??(nodes[k]={}),noteAndRoomInfo:()=>true,readOnlySuhu:false,sessionReady:false,ready:true,busy:false,loading:false,timeBusy:false});
 vm.runInContext(part(read('web/instalasi/IndexSuhu.html'),'function controls()','async function load('),ctx);
 ctx.controls();assert.equal(nodes.save.disabled,true);
 ctx.sessionReady=true;ctx.controls();assert.equal(nodes.save.disabled,false);
 ctx.readOnlySuhu=true;ctx.controls();assert.equal(nodes.save.disabled,true);assert.equal(nodes.readonlyNotice.hidden,false);
 ctx.readOnlySuhu=false;ctx.busy=true;ctx.controls();assert.equal(nodes.save.disabled,true);for(const k of ['room','temp','date','time'])assert.equal(nodes[k].disabled,true);ctx.busy=false;ctx.controls();for(const k of ['room','temp','date','time'])assert.equal(nodes[k].disabled,false);
});
test('v146 search ignores older results and errors, including after clearing the query',()=>{
 const nodes={qs:{value:'First'},sr:{textContent:'',innerHTML:''}},pending=[];
 const ctx=vm.createContext({searchGeneration:0,$:k=>nodes[k],setTimeout:()=>1,clearTimeout:()=>{},srv:(name,args,ok,fail)=>pending.push({ok,fail}),esc:String,loadRm:()=>assert.fail('unexpected navigation')});
 vm.runInContext(part(read('assets/private/status-gizi.html'),'function searchPt(typing)',"$('sr').addEventListener"),ctx);
 ctx.searchPt(true);nodes.qs.value='Second';ctx.searchPt(true);
 pending[1].ok([]);assert.match(nodes.sr.textContent,/Second/);
 pending[0].fail(new Error('Old'));assert.doesNotMatch(nodes.sr.textContent,/Old/);
 pending[0].ok([{rm:'111',nm:'Old'}]);assert.equal(nodes.sr.innerHTML,'');
 nodes.qs.value='Third';ctx.searchPt(true);nodes.qs.value='';ctx.searchPt(true);
 pending[2].ok([]);assert.equal(nodes.sr.textContent,'');
});
test('v146 read-only monitoring handler cannot call patient save',()=>{
 const ctx=vm.createContext({monitoringReadOnly:true,saving:false,loading:false,ptData:()=>assert.fail('read-only called form')});
 vm.runInContext(part(read('assets/private/status-gizi.html'),'function savePt(manual)','function listPt()'),ctx);ctx.savePt(true);
});
test('v146 NCP report inserts dynamic laboratory values and PES diagnosis as literal text',()=>{
 const s=read('assets/private/ncp.html');
 assert.match(s,/valueStrong\.textContent=val/);assert.match(s,/statusSpan\.textContent=status/);
 assert.match(s,/li\.append\(strong\(diag\.p\),' berkaitan dengan ',strong\(diag\.e\),' ditandai dengan ',strong\(diag\.s\)\)/);
 assert.doesNotMatch(s,/li\.innerHTML\s*=\s*diag\.rawText/);
});
