import {Problem,json} from './errors.js';
// No production route is enabled; staging must explicitly opt in.
export const offlineEnabled=env=>env?.UAT_OFFLINE_ENABLED==='true'&&env?.FIREBASE_PROJECT_ID==='si-papi-gizi-staging'&&env?.APP_ORIGIN==='https://si-papi-gizi-staging.agusmanik25.workers.dev';
export function requestOperation(req,env,allowed){
 const id=req.headers.get('X-SIPAPI-Operation');
 if(id===null)return undefined;
 if(!offlineEnabled(env)||!allowed||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)))throw new Problem(403,'Operasi antrean tidak diizinkan.');
 return id;
}
// A pending receipt is deliberately never retried automatically after an uncertain write.
// Receipts store only operation id, digest and state, not patient content or API responses.
export async function onceOffline(storage,id,uid,method,args,write,isSuccess){
 if(!id)return write();
 const bytes=new TextEncoder().encode(JSON.stringify([id,uid,method,args]));
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const key='uat-offline:'+id;
 const prior=await storage.transaction(async tx=>{
  const previous=await tx.get(key);
  if(previous)return previous;
  await tx.put(key,{digest,state:'pending',at:Date.now()});
  return null;
 });
 if(prior){
  if(prior.digest!==digest)throw new Problem(409,'Identitas operasi tidak cocok.');
  if(prior.state==='confirmed')return {success:true,status:'ok',alreadySynced:true};
  throw new Problem(409,'Operasi sudah pernah dicoba. Periksa riwayat secara manual; tidak ada penulisan ulang.');
 }
 const result=await write();
 if(isSuccess(result))await storage.put(key,{digest,state:'confirmed',at:Date.now()});
 else await storage.put(key,{digest,state:'review',at:Date.now()});
 return result;
}
