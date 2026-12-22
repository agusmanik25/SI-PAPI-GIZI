import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {inspectDatabase,parseSpreadsheetLink,canInspectDatabase} from '../src/database-inspection.js';
import {GROWTH_CHARTS} from '../src/growth-chart-assets.js';
import {HDR_PASIEN,HDR_UKUR} from '../src/schema.js';
const key='si-papi-gizi-staging',email='sipapi-sheets-staging@'+key+'.iam.gserviceaccount.com';
const env={FIREBASE_PROJECT_ID:key,APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',SIPAPI_SHEET_ID:'A'.repeat(40),INSTALASI_ASUHAN_SHEET_ID:'B'.repeat(40),INSTALASI_SUHU_SHEET_ID:'C'.repeat(40),GOOGLE_SHEETS_CREDENTIALS_V2:JSON.stringify({type:'service_account',project_id:key,client_email:email,private_key:'NEVER RETURN'}),INSTALASI_GOOGLE_CREDENTIALS:JSON.stringify({type:'service_account',project_id:key,client_email:email})};
const who={uid:'fake',p:{role:'admin',active:true,accessApp2:true,accessAsuhan:true,accessSuhu:true}};
const link=x=>'https://docs.google.com/spreadsheets/d/'+x.repeat(40)+'/edit';
test('database inspection is staging only, admin, module permission and read-only gate, with no activation operation',async()=>{
 for(const [e,w,b,status] of [
 [{...env,FIREBASE_PROJECT_ID:'si-papigizi'},who,{module:'app2',action:'status'},404],
 [env,{p:{...who.p,role:'user'}},{module:'app2',action:'status'},403],
 [env,{p:{...who.p,accessApp2:false}},{module:'app2',action:'status'},403],
 [env,{p:{...who.p,readOnlyAsuhan:true}},{module:'asuhan',action:'status'},403],
 [env,who,{module:'suhu',action:'activate'},400],
 [env,who,{module:'app2',action:'check',link:link('B')},409],
 [env,who,{module:'app2',action:'check',link:'https://example.com/'},400]]){
 await assert.rejects(inspectDatabase(e,w,b,{read:()=>{assert.fail('must not read');}}),{status});
 }
 assert.equal(canInspectDatabase({admin:true,asuhan:true,databaseInspection:false}),false);
});
test('metadata only; exact stage identity and schema preview, no private key or data returned',async()=>{
 const r=await inspectDatabase(env,who,{module:'app2',action:'check',link:link('D')},{read:async(e,m,id)=>{assert.equal(id,'D'.repeat(40));assert.equal(m,'app2');return {properties:{timeZone:'Asia/Makassar'},sheets:[{properties:{title:'Private data'}}]};}});
 assert.equal(r.serviceAccount,email);assert.equal(r.sheetCount,1);assert.equal(r.activationAvailable,false);
 assert.deepEqual(r.schema,{Pasien:HDR_PASIEN,Pengukuran:HDR_UKUR});assert.doesNotMatch(JSON.stringify(r),/NEVER RETURN|Private data|DDDDDDDDDD/);
 assert.equal(parseSpreadsheetLink(link('D')+'#gid=0'),'D'.repeat(40));
});
test('filename helper preserves extension, rejects paths and reserved names, WITA date, cancellation',()=>{
 const src=readFileSync(new URL('../web/instalasi/ExportNames.html',import.meta.url),'utf8').replace(/<\/?script[^>]*>/g,'');
 const window={prompt:()=>null};const document={title:'Report'};vm.runInNewContext(src,{window,document,Intl,Date});const n=window.SIPAPI_EXPORT_NAME;
 assert.equal(n.normalize('Laporan.xlsx','xlsx'),'Laporan.xlsx');assert.equal(n.normalize('Laporan.pdf','xlsx'),'Laporan.xlsx');
 for(const s of ['../a','a/b','CON','a.xlsx.xlsx','a:bad',''])assert.equal(n.normalize(s,'xlsx'),null);
 assert.equal(n.make('SI-PAPI-Suhu','xlsx','2026-12'),'SI-PAPI-Suhu_2026-12.xlsx');assert.equal(n.choose('SI-PAPI','pdf'),null);
 assert.match(n.make('SI-PAPI','pdf'),/^SI-PAPI-?[_]?\d{4}-\d{2}-\d{2}\.pdf$/);
});
test('external chart bytes match exact allowlist with SHA-256 and all 20 charts',()=>{
 assert.equal(Object.keys(GROWTH_CHARTS).length,20);
 for(const [name,info] of Object.entries(GROWTH_CHARTS)){
  assert.match(name,/^[a-f0-9]{24}\.(webp|jpg|png)$/);const digest=createHash('sha256').update(readFileSync(new URL('../assets/private/growth-charts/'+name,import.meta.url))).digest('hex');
  assert.equal(digest,info.sha256);assert.ok(digest.startsWith(name.split('.')[0]));
 }
});
test('compact ADIME report preserves every stored field, zero, clinical free text and recorder',()=>{
 const src=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
 const fn=src.slice(src.indexOf('  function adultReport('),src.indexOf("  E('printAdult').addEventListener"));
 function node(){return {children:[],dataset:{},classList:{add(){}},textContent:'',append(n){this.children.push(n)},replaceChildren(){this.children=[]},insertRow(){const n=node();this.append(n);return n}}}
 const root=node();let preview=false;
 const numericFields=['Versi estimasi','Metode energi','Faktor aktivitas','Faktor stres','REE/BMR (kkal)','Total energi dasar (kkal)','Target energi (kkal)','Estimasi cairan, bukan terapi (ml)','Protein (g)','Protein (kkal)','Protein (%)','Lemak (g)','Lemak (kkal)','Lemak (%)','Karbohidrat (g)','Karbohidrat (kkal)','Karbohidrat (%)','Total makro (kkal)','Total makro (%)','Rincian lainnya'];
 const values=numericFields.map((k,i)=>[k,i===2?0:'SYNTHETIC_'+i]);values.push(['Usia (tahun)',50],['Opsional kosong',null]);
 const ctx=vm.createContext({document:{createElement:node},E:()=>root,witaDateTime:()=>'WITA',estimateFields:()=>values,splitStoredAdultCarePlan:()=>null,showPrintPreview:()=>{preview=true;}});
 vm.runInContext(fn,ctx);
 ctx.adultReport({noRM:'FAKE-RM',nama:'FAKE-PATIENT',ruangan:'FAKE-ROOM',usia:51,estimasi:{usia:50},diet:'Free text legacy',diagnosisGizi:'PES content',fisikKlinis:'Physical content',biokimia:'Lab content',nutrisionis:'FAKE RECORDER'});
 const walk=n=>[n.textContent,...n.children.flatMap(walk)],texts=walk(root);
 for(const [,v] of values)if(v!==null)assert.ok(texts.includes(String(v)),String(v));
 for(const s of ['FAKE-RM','FAKE-PATIENT','FAKE-ROOM','Free text legacy','PES content','Physical content','Lab content','FAKE RECORDER'])assert.ok(texts.includes(s),s);
 assert.ok(preview);assert.ok(texts.some(s=>s.includes('Opsional kosong')));
});
