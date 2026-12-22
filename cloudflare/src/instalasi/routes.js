import {isPediatricRpc,pediatricAdimeEnabled,pediatricRpcEnabled,pediatricMode} from '../pediatric-adime.js';
import {canInspectDatabase} from '../database-inspection.js';
import {privateLabCatalog} from './lab-catalog.js';
import {privateNutritionFormulas} from './nutrition-formulas.js';
import {offlineEnabled,onceOffline} from '../uat-offline.js';
import {settingsInternal} from '../uat-settings.js';
import {privateClinicalReferences} from './clinical-references.js';
import {privatePES} from './pes-preferences.js';
// Integration boundary: SI-PAPI's existing verified Firebase session is the sole identity source.
import {Problem,json} from '../errors.js';
import {encode64} from '../auth.js';
import {AppError,publicError} from './errors.js';
import {API,authorizeMethod,executeRpc} from './data.js';
import {privateExtended,expireDraft} from './extended.js';
import {renderPage,routes} from './ui.js';

export function instalasiActor(who,{includeMonitoring=false}={}){
 const p=who?.p,uid=who?.uid;
 if(!p||p.active!==true||!['user','admin'].includes(p.role)||typeof uid!=='string'||!uid||uid.length>128||typeof p.name!=='string'||!p.name.trim())throw new Problem(403,'Akun tidak aktif atau profil tidak tersedia.');
 const actor={uid,name:p.name,asuhan:p.accessAsuhan===true,suhu:p.accessSuhu===true,admin:p.role==='admin'};
 if(p.readOnlyAsuhan===true)actor.readOnlyAsuhan=true;if(p.readOnlySuhu===true)actor.readOnlySuhu=true;
 // Monitoring permission is used only for page navigation, not Instalasi RPCs.
 if(includeMonitoring){actor.app2=p.accessApp2===true;actor.ncp=p.accessNcp===true;if(p.readOnlyApp2===true)actor.readOnlyApp2=true;}
 if(!actor.asuhan&&!actor.suhu&&!actor.app2&&!actor.ncp)throw new Problem(403,'Akses modul Instalasi Gizi tidak diberikan.');
 // Admin status does not implicitly grant access to either clinical/temperature module.
 return actor;
}

