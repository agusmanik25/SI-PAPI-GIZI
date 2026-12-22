// Derived, user-scoped suggestions only. No patient record or free-text narrative
// is ever inserted into or returned from this auxiliary database.
import {PES_CATALOG} from './pes-catalog.js';
import {rankPES,etiologyTypes} from './pes-suggestions.js';
import {pediatricAdimeEnabled} from '../pediatric-adime.js';
import {AppError} from './errors.js';

export const EVALUATIONS=Object.freeze(['Diagnosis baru','Belum teratasi','Membaik','Teratasi','Tidak dapat dinilai']);
const terms=new Map(PES_CATALOG.map(t=>[t.kode,t]));
const etiologySet=new Set(etiologyTypes);
const evaluationSet=new Set(EVALUATIONS);
const scopes=Object.freeze({
 'https://si-papi-gizi-staging.agusmanik25.workers.dev':{project:'si-papi-gizi-staging',scope:'staging'},
 'https://si-papigizi.web.id':{project:'si-papigizi',scope:'production'}
});
const scopeFor=env=>{
 const identity=scopes[env?.APP_ORIGIN];
 return identity?.project===env?.FIREBASE_PROJECT_ID?identity.scope:null;
};
export const diagnosisHistoryRequested=env=>env?.DIAGNOSIS_HISTORY_ENABLED==='true'||env?.DIAGNOSIS_HISTORY_PRODUCTION_ENABLED==='true';
export const diagnosisHistoryEnabled=env=>env?.DIAGNOSIS_HISTORY_ENABLED==='true'&&String(env?.PES_FROM_HISTORY??'true').toLowerCase()==='true'&&Boolean(scopeFor(env))&&(scopeFor(env)!=='production'||env.DIAGNOSIS_HISTORY_PRODUCTION_ENABLED==='true');
const empty=(enabled,available)=>({success:true,enabled,available,problems:[],byProblem:{}});
function validateModule(module,env){
 if(module!=='dewasa'&&module!=='anak')throw new AppError('Parameter tidak valid.',400);
 if(module==='anak'&&!pediatricAdimeEnabled(env))throw new AppError('Fungsi tidak ditemukan.',404);
}
function checkActor(actor,write=false){
 if(!actor?.uid||typeof actor.uid!=='string'||actor.asuhan!==true||(write&&actor.readOnlyAsuhan===true))throw new AppError('Akses ditolak.',403);
}
async function actorKey(actor,env){
 const bytes=new TextEncoder().encode('sipa-diagnosis-history-v1\0'+scopeFor(env)+'\0'+actor.uid);
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
async function verifiedDb(env){
 const db=env.DIAGNOSIS_DB;
 if(!db?.prepare)throw Error('diagnosis unavailable');
 const row=await db.prepare('SELECT scope FROM diagnosis_history_meta_v1 WHERE id=1').first();
 if(row?.scope!==scopeFor(env))throw Error('diagnosis scope mismatch');
 return db;
}

// Derivation only after a committed assessment. Exact catalog aliases, fixed
// etiology categories and exact evaluation suffixes are the sole accepted values.
// Count at most once per code/category per assessment, even if text repeats.
export function canonicalDiagnosisEntries(saved){
 const entries=new Map();
 const add=(code,kind,value)=>{
  const item=[code,kind,value];
  entries.set(JSON.stringify(item),item);
 };
 if(typeof saved!=='string'||saved.length>45000)return [];
 for(const entry of saved.split(' | ')){
  const ranked=rankPES(PES_CATALOG,[entry]);
  const code=ranked.problems[0]?.kode;
  if(!code||!terms.has(code))continue;
  add(code,'problem',code);
  for(const v of ranked.byProblem[code]?.etiologies||[])if(etiologySet.has(v))add(code,'etiology',v);
  const evaluation=entry.match(/ \[Evaluasi: ([^\]\r\n]+)\]$/)?.[1];
  if(evaluationSet.has(evaluation))add(code,'evaluation',evaluation);
 }
 return [...entries.values()];
}

export async function readDiagnosisHistory(module,actor,env){
 checkActor(actor);validateModule(module,env);
 if(!diagnosisHistoryEnabled(env))return empty(diagnosisHistoryRequested(env),false);
 try{
  const db=await verifiedDb(env),key=await actorKey(actor,env);
  const data=await db.prepare('SELECT problem_code,kind,value FROM diagnosis_history_v1 WHERE actor_key=? AND module=? ORDER BY kind,uses DESC,updated_at DESC,problem_code,value LIMIT 3000').bind(key,module).all();
  if(data.success===false||!Array.isArray(data.results))throw Error('diagnosis read failure');
  const response=empty(true,true);
  for(const row of data.results){
   const {problem_code:code,kind,value}=row;
   if(!terms.has(code))continue;
   if(kind==='problem'&&value===code){
    const t=terms.get(code);response.problems.push({kode:code,nama:t.nama});
   }else if(kind==='etiology'&&etiologySet.has(value)||kind==='evaluation'&&evaluationSet.has(value)){
    const group=response.byProblem[code]??={etiologies:[],evaluations:[]};
    group[kind==='etiology'?'etiologies':'evaluations'].push(value);
   }
  }
  return response;
 }catch{return empty(true,false);}
}

export async function learnDiagnosisHistory(method,result,actor,env){
 const module=method==='hitungGiziDewasa'?'dewasa':method==='saveAsuhanPediatrik'?'anak':null;
 if(!module||result?.success!==true||!diagnosisHistoryEnabled(env))return null;
 checkActor(actor,true);validateModule(module,env);
 const entries=canonicalDiagnosisEntries(result.data?.diagnosisGizi);
 if(!entries.length)return 'no-recognized-terms';
 try{
  const db=await verifiedDb(env),key=await actorKey(actor,env);
  // A single parameterized SQLite statement is atomic. Only normalized tokens
  // enter the JSON parameter; no clinical values or full PES string are bound.
  const out=await db.prepare(`INSERT INTO diagnosis_history_v1
   (actor_key,module,problem_code,kind,value,uses,updated_at)
   SELECT ?,?,json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),1,?
   FROM json_each(?) WHERE 1
   ON CONFLICT(actor_key,module,problem_code,kind,value)
   DO UPDATE SET uses=uses+1,updated_at=MAX(updated_at,excluded.updated_at)`)
   .bind(key,module,Date.now(),JSON.stringify(entries)).run();
  if(out.success!==true)throw Error('diagnosis write failure');
  return 'updated';
 }catch{return 'unavailable';}
}
