import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {ANAK_HEADERS,ANAK_CLINICAL_HEADERS,ANAK_SHEET,anakConfig,anakMode,anakEnabled,canAnak,requireAnak,anakPreview,AnakStore,anakInternal,decorateEnvironment} from '../src/anak-remaja.js';
import {childAnthro} from '../src/pediatric-anthro.js';
import {pediatricAge} from '../src/pediatric-preview.js';
import {makeWorker} from '../src/worker.js';
import {makeSheets} from '../src/sheets.js';
import {KEYS,HDR_PASIEN,HDR_UKUR} from '../src/schema.js';
const cred=n=>JSON.stringify({type:'service_account',project_id:'si-papi-gizi-staging',client_email:n+'@si-papi-gizi-staging.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----synthetic-test',private_key_id:'test'});
const env={APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',ANAK_REMAJA_STAGING_ENABLED:'true',SIPAPI_SHEET_ID:'A'.repeat(40),INSTALASI_ASUHAN_SHEET_ID:'B'.repeat(40),INSTALASI_SUHU_SHEET_ID:'C'.repeat(40),GOOGLE_SHEETS_CREDENTIALS_V2:cred('sipapi-sheets-staging'),INSTALASI_GOOGLE_CREDENTIALS:cred('asuhan')};
const prod={...env,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'};
const p={active:true,role:'user',accessApp2:true};
const input={uuid:'c792fe2c-3840-4bbb-9ca8-26661f73052e',code:'UAT-ANAK01',room:'UAT-RUANG1',birth:'2016-01-01',exam:'2026-01-01',sex:'M',kg:30,cm:135,eligible:true,fictional:true};
const today='2026-12-22';
function fake({rows=null,invalidLegacy=false,wrongGrid=false,wrongId=false,loseReply=false}={}){
 const calls=[],legacy=[[...HDR_PASIEN],['OLD-PATIENT-DO-NOT-TOUCH'],[...HDR_UKUR],['OLD-MEASUREMENT-DO-NOT-TOUCH']];
 const tabs=[{sheetId:1,title:'Pasien',sheetType:'GRID'},{sheetId:2,title:'Pengukuran',sheetType:'GRID'},{sheetId:3,title:'Audit',sheetType:'GRID'}];
 if(rows)tabs.push({sheetId:4,title:ANAK_SHEET,sheetType:'GRID',gridProperties:{rowCount:wrongGrid?2503:2502,columnCount:18}});
 const val=r=>r.values.map(x=>x.userEnteredValue?.numberValue??x.userEnteredValue?.stringValue??'');
 const request=async(path,body)=>{
  calls.push({path,body});
  if(path.startsWith('?'))return {spreadsheetId:wrongId?'X'.repeat(40):env.SIPAPI_SHEET_ID,sheets:structuredClone(tabs.map(properties=>({properties})))};
  if(path.startsWith('/values:batchGet')){assert.match(path,/Pasien!A1:W1&ranges=Pengukuran!A1:R1/);return {valueRanges:[{values:[invalidLegacy?['wrong']:legacy[0]]},{values:[legacy[2]]}]};}
  if(path.startsWith('/values/')){assert.ok(decodeURIComponent(path).includes(ANAK_SHEET));return {values:structuredClone(rows)};}
  assert.equal(path,':batchUpdate');
  const rq=body.requests;
  if(rq[0].addSheet){
   assert.equal(rows,null);assert.equal(rq.length,2);
   const prop=rq[0].addSheet.properties,up=rq[1].updateCells;
   assert.equal(prop.title,ANAK_SHEET);assert.equal(prop.sheetId,4);
   assert.equal(up.range.sheetId,prop.sheetId);assert.equal(up.range.startRowIndex,0);assert.equal(up.range.endRowIndex,2);
   assert.equal(up.fields,'userEnteredValue');assert.ok(up.rows.every(r=>r.values.every(v=>!Object.hasOwn(v.userEnteredValue,'formulaValue'))));
   tabs.push(structuredClone(prop));rows=up.rows.map(val);
   return loseReply?{}:{replies:[{addSheet:{properties:prop}},{}]};
  }
  assert.equal(rq.length,1);assert.equal(rq[0].appendCells.sheetId,4);assert.equal(rq[0].appendCells.fields,'userEnteredValue');
  rows.push(...rq[0].appendCells.rows.map(val));return loseReply?{}:{replies:[{}]};
 };
 return {request,calls,legacy,tabs,rows:()=>rows,writes:()=>calls.filter(c=>c.body)};
}
test('exact staging gate, existing permission and read-only preserved; no production override',()=>{
 assert.equal(anakEnabled(env),true);assert.equal(anakEnabled(prod),false);
 for(const bad of [{...env,ANAK_REMAJA_STAGING_ENABLED:'false'},{...env,APP_ORIGIN:'https://unknown.invalid'},{...env,FIREBASE_PROJECT_ID:'si-papigizi'}])assert.equal(anakEnabled(bad),false);
 assert.equal(canAnak(env,p),true);assert.equal(canAnak(env,{...p,accessApp2:false}),false);assert.equal(canAnak(env,{...p,active:false}),false);
 assert.throws(()=>requireAnak(env,{...p,readOnlyApp2:true},true),{status:403});assert.doesNotThrow(()=>requireAnak(env,{...p,readOnlyApp2:true}));
 assert.throws(()=>anakConfig(prod),{status:404});
});
test('existing Status Gizi staging ID and credential only; conflicts and bad config fail closed',()=>{
 assert.equal(anakConfig(env).id,env.SIPAPI_SHEET_ID);
 for(const key of ['INSTALASI_ASUHAN_SHEET_ID','INSTALASI_SUHU_SHEET_ID']){
  assert.throws(()=>anakConfig({...env,[key]:env.SIPAPI_SHEET_ID}),{status:503});
  assert.throws(()=>anakConfig({...env,[key]:undefined}),{status:503});
 }
 assert.throws(()=>anakConfig({...env,SIPAPI_SHEET_ID:undefined}),{status:503});
 for(const bad of [env.INSTALASI_GOOGLE_CREDENTIALS,'{}',cred('sipapi-sheets-staging').replaceAll('si-papi-gizi-staging','si-papigizi')])assert.throws(()=>anakConfig({...env,GOOGLE_SHEETS_CREDENTIALS_V2:bad}),{status:503});
});
test('age 60-215 months and synthetic data only; results use untouched engine',()=>{
 for(const exam of ['2020-12-31','2034-01-01'])assert.throws(()=>anakPreview({...input,exam},{today:'2034-01-02'}),{status:400});
 for(const exam of ['2021-01-01','2021-02-01','2033-12-31']){
  const x={...input,exam},r=anakPreview(x,{today:'2034-01-02'}),a=childAnthro({age:pediatricAge(x.birth,x.exam),sex:x.sex,kg:x.kg,cm:x.cm,measure:'TB',eligible:true,workflowMode:'uat'});
  assert.equal(r.bmiZ,a.indices.find(i=>i.index==='IMT/U')?.z??null);assert.equal(r.heightZ,a.indices.find(i=>i.index==='TB/U')?.z??null);
 }
 for(const x of [{fictional:false},{code:'RM123'},{room:'ICU'},{kg:'30'},{exam:'2027-01-01'}])assert.throws(()=>anakPreview({...input,...x},{today}),{status:400});
 assert.equal(anakPreview({...input,eligible:false},{today}).bmiZ,null);
});
test('absent tab: read-only lookup does not provision; invalid save does not touch spreadsheet',async()=>{
 const f=fake(),s=new AnakStore(env,f.request);assert.deepEqual(await s.list(),{initialized:false,records:[]});
 assert.equal(f.writes().length,0);const count=f.calls.length;
 await assert.rejects(s.append({...input,fictional:false},'uat.user',{today}),{status:400});assert.equal(f.calls.length,count);
});
test('first valid save atomically provisions only new tab; subsequent saves append; no duplicate or historic writes',async()=>{
 const f=fake(),old=structuredClone(f.legacy),s=new AnakStore(env,f.request);
 const first=await s.append(input,'uat.user',{today,now:'2026-12-22T00:00:00Z'});assert.equal(first.record.staff,'uat.user');assert.equal(first.duplicate,false);assert.equal(first.created,true);
 assert.equal(f.writes().length,1);assert.deepEqual(f.rows()[0],ANAK_HEADERS);assert.equal(f.tabs.filter(t=>t.title===ANAK_SHEET).length,1);
 assert.equal((await s.append(input,'uat.user',{today})).duplicate,true);
 const id='c792fe2c-3840-4bbb-9ca8-26661f73052f';
 await assert.rejects(s.append({...input,uuid:id},'uat.user',{today}),{status:409});
 await assert.rejects(s.append({...input,uuid:id,exam:'2026-02-01',sex:'F'},'uat.user',{today}),{status:409});
 await assert.rejects(s.append({...input,kg:31},'uat.user',{today}),{status:409});
 const second=await s.append({...input,uuid:id,exam:'2026-02-01'},'uat.user',{today});assert.equal(second.created,false);
 const report=await s.list();assert.equal(report.initialized,true);assert.equal(report.records.length,2);
 assert.equal(f.writes().length,2);assert.deepEqual(f.legacy,old);
});
test('pre-existing correct tab used without add; invalid header, grid, legacy or spreadsheet ID fail closed',async()=>{
 const f=fake({rows:[ANAK_HEADERS]}),s=new AnakStore(env,f.request);
 assert.equal((await s.append(input,'uat.user',{today})).created,false);assert.ok(f.writes()[0].body.requests[0].appendCells);
 for(const opts of [{rows:[['wrong']]},{rows:[ANAK_HEADERS],wrongGrid:true},{invalidLegacy:true},{wrongId:true}]){
  const f=fake(opts);await assert.rejects(new AnakStore(env,f.request).append(input,'uat.user',{today}),{status:409});assert.equal(f.writes().length,0);
 }
});
test('ambiguous provisioning preserves lock; no duplicate sheet or automatic retry',async()=>{
 const f=fake({loseReply:true}),s=new AnakStore(env,f.request);
 let acquired=0,released=0;const lock={acquire:async()=>{acquired++;return 1;},release:async()=>{released++;}};
 const req=new Request('https://internal.invalid/anak-remaja-uat',{method:'POST',body:JSON.stringify({action:'append',input,actor:{uid:'synthetic',p,username:'uat.user'}})});
 const response=await anakInternal(req,env,lock,{storeFactory:()=>s});
 assert.equal(response.status,502);assert.equal(acquired,1);assert.equal(released,0);assert.equal(f.writes().length,1);
});
test('internal lock released only after confirmed save, no write for read-only',async()=>{
 let acquire=0,release=0,writes=0;
 const lock={acquire:async()=>{acquire++;return 'token';},release:async()=>{release++;}};
 const req=actor=>new Request('https://internal.invalid/anak-remaja-uat',{method:'POST',body:JSON.stringify({action:'append',input,actor})});
 const actor={uid:'fictitious',p,username:'uat.user'};
 const store=mode=>()=>({append:async(_i,_s,{beforeWrite})=>{writes++;beforeWrite();if(mode==='fail')throw Error('unknown');return {record:{}};}});
 assert.equal((await anakInternal(req({...actor,p:{...p,readOnlyApp2:true}}),env,lock,{storeFactory:store('ok')})).status,403);
 assert.equal((await anakInternal(req(actor),env,lock,{storeFactory:store('ok')})).status,200);
 assert.equal((await anakInternal(req(actor),env,lock,{storeFactory:store('fail')})).status,503);
 assert.equal(acquire,2);assert.equal(release,1);assert.equal(writes,2);
});
test('worker closes production and forwards only stage-authorized writes to existing shared spreadsheet lock',async()=>{
 let forwarded=[],who={uid:'real-synthetic',p};
 const w=makeWorker({read:async()=> 'mock',verify:async()=>who,sessionControl:async()=>({}),resolveActor:async uid=>({uid,username:'uat.user'})});
 const e={...env,SHEETS_DB:{idFromName:n=>n,get:n=>({fetch:async(url,opts)=>{forwarded.push({n,url,...JSON.parse(opts.body)});return Response.json({ok:true});}})}};
 const call=(x,action,origin=x.APP_ORIGIN)=>w(new Request(x.APP_ORIGIN+'/api/anak-remaja',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify({action,input,actor:{username:'forged'}})}),x);
 assert.equal((await call(prod,'append')).status,404);
 assert.equal((await call(e,'append','https://evil.invalid')).status,403);
 who={...who,p:{...p,accessApp2:false}};assert.equal((await call(e,'append')).status,403);
 who={...who,p:{...p,readOnlyApp2:true}};assert.equal((await call(e,'append')).status,403);
 who={...who,p};assert.equal((await call(e,'preview')).status,200);assert.equal(forwarded.length,0);
 assert.equal((await call(e,'append')).status,200);
 assert.equal(forwarded[0].n,'sipapi-sheets-v1');assert.equal(forwarded[0].actor.username,'uat.user');
});
test('legacy staging refuses age five before database or lock; default unchanged',async()=>{
 const f=Object.fromEntries([...KEYS,'bk'].map(k=>[k,'']));Object.assign(f,{rm:'UAT-RM',nm:'UAT-fake',bk:'A',sex:'M',dob:'2016-01-01',dt:'2026-01-01'});
 let acquired=0;const opts={transport:async()=>{throw Error('must not read');},lock:{acquire:async()=>{acquired++;throw Error('reached original path');}}};
 const a={uid:'synthetic',username:'uat.user'};
 await assert.rejects(makeSheets({...opts,restrictUnderFive:true}).dispatch('savePatient',[f,[],''],a),{status:400});assert.equal(acquired,0);
 await assert.rejects(makeSheets(opts).dispatch('savePatient',[f,[],''],a),/reached original path/);assert.equal(acquired,1);
});
test('environment label and UI scripts parse',()=>{
 assert.match(decorateEnvironment('Lingkungan uji · data fiktif',env,'status-gizi'),/kurang dari 5 tahun/);
 assert.equal(decorateEnvironment('Lingkungan uji · data fiktif',prod,'status-gizi'),'Lingkungan produksi');
 assert.match(decorateEnvironment('Data disimpan ke database staging menggunakan sesi SI-PAPI GIZI.',prod,'mealplan'),/produksi/);
 const h=readFileSync(new URL('../assets/private/status-gizi-anak-remaja.html',import.meta.url),'utf8');
 for(const m of h.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) assert.doesNotThrow(()=>new vm.Script(m[1]));
});
test('reports retain historic rows and split period counts by age only when staging flag on',async()=>{
 const {HDR_PASIEN,HDR_UKUR}=await import('../src/schema.js');
 const dt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const year=Number(dt.slice(0,4)),birth=y=>String(year-y)+'-01-01';
 const pati=(rm,b)=>{const r=Array(HDR_PASIEN.length).fill('');Object.assign(r,{0:rm,3:b,18:'A'});return r;};
 const ukur=rm=>{const r=Array(HDR_UKUR.length).fill('');Object.assign(r,{0:rm,2:dt,6:'A'});return r;};
 const rows={valueRanges:[{values:[HDR_PASIEN,pati('UAT1',birth(2)),pati('UAT2',birth(7))]},{values:[HDR_UKUR,ukur('UAT1'),ukur('UAT2')]}]};
 const transport=async path=>path.startsWith('?')?{sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:10}}}]}:rows;
 const lock={acquire:()=>{throw Error('read only');}};
 const legacy=await makeSheets({transport,lock}).dispatch('summaryMonitoring',[{period:'year'}]);
 const split=await makeSheets({transport,lock,restrictUnderFive:true}).dispatch('summaryMonitoring',[{period:'year'}]);
 assert.equal(legacy.measurements,2);assert.equal(split.measurements,1);assert.equal(split.excludedByAge,1);assert.equal(split.patients,2);assert.equal(rows.valueRanges[1].values.length,3);
});