export function instalasiEnv(env){
 // Separate credentials/IDs; never fall back to the existing status-gizi database.
 const id=env.SIPAPI_SHEET_ID;
 return {
   PEDIATRIC_ADIME_ENABLED:pediatricAdimeEnabled(env)?'true':'false',PEDIATRIC_ADIME_MODE:pediatricMode(env),APP_ORIGIN:env.APP_ORIGIN,FIREBASE_PROJECT_ID:env.FIREBASE_PROJECT_ID,
   GOOGLE_SERVICE_ACCOUNT_JSON:env.INSTALASI_GOOGLE_CREDENTIALS,
   ASUHAN_SPREADSHEET_ID:env.INSTALASI_ASUHAN_SHEET_ID,
   TEMP_SPREADSHEET_ID:env.INSTALASI_SUHU_SHEET_ID,
   FORBIDDEN_SHEET_ID:id,
   APP_TIMEZONE:env.INSTALASI_TIMEZONE??'Asia/Makassar',
   TEMP_STORAGE_MODE:env.INSTALASI_TEMP_MODE??'PER_ROOM',
   TEMP_MASTER_HAS_HEADER:env.INSTALASI_TEMP_MASTER_HEADER??'false',
   PES_FROM_HISTORY:env.INSTALASI_PES_FROM_HISTORY??'true',
   DIAGNOSIS_DB:env.DIAGNOSIS_DB,
   DIAGNOSIS_HISTORY_ENABLED:env.DIAGNOSIS_HISTORY_ENABLED,
   DIAGNOSIS_HISTORY_PRODUCTION_ENABLED:env.DIAGNOSIS_HISTORY_PRODUCTION_ENABLED
 };
}
export function canViewInstalasi(page,actor){
 if(page==='database_admin')return canInspectDatabase(actor);
 return Object.hasOwn(routes,page)&&(page==='home'||page==='katalog'&&actor.catalog!==false||page==='rumus'&&actor.catalog!==false&&actor.asuhan===true||(!['katalog','rumus'].includes(page)&&(actor.asuhan||actor.suhu)&&(routes[page]==='adminAsuhan'?actor.admin&&actor.asuhan:actor[routes[page]]===true)));
}
export function instalasiPage(request,actor){
 const page=String(new URL(request.url).searchParams.get('page')||'home').toLowerCase();
 if(!Object.hasOwn(routes,page))throw new Problem(404,'Halaman tidak ditemukan.');
 const denied=!canViewInstalasi(page,actor);
 const nonce=encode64(crypto.getRandomValues(new Uint8Array(18)));
 const csp="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
 return {response:new Response(request.method==='HEAD'?null:renderPage(denied?'denied':page,actor,nonce),{status:denied?403:200,headers:{'Content-Type':'text/html; charset=utf-8'}}),csp};
}
export async function instalasiRpc(method,args,who,env,{resolveActor,execute=executeRpc,operation}){
 const actor=instalasiActor(who);
 if(isPediatricRpc(method)&&!pediatricRpcEnabled(env,method))throw new Problem(404,'Fungsi tidak ditemukan.');
 const spec=authorizeMethod(method,args,actor);
 if(spec.write){
  // Attribution comes from the existing private username registry, never request data.
  const registered=await resolveActor(actor.uid,env);
  if(registered?.uid!==actor.uid||typeof registered.username!=='string'||!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(registered.username))throw new Problem(409,'Username belum diatur. Hubungi administrator.');
  if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Penguncian database Instalasi Gizi belum tersedia.');
  const lock=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('sipapi-instalasi-writer-v1'));
  return lock.fetch('https://internal.invalid/instalasi-write',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method,args,actor:{...actor,username:registered.username},operation})});
 }
 return json({result:await execute(method,args,actor,instalasiEnv(env),{write:false})});
}
function validWriteActor(a){
 if(!a||typeof a.uid!=='string'||!a.uid||a.uid.length>128||typeof a.name!=='string'||!a.name.trim()||!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(a.username||'')||typeof a.asuhan!=='boolean'||typeof a.suhu!=='boolean'||typeof a.admin!=='boolean')throw new AppError('Akses ditolak.',403);
 return a;
}
// A new private binding/class isolates the append queue from the existing Status Gizi
// durable lock and from the username registry. No external route exposes this object.
export class InstalasiWriteLock {
 constructor(ctx,env,{execute=executeRpc,now=Date.now}={}){this.ctx=ctx;this.env=env;this.execute=execute;this.tail=Promise.resolve();this.pending=0;this.now=now;}
 async alarm(){const previous=this.tail;let release;this.tail=new Promise(r=>{release=r;});try{await previous;await expireDraft(this.ctx.storage);}finally{release();}}
 async fetch(req){
  // Do not start unbounded work when Sheets is slow. Never interrupt a write already in flight.
  const busy=()=>json({error:'Sistem sibuk. Permintaan belum dijalankan. Tunggu dan periksa riwayat sebelum mencoba kembali.'},503);
  if(this.pending>=8)return busy();
  this.pending++;const queuedAt=this.now();
  const previous=this.tail;let release;this.tail=new Promise(r=>{release=r;});
  try{
   await previous;
   if(this.now()-queuedAt>=20000)return busy();
   if(new URL(req.url).pathname==='/ui-settings')return await settingsInternal(this.ctx.storage,req);
   if(new URL(req.url).pathname==='/adult-lab-catalog')return await privateLabCatalog(this.ctx.storage,req);
   if(new URL(req.url).pathname==='/nutrition-formulas')return await privateNutritionFormulas(this.ctx.storage,req);
   if(new URL(req.url).pathname==='/clinical-references')return await privateClinicalReferences(this.ctx.storage,req);
   if(new URL(req.url).pathname==='/instalasi-pes-preferences')return await privatePES(this.ctx.storage,req);
   if(new URL(req.url).pathname==='/instalasi-draft')return await privateExtended(this.ctx.storage,req,'draft');
   if(req.method!=='POST'||new URL(req.url).pathname!=='/instalasi-write')throw new AppError('Akses ditolak.',403);
   const {method,args,actor:raw,operation}=await req.json(),actor=validWriteActor(raw);
   if(isPediatricRpc(method)&&!pediatricRpcEnabled(this.env,method))throw new AppError('Fungsi tidak ditemukan.',404);
   const spec=authorizeMethod(method,args,actor);
   if(!spec.write)throw new AppError('Akses ditolak.',403);
   if(operation&&(!offlineEnabled(this.env)||!['hitungGiziDewasa','saveTemperatureRecord'].includes(method)))throw new AppError('Antrean tidak diizinkan.',403);
   return json({result:await onceOffline(this.ctx.storage,operation,actor.uid,method,args,()=>this.execute(method,args,actor,instalasiEnv(this.env),{write:true}),r=>r?.success===true)});
  }catch(e){
   const err=publicError(e);
   return json({error:err.message},err.status);
  }finally{this.pending--;release();}
 }
}
