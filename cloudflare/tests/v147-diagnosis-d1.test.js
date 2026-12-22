import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import {canonicalDiagnosisEntries,readDiagnosisHistory,learnDiagnosisHistory,diagnosisHistoryEnabled,EVALUATIONS} from '../src/instalasi/diagnosis-history.js';
import {executeRpc} from '../src/instalasi/data.js';
import {instalasiEnv} from '../src/instalasi/routes.js';

const schema=readFileSync(new URL('../src/instalasi/diagnosis-history-staging.sql',import.meta.url),'utf8');
const html=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const user={uid:'test-nutrisionis-a',asuhan:true,suhu:false,admin:false};
const other={...user,uid:'test-nutrisionis-b'};
const stage={APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',PEDIATRIC_ADIME_ENABLED:'true',DIAGNOSIS_HISTORY_ENABLED:'true',PES_FROM_HISTORY:'true'};
const A='[NI-1.2] Asupan energi tidak adekuat berkaitan dengan penurunan nafsu makan ditandai dengan FIKTIF SENSITIF 000123 [Evaluasi: Membaik]';
const B='[NI-1.3] Asupan energi berlebihan berkaitan dengan mual ditandai dengan CATATAN FIKTIF [Evaluasi: Belum teratasi]';
function dbFixture(scope='staging'){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(schema.replace("VALUES (1,'staging')","VALUES (1,'"+scope+"')"));
 const calls=[];
 const db={prepare(sql){
   let args=[];const statement={
    bind(...values){args=values;return statement;},
    async first(){calls.push({sql,args});return sqlite.prepare(sql).get(...args)||null;},
    async all(){calls.push({sql,args});return {success:true,results:sqlite.prepare(sql).all(...args)};},
    async run(){calls.push({sql,args});sqlite.prepare(sql).run(...args);return {success:true};}
   };return statement;
 }};
 return {db,sqlite,calls,env:{...stage,DIAGNOSIS_DB:db}};
}
const saved=diagnosisGizi=>({success:true,data:{diagnosisGizi,nama:'FIKTIF PERSON',noRM:'FICT-123',biokimia:'FICT SECRET'}});
test('canonical extraction only emits fixed catalog codes, generic etiologies and allowed evaluation; duplicate in one assessment counted once',()=>{
 assert.deepEqual(canonicalDiagnosisEntries(A+' | '+A),[['NI-1.2','problem','NI-1.2'],['NI-1.2','etiology','Penurunan nafsu makan'],['NI-1.2','evaluation','Membaik']]);
 assert.deepEqual(canonicalDiagnosisEntries('P bebas FIKTIF PERSON [Evaluasi: Membaik]'),[]);
 assert.ok(canonicalDiagnosisEntries(A.replace('Membaik','FIKTIF NAMA')).every(x=>x[1]!=='evaluation'));
 const arbitrary=A.replace('penurunan nafsu makan','catatan khusus FIKTIF PERSON').replace('Membaik','Teratasi');
 const entries=canonicalDiagnosisEntries(arbitrary);
 assert.deepEqual(entries,[['NI-1.2','problem','NI-1.2'],['NI-1.2','evaluation','Teratasi']]);
});
test('real SQLite schema and parameterized atomic upserts, frequency/recency rank and no count or patient text returned',async()=>{
 const {env,sqlite,calls}=dbFixture();
 try{
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(B),user,env),'updated');
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A+' | '+A),user,env),'updated');
  await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,env);
  const same=A.replace('penurunan nafsu makan','mual').replace('Membaik','Teratasi');
  await learnDiagnosisHistory('hitungGiziDewasa',saved(same),user,env);
  const r=await readDiagnosisHistory('dewasa',user,env);
  assert.deepEqual(r.problems.map(x=>x.kode),['NI-1.2','NI-1.3']);
  assert.deepEqual(r.byProblem['NI-1.2'],{etiologies:['Penurunan nafsu makan','Mual dan/atau muntah'],evaluations:['Membaik','Teratasi']});
  const rows=sqlite.prepare('SELECT * FROM diagnosis_history_v1').all();
  assert.equal(rows.find(r=>r.kind==='problem'&&r.problem_code==='NI-1.2').uses,3);
  assert.ok(rows.every(r=>r.actor_key.length===64&&r.actor_key!==user.uid));
  const serialized=JSON.stringify([rows,r,calls]);assert.doesNotMatch(serialized,/FIKTIF PERSON|FIKTIF SENSITIF|FICT-123|000123|CATATAN FIKTIF|FICT SECRET/);
  assert.doesNotMatch(JSON.stringify(r),/uses|updated_at|actor_key/);
  const plan=sqlite.prepare('EXPLAIN QUERY PLAN SELECT problem_code,kind,value FROM diagnosis_history_v1 WHERE actor_key=? AND module=? ORDER BY kind,uses DESC,updated_at DESC,problem_code,value LIMIT 3000').all(rows[0].actor_key,'dewasa');
  assert.match(JSON.stringify(plan),/diagnosis_history_rank_v1/);
 }finally{sqlite.close();}
});
test('separate actor/module and deployment environments; child gate unchanged',async()=>{
 const {env,sqlite}=dbFixture();
 try{
  await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,env);
  await learnDiagnosisHistory('saveAsuhanPediatrik',saved(B),user,env);
  await learnDiagnosisHistory('hitungGiziDewasa',saved(B),other,env);
  assert.deepEqual((await readDiagnosisHistory('dewasa',user,env)).problems.map(t=>t.kode),['NI-1.2']);
  assert.deepEqual((await readDiagnosisHistory('anak',user,env)).problems.map(t=>t.kode),['NI-1.3']);
  assert.deepEqual((await readDiagnosisHistory('dewasa',other,env)).problems.map(t=>t.kode),['NI-1.3']);
  assert.deepEqual((await readDiagnosisHistory('anak',other,env)).problems,[]);
  await assert.rejects(()=>readDiagnosisHistory('anak',user,{...env,PEDIATRIC_ADIME_ENABLED:'false'}),{status:404});
  await assert.rejects(()=>readDiagnosisHistory({uid:user.uid},other,env),{status:400});
  await assert.rejects(()=>readDiagnosisHistory('dewasa',{...user,asuhan:false,admin:true},env),{status:403});
  await assert.rejects(()=>learnDiagnosisHistory('hitungGiziDewasa',saved(A),{...user,readOnlyAsuhan:true},env),{status:403});
 }finally{sqlite.close();}
});
test('production activation requires separate explicitly enabled flag and matching D1 scope; no cross-database access',async()=>{
 const {env,sqlite,calls}=dbFixture('production');
 try{
  assert.equal((await readDiagnosisHistory('dewasa',user,env)).available,false);
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,env),'unavailable');
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM diagnosis_history_v1').get().n,0);
  const prod={...env,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'};
  assert.equal(diagnosisHistoryEnabled(prod),false);
  assert.deepEqual(await readDiagnosisHistory('dewasa',user,prod),{success:true,enabled:true,available:false,problems:[],byProblem:{}});
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,prod),null);
  const opted={...prod,DIAGNOSIS_HISTORY_PRODUCTION_ENABLED:'true'};
  assert.equal((await readDiagnosisHistory('dewasa',user,opted)).available,true);
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,opted),'updated');
  assert.ok(calls.length>0);
  assert.equal((await readDiagnosisHistory('dewasa',user,env)).available,false);
 }finally{sqlite.close();}
});
test('D1 absent, disabled, schema mismatch or failed API does not leak or fall back to a different database',async()=>{
 const {env,sqlite,calls}=dbFixture();
 try{
  const disabled={...env,PES_FROM_HISTORY:'false'};
  assert.deepEqual(await readDiagnosisHistory('dewasa',user,disabled),{success:true,enabled:true,available:false,problems:[],byProblem:{}});
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,disabled),null);
  assert.equal(await learnDiagnosisHistory('previewGiziDewasa',saved(A),user,env),null);
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',{success:false},user,env),null);
  assert.equal(calls.length,0);
  assert.equal((await readDiagnosisHistory('dewasa',user,{...env,DIAGNOSIS_DB:undefined})).available,false);
  assert.equal(await learnDiagnosisHistory('hitungGiziDewasa',saved(A),user,{...env,DIAGNOSIS_DB:undefined}),'unavailable');
  const broken={...env,DIAGNOSIS_DB:{prepare(){throw Error('FICT PRIVATE');}}};
  assert.doesNotMatch(JSON.stringify(await readDiagnosisHistory('dewasa',user,broken)),/FICT PRIVATE/);
 }finally{sqlite.close();}
});
test('RPC query uses existing verified role, no Sheets access or client actor override, and no write method',async()=>{
 const {env,sqlite}=dbFixture();
 try{
  const client={metadata(){throw Error('Unexpected Sheets request');}};
  const r=await executeRpc('getDiagnosisHistoryD1',['dewasa'],user,env,{client,write:false});
  assert.equal(r.available,true);
  await assert.rejects(()=>executeRpc('getDiagnosisHistoryD1',['dewasa'],{...user,asuhan:false,suhu:true,admin:true},env,{client}),{status:403});
  await assert.rejects(()=>executeRpc('getDiagnosisHistoryD1',['dewasa',{uid:other.uid}],user,env,{client}),{status:400});
  await assert.rejects(()=>executeRpc('getDiagnosisHistoryD1',['dewasa'],user,env,{client,write:true}),{status:403});
  const mapped=instalasiEnv({...env,INSTALASI_PES_FROM_HISTORY:'true'});
  assert.equal(mapped.DIAGNOSIS_DB,env.DIAGNOSIS_DB);
  assert.equal(mapped.DIAGNOSIS_HISTORY_ENABLED,'true');
 }finally{sqlite.close();}
});
test('UI mode cache is independent, failures never reuse adult history in child, and D1 ranking never selects evaluation automatically',()=>{
 const start=html.indexOf('  function diagnosisModule()');
 const end=html.indexOf('  const namaBulanIndo',start);
 const src=html.slice(start,end);
 const ctx={window:{sipapiChildMode:()=>false},diagnosisD1Cache:{dewasa:{enabled:true,available:true,problems:[{kode:'A'}],byProblem:{A:{evaluations:['Membaik']}}},anak:{enabled:true,available:true,problems:[{kode:'B'}],byProblem:{B:{evaluations:['Teratasi']}}}},rankedPES:[{kode:'LEGACY'}],pesByProblem:{LEGACY:{}},masterNCPT:[{kode:'A'},{kode:'B'}]};
 vm.createContext(ctx);vm.runInContext(src,ctx);
 assert.equal(ctx.currentDiagnosisHistory().ranked[0].kode,'A');
 ctx.window.sipapiChildMode=()=>true;assert.equal(ctx.currentDiagnosisHistory().ranked[0].kode,'B');
 ctx.diagnosisD1Cache.anak={enabled:true,available:false};assert.equal(ctx.currentDiagnosisHistory().ranked.length,0);
 ctx.diagnosisD1Cache.anak={enabled:false,available:false};assert.equal(ctx.currentDiagnosisHistory().ranked.length,0);
 ctx.window.sipapiChildMode=()=>false;ctx.diagnosisD1Cache.dewasa={enabled:false,available:false};assert.equal(ctx.currentDiagnosisHistory().ranked[0].kode,'LEGACY');
 assert.match(html,/evaluation.value=order.includes\(previous\)\?previous:''/);
 assert.match(html,/const order=\['',\.\.\.new Set\(\[\.\.\.rankedEvaluations,\.\.\.diagnosisEvaluationChoices\]\)\]/);
 assert.match(html,/const previous=evaluation.value/);
 assert.deepEqual(EVALUATIONS,['Diagnosis baru','Belum teratasi','Membaik','Teratasi','Tidak dapat dinilai']);
 assert.match(html,/Riwayat saran D1 tidak dapat diperbarui; asesmen sudah tersimpan. Jangan simpan ulang/);
});

test('RC private history on or requested: Sheets transport selects only intervention column S',async()=>{
 const {GoogleSheetsClient}=await import('../src/instalasi/google.js');
 const client=new GoogleSheetsClient({});
 client.request=async path=>{
  const q=new URLSearchParams(path.split('?')[1]);
  assert.deepEqual(q.getAll('ranges'),["'Input_Dewasa'!S:S"]);
  return {sheets:[]};
 };
 await client.readSheets('A'.repeat(40),['Input_Dewasa'],{diagnosisOnly:true,interventionHistory:true,interventionOnly:true});
});
