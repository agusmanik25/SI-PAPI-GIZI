import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {readWithBackoff,boundedSheetsJson,MAX_SHEETS_BYTES} from '../src/sheets-read.js';
import {GoogleSheetsClient} from '../src/instalasi/google.js';
import {sheetsTransport} from '../src/google.js';
import {makeSheets} from '../src/sheets.js';
import {HDR_PASIEN,HDR_UKUR,KEYS} from '../src/schema.js';
import {InstalasiWriteLock} from '../src/instalasi/routes.js';
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
const patient={...Object.fromEntries(KEYS.map(k=>[k,''])),rm:'UJI0001',nm:'Bayi Fiktif',bk:'A',dob:'2026-12-01',dt:'2026-12-02',sex:'M'};
const row=KEYS.map(k=>patient[k]).concat(['2026-12-02T00:00:00.000Z',patient.bk,'','','','']);
const fixture=[HDR_PASIEN,row];
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('audit 7 transient read failures retry at most once with bounded jitter; long Retry-After is respected',async()=>{
 for(const code of [429,502,503,504]){
  let attempts=0;const delays=[];
  const r=await readWithBackoff(async()=>json({},++attempts===1?code:200),{sleep:async ms=>delays.push(ms),random:()=>.5});
  assert.equal(r.status,200);assert.equal(attempts,2);assert.deepEqual(delays,[1250]);
 }
 for(const code of [400,401,403,404,500,302]){
  let attempts=0;const r=await readWithBackoff(async()=>{attempts++;return json({},code)},{sleep:()=>assert.fail('unexpected retry')});
  assert.equal(r.status,code);assert.equal(attempts,1);
 }
 let attempts=0;await readWithBackoff(async()=>{attempts++;return json({},429,{'Retry-After':'60'})},{sleep:()=>assert.fail('long retry attempted')});
 assert.equal(attempts,1);
 attempts=0;const r=await readWithBackoff(async()=>{attempts++;return json({},503)},{sleep:async()=>{}});
 assert.equal(r.status,503);assert.equal(attempts,2);
});
test('audit 7 data response bounds fail closed and invalid JSON is not turned into empty data',async()=>{
 const tooLarge=()=>Error('Too large'),invalid=()=>Error('Invalid');
 await assert.rejects(boundedSheetsJson(json({},200,{'Content-Length':String(MAX_SHEETS_BYTES+1)}),tooLarge,invalid),/Too large/);
 await assert.rejects(boundedSheetsJson(new Response('broken'),tooLarge,invalid),/Invalid/);
 let size;assert.deepEqual(await boundedSheetsJson(json({a:1}),tooLarge,invalid,n=>size=n),{a:1});assert.equal(size,7);
 const chunk=new Uint8Array(1024*1024);
 let count=0;const stream=new ReadableStream({pull(c){if(count++===25)c.close();else c.enqueue(chunk)}});
 await assert.rejects(boundedSheetsJson(new Response(stream),tooLarge,invalid),/Too large/);
});
test('audit 7 cumulative read batch limit prevents further fetches; no partial snapshot',async()=>{
 const c=new GoogleSheetsClient({});let calls=0;
 c.request=async(_,{onBytes})=>{calls++;onBytes(MAX_SHEETS_BYTES/2+1);return {sheets:[]};};
 await assert.rejects(c.readSheets('sheet_demo_001',Array.from({length:30},(_,i)=>'Uji'+i)),{status:413});assert.equal(calls,2);
});
test('audit 7 exact header-row request supports column F and arbitrary central header positions',async()=>{
 let queried;const c=new GoogleSheetsClient({},async(url,opts)=>{queried=new URL(url);assert.equal(opts.method,'GET');return json({sheets:[]})});c.token='synthetic';
 await c.readSheets('sheet_demo_001',["Freezer '1'",'Pencatatan_Suhu'],{headerRow:true});
 assert.deepEqual(queried.searchParams.getAll('ranges'),["'Freezer ''1'''!1:1","'Pencatatan_Suhu'!1:1"]);
 await c.readSheets('sheet_demo_001',['SI_PAPI_AUDIT'],{headerOnly:true});
 assert.deepEqual(queried.searchParams.getAll('ranges'),["'SI_PAPI_AUDIT'!A1:E1"]);
});
test('audit 7 Instalasi batch write never retries on transient status or network interruption',async()=>{
 for(const code of [429,502,503,504,'network']){
  let calls=0;
  const c=new GoogleSheetsClient({},async(_url,opts)=>{calls++;assert.equal(opts.method,'POST');if(code==='network')throw new TypeError('network');return json({},code)});c.token='synthetic';
  await assert.rejects(c.batchUpdate('sheet_demo_001',[]));assert.equal(calls,1);
 }
});
test('audit 7 legacy transport never retries mutation, respects redirect block and quotas',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pem=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64');
 const credentials={type:'service_account',client_email:'sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com',project_id:'si-papigizi',private_key_id:'fake',private_key:'-----BEGIN PRIVATE KEY-----\n'+pem+'\n-----END PRIVATE KEY-----'};
 let sends=0,status=503;
 const transport=sheetsTransport({SIPAPI_SHEET_ID:'test_sheet_0000000000000',GOOGLE_SHEETS_CREDENTIALS_V2:JSON.stringify(credentials)},async(url,opts)=>{
  if(url.startsWith('https://oauth2.googleapis.com/'))return json({access_token:'synthetic',expires_in:3600});
  sends++;assert.equal(opts.redirect,'manual');return json({},status,{'Retry-After':'60'});
 });
 for(const s of [429,503,302]){status=s;sends=0;await assert.rejects(transport(':batchUpdate',{requests:[]}));assert.equal(sends,1);}
 status=429;sends=0;await assert.rejects(transport('/values/Pasien!A1:W'),/Kuota/);assert.equal(sends,1);
});
test('compatibility: monitoring transport uses the production V2 secret only and never falls back to legacy or Instalasi credentials',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pem=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64');
 const credentials=JSON.stringify({type:'service_account',project_id:'si-papigizi',client_email:'sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com',private_key_id:'compat-v2-only',private_key:'-----BEGIN PRIVATE KEY-----\n'+pem+'\n-----END PRIVATE KEY-----'});
 const base={SIPAPI_SHEET_ID:'test_sheet_0000000000000'};
 const other={GOOGLE_SHEETS_CREDENTIALS:credentials,INSTALASI_GOOGLE_CREDENTIALS:credentials};
 const never=()=>assert.fail('Missing V2 binding must fail before fetching');
 await assert.rejects(sheetsTransport({...base,...other},never)('/values/Pasien!A1:A2'),{status:503});
 await assert.rejects(sheetsTransport({...base,...other,GOOGLE_SHEETS_CREDENTIALS_V2:'invalid'},never)('/values/Pasien!A1:A2'),{status:503});
 const calls=[];
 const result=await sheetsTransport({...base,GOOGLE_SHEETS_CREDENTIALS:'invalid',INSTALASI_GOOGLE_CREDENTIALS:'invalid',GOOGLE_SHEETS_CREDENTIALS_V2:credentials},async(url,opts)=>{
  calls.push(url);assert.equal(opts.redirect,'manual');
  if(url==='https://oauth2.googleapis.com/token'){
   const parts=opts.body.get('assertion').split('.');
   assert.equal(JSON.parse(Buffer.from(parts[0],'base64url')).kid,'compat-v2-only');
   assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pair.publicKey,Buffer.from(parts[2],'base64url'),new TextEncoder().encode(parts[0]+'.'+parts[1])),true);
   return json({access_token:'mock-v2-token',expires_in:3600});
  }
  assert.equal(url,'https://sheets.googleapis.com/v4/spreadsheets/'+base.SIPAPI_SHEET_ID+'/values/Pasien!A1:A2');
  assert.equal(opts.headers.Authorization,'Bearer mock-v2-token');
  return json({values:[['RM'],['UJI']]});
 })('/values/Pasien!A1:A2');
 assert.deepEqual(result,{values:[['RM'],['UJI']]});assert.equal(calls.length,2);
});
test('audit 7 patient list/search read only patient sheet; short searches make zero reads, full ping still checks both',async()=>{
 let calls=[];
 const api=makeSheets({transport:async path=>{
  calls.push(path);
  if(path.startsWith('?'))return {properties:{title:'Uji'},sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:50}}}]};
  if(path.startsWith('/values:batchGet'))return {valueRanges:[{values:fixture},{values:[HDR_UKUR]}]};
  if(path.startsWith('/values/Pasien!'))return {values:fixture};
  throw Error('unexpected read');
 },lock:{}});
 const p=await api.dispatch('listPatients',[]);assert.deepEqual(p,[{rm:patient.rm,nm:patient.nm,bk:patient.bk}]);assert.equal(calls.length,1);assert.doesNotMatch(calls[0],/Pengukuran/);
 calls=[];assert.deepEqual(await api.dispatch('searchPatients',['Bay']),[{...p[0],dob:patient.dob}]);assert.equal(calls.length,1);
 calls=[];assert.deepEqual(await api.dispatch('searchPatients',[' ']),[]);assert.equal(calls.length,0);
 const r=await api.dispatch('ping',[{includePatients:true}]);assert.deepEqual(r.patients,p);assert.equal(calls.length,2);assert.match(calls[1],/Pengukuran/);
 calls=[];await assert.rejects(api.dispatch('ping',[{includePatients:true,extra:1}]),{status:400});assert.equal(calls.length,0);
});
test('audit 7 patient lists still reject malformed patient headers; full ping rejects missing measurement structure',async()=>{
 const api=makeSheets({transport:async path=>path.startsWith('?')?{sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2}}]}:path.startsWith('/values/Pasien')?{values:[['wrong']]}:{valueRanges:[{values:fixture},{values:[['incorrect']]}]},lock:{}});
 await assert.rejects(api.dispatch('listPatients',[]),{status:503});
 await assert.rejects(api.dispatch('ping',[{includePatients:true}]),{status:503});
});
const actor={uid:'test-uid',name:'Uji',username:'uji.user',asuhan:true,suhu:false,admin:false};
const write=lock=>lock.fetch(new Request('https://internal.invalid/instalasi-write',{method:'POST',body:JSON.stringify({method:'hitungGiziDewasa',args:[{}],actor})}));
test('audit 7 writer queue is bounded: excessive requests do not run or interrupt admitted writes',async()=>{
 let release,count=0;const gate=new Promise(r=>release=r);
 const lock=new InstalasiWriteLock({}, {}, {execute:async()=>{count++;await gate;return {success:true}}});
 const accepted=Array.from({length:8},()=>write(lock));
 const rejected=await write(lock);assert.equal(rejected.status,503);assert.match((await rejected.json()).error,/belum dijalankan/);
 release();assert.ok((await Promise.all(accepted)).every(r=>r.status===200));assert.equal(count,8);assert.equal(lock.pending,0);
});
test('audit 7 writer queue expires only before starting, not during confirmed processing',async()=>{
 let now=1000,release,started,executions=0;const gate=new Promise(r=>release=r),entrance=new Promise(r=>started=r);
 const lock=new InstalasiWriteLock({}, {}, {now:()=>now,execute:async()=>{executions++;started();await gate;return {success:true}}});
 const active=write(lock);await entrance;const waiting=write(lock);now+=20001;release();
 assert.equal((await active).status,200);assert.equal((await waiting).status,503);assert.equal(executions,1);assert.equal(lock.pending,0);
});
test('daily temperature panel ignores late responses',async()=>{
 const s=read('web/instalasi/IndexSuhu.html'),pending=[],ctx=vm.createContext({run:(method,arg)=>new Promise(resolve=>pending.push({method,arg,resolve})),must:r=>r,warnText:()=>'',render:()=>{},showWarnings:()=>{},recentSeq:0,todayRows:[],todayLabel:'',recentWarning:'',recentState:''});
 vm.runInContext(s.slice(s.indexOf('async function loadRecent()'),s.indexOf('function controls()')),ctx);
 const a=ctx.loadRecent(),b=ctx.loadRecent();assert.equal(pending[0].arg.todayOnly,true);assert.equal(pending[1].arg.todayOnly,true);
 pending[1].resolve({today:'2026-12-17',data:[{suhu:2}]});await b;pending[0].resolve({today:'2026-12-16',data:[{suhu:1}]});await a;
 assert.equal(ctx.todayRows[0].suhu,2);assert.match(ctx.todayLabel,/2026-12-17/);
});
test('audit 7 UI uses combined references, on-demand diagnostics, and one evaluated growth point set per plot',()=>{
 const adult=read('web/instalasi/IndexAsuhan.html'),dash=read('web/instalasi/Landing.html'),child=read('assets/private/status-gizi.html');
 assert.match(adult,/\.getAdultReferences\(\)/);assert.doesNotMatch(adult,/\.getDaftarRuangan\(\)|\.getDaftarNutrisionis\(\)/);
 assert.doesNotMatch(dash,/\$\('check'\)\.click\(\)/);
 assert.match(child,/const points=growthPoints\(\);renderFenton\(points\);plotWho\(points\);plotWho2\(points\)/);
 assert.match(child,/const gp=graphPoints\(spec,points\?\?growthPoints\(\)\)/);
 assert.match(child,/srv\('ping',\[\{includePatients:true\}\]/);
});
test('audit 7 portal admin loading suppresses duplicate refresh but forces reload after updates',()=>{
 const p=read('assets/index.html');
 assert.match(p,/adminInFlight&&!force/);assert.match(p,/adminInFlight=run;get\('refreshUsers'\)\.disabled=true/);
 assert.match(p,/finally\{if\(adminInFlight===run\)/);assert.equal((p.match(/await loadUsers\(\{force:true\}\)/g)||[]).length,3);
 assert.match(p,/adminRun\+\+;adminInFlight=0/);
});

test('final PES history query uses diagnosis column R only and preserves bounded Google read path',async()=>{
 let queried;const c=new GoogleSheetsClient({},async(url,opts)=>{queried=new URL(url);assert.equal(opts.method,'GET');return json({sheets:[]})});c.token='synthetic';
 await c.readSheets('sheet_demo_001',['Input_Dewasa'],{diagnosisOnly:true});
 assert.deepEqual(queried.searchParams.getAll('ranges'),["'Input_Dewasa'!R:R"]);
 c.request=async(_,{onBytes})=>{onBytes(MAX_SHEETS_BYTES+1);return{sheets:[]};};
 await assert.rejects(c.readSheets('sheet_demo_001',['Input_Dewasa'],{diagnosisOnly:true}),{status:413});
});

test('intervention history requests exactly R:S; same bounded read path, not the full clinical sheet',async()=>{
 let queried;
 const c=new GoogleSheetsClient({},async(url,opts)=>{queried=new URL(url);assert.equal(opts.method,'GET');return json({sheets:[]})});c.token='synthetic';
 await c.readSheets('sheet_demo_001',['Input_Dewasa'],{diagnosisOnly:true,interventionHistory:true});
 assert.deepEqual(queried.searchParams.getAll('ranges'),["'Input_Dewasa'!R:S"]);
 c.request=async(_,{onBytes})=>{onBytes(MAX_SHEETS_BYTES+1);return{sheets:[]};};
 await assert.rejects(c.readSheets('sheet_demo_001',['Input_Dewasa'],{diagnosisOnly:true,interventionHistory:true}),{status:413});
});