test('RC production monitoring is explicit clinical opt-in; identity mismatch and UAT DB rejected',()=>{
 const clinical={...prod,ANAK_REMAJA_PRODUCTION_ENABLED:'true'};
 assert.equal(anakMode(prod),'disabled');assert.equal(anakMode(clinical),'clinical');
 assert.equal(anakMode({...clinical,APP_ORIGIN:env.APP_ORIGIN}),'disabled');
 assert.equal(anakMode({...env,ANAK_REMAJA_STAGING_ENABLED:'false',ANAK_REMAJA_PRODUCTION_ENABLED:'true'}),'disabled');
 assert.equal(canAnak(clinical,p),true);assert.throws(()=>requireAnak(clinical,{...p,readOnlyApp2:true},true),{status:403});
 // The mock staging ID must never be accepted in the clinical configuration.
 assert.throws(()=>anakConfig(clinical),{status:503});
 assert.match(decorateEnvironment('Lingkungan uji · data fiktif',clinical,'status-gizi'),/^Lingkungan produksi.*kurang dari 5 tahun/);
});
const clinicalInput={...input,code:'MOCK-0001',room:'Ruang Mock',fictional:false,clinicalConfirmed:true};
test('RC clinical preview requires explicit confirmation; no UAT and no engine change',()=>{
 const r=anakPreview(clinicalInput,{mode:'clinical',today}),s=anakPreview(input,{mode:'uat',today});
 for(const key of ['bmiZ','heightZ','bmiCategory','heightCategory','months','reference'])assert.equal(r[key],s[key]);
 assert.match(r.note,/^Dokumentasi mode klinis\./);
 for(const bad of [{clinicalConfirmed:false},{fictional:true},{code:input.code},{room:input.room},{code:'\nwrong'},{code:''}])
  assert.throws(()=>anakPreview({...clinicalInput,...bad},{mode:'clinical',today}),{status:400});
 assert.throws(()=>anakPreview(clinicalInput,{mode:'uat',today}),{status:400});
});
test('RC clinical storage uses new clinical headers, appends only, leaves old tabs and incompatible UAT tab untouched',async()=>{
 // Use a synthetic transport with a store already scoped to clinical. Real config binding is separately checked above.
 const scoped=f=>Object.assign(Object.create(AnakStore.prototype),{id:env.SIPAPI_SHEET_ID,mode:'clinical',headers:ANAK_CLINICAL_HEADERS,request:f.request});
 const f=fake(),s=scoped(f),old=structuredClone(f.legacy);
 assert.deepEqual(await s.list(),{initialized:false,records:[]});assert.equal(f.writes().length,0);
 assert.equal((await s.append(clinicalInput,'mock.user',{today})).created,true);
 assert.deepEqual(f.rows()[0],ANAK_CLINICAL_HEADERS);assert.equal(f.rows()[1][1],'MOCK-0001');
 assert.equal((await s.append(clinicalInput,'mock.user',{today})).duplicate,true);
 const next={...clinicalInput,uuid:crypto.randomUUID(),exam:'2026-02-01'};
 assert.equal((await s.append(next,'mock.user',{today})).created,false);
 assert.deepEqual(f.legacy,old);assert.equal(f.writes().length,2);
 const uat=fake({rows:[ANAK_HEADERS]});
 await assert.rejects(scoped(uat).list(),{status:409});
 await assert.rejects(scoped(uat).append(clinicalInput,'mock.user',{today}),{status:409});
 assert.equal(uat.writes().length,0);assert.deepEqual(uat.rows(),[ANAK_HEADERS]);
 const clinicalTab=fake({rows:[ANAK_CLINICAL_HEADERS]});
 await assert.rejects(new AnakStore(env,clinicalTab.request).list(),{status:409});
 assert.equal(clinicalTab.writes().length,0);
});

