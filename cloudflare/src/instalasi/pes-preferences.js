import {Problem,json,errorResponse} from '../errors.js';
import {PES_CATALOG} from './pes-catalog.js';
import {etiologyTypes,indicatorTypes} from './pes-suggestions.js';
const codes=new Set(PES_CATALOG.map(x=>x.kode));
export async function pesPreferences(storage,body){
 const {action,kind,uid,admin,readOnly}=body||{};
 if(typeof uid!=='string'||!uid||!['personal','shared'].includes(kind))throw new Problem(403,'Akses ditolak.');
 const key=kind==='personal'?'favorites':'templates';
 if(action==='list')return {success:true,items:await storage.get(key)||[]};
 if(readOnly||kind==='shared'&&!admin)throw new Problem(403,'Hak tulis tidak diberikan.');
 if(!['add','remove'].includes(action)||!codes.has(body.code))throw new Problem(400,'Terminologi tidak valid.');
 // Only fixed codes and approved category labels; no free text or patient detail.
 const e=body.etiology??'',s=body.indicator??'';
 if(!['',...etiologyTypes].includes(e)||!['',...indicatorTypes].includes(s)||kind==='personal'&&(e||s))throw new Problem(400,'Kategori template tidak valid.');
 const entry={code:body.code,etiology:e,indicator:s};
 return storage.transaction(async tx=>{
  let items=await tx.get(key)||[];
  const equal=x=>x.code===entry.code&&x.etiology===e&&x.indicator===s;
  if(action==='remove')items=items.filter(x=>!equal(x));
  else if(!items.some(equal))items.push(entry);
  if(new TextEncoder().encode(JSON.stringify(items)).length>60000)throw new Problem(400,'Daftar referensi terlalu besar.');
  await tx.put(key,items);return {success:true,items};
 });
}
export async function privatePES(storage,req){
 try{if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');return json(await pesPreferences(storage,await req.json()));}
 catch(e){return errorResponse(e);}
}