test('RC production Worker rejects cross-origin, unauthorized and read-only append; preview never opens the lock',async()=>{
 let forwarded=0,actor={uid:'synthetic-production-mock',p};
 const w=makeWorker({read:async()=> 'mock',verify:async()=>actor,sessionControl:async()=>({}),resolveActor:async uid=>({uid,username:'mock.user'})});
 const e={...prod,ANAK_REMAJA_PRODUCTION_ENABLED:'true',SHEETS_DB:{idFromName:x=>x,get:()=>({fetch:async()=>{forwarded++;return Response.json({ok:true});}})}};
 const send=(action,input=clinicalInput,origin=e.APP_ORIGIN,expected=actor.uid)=>w(new Request(e.APP_ORIGIN+'/api/anak-remaja',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Cookie':'x=1','X-SIPAPI-User':expected},body:JSON.stringify({action,input})}),e);
 assert.equal((await send('preview')).status,200);assert.equal(forwarded,0);
 assert.equal((await send('preview',input)).status,400);
 assert.equal((await send('preview',clinicalInput,'https://wrong.invalid')).status,403);
 assert.equal((await send('preview',clinicalInput,e.APP_ORIGIN,'other')).status,401);
 actor={...actor,p:{...p,readOnlyApp2:true}};assert.equal((await send('preview')).status,200);assert.equal((await send('append')).status,403);
 actor={...actor,p:{...p,accessApp2:false}};assert.equal((await send('preview')).status,403);
 assert.equal(forwarded,0);
});

test('RC Meal Plan labels cover sidebar, save/import confirmations, settings and storage state without changing source asset',()=>{
 const h=readFileSync(new URL('../assets/private/mealplan.html',import.meta.url),'utf8');
 const clinical=decorateEnvironment(h,prod,'mealplan');
 for(const phrase of ['Versi produksi 1.4.7 Hybrid','Data tersimpan di database produksi.','bahan ke database produksi?','Database produksi tersedia.','Database produksi belum tersimpan.'])assert.ok(clinical.includes(phrase),phrase);
 assert.doesNotMatch(clinical,/database staging|Database staging|Versi staging|bahan ke staging\?/);
 const staging=decorateEnvironment(h,env,'mealplan');assert.match(staging,/Versi staging 1\.4\.7/);
 for(const m of clinical.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))assert.doesNotThrow(()=>new vm.Script(m[1]));
});
