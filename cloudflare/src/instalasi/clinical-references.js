import {PES_CATALOG} from './pes-catalog.js';
import {Problem,json,errorResponse} from '../errors.js';
const baseLabs={
 Hb:{unit:'g/dL',min:'',max:'',source:''},Gds:{unit:'mg/dL',min:'',max:'',source:''},
 Albumin:{unit:'g/dL',min:'',max:'',source:''},Kolesterol:{unit:'mg/dL',min:'',max:'',source:''},
 Ureum:{unit:'mg/dL',min:'',max:'',source:''},Kreatinin:{unit:'mg/dL',min:'',max:'',source:''}
};
const blank=()=>({revision:'',labs:structuredClone(baseLabs),terms:[]});
const fail=m=>{throw new Problem(400,m)};
const text=(s,n,required=false)=>{if(typeof s!=='string'||s.length>n||(required&&!s.trim())||/[\x00-\x1f\x7f]/.test(s))fail('Teks referensi tidak valid.');return s.trim();};
const number=s=>{if(s==='')return '';if(typeof s!=='string'||s.length>30||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)||!Number.isFinite(Number(s))||Number(s)>1e9)fail('Batas rujukan tidak valid.');return s;};
export function normalizeClinicalReferences(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!raw.labs||Object.keys(raw.labs).length!==Object.keys(baseLabs).length||!Array.isArray(raw.terms)||raw.terms.length>150)fail('Format referensi tidak valid.');
 const labs={};
 for(const k of Object.keys(baseLabs)){
  const l=raw.labs[k];if(!l)fail('Pemeriksaan laboratorium belum lengkap.');
  const unit=text(l.unit,30,true),min=number(l.min),max=number(l.max),source=text(l.source,500,min!==''||max!==''||unit!==baseLabs[k].unit);
  if(min!==''&&max!==''&&Number(min)>Number(max))fail('Minimum melebihi maksimum.');
  labs[k]={unit,min,max,source};
 }
 const codes=new Set(),terms=raw.terms.map(t=>{
  const code=text(t.code,35,true).toUpperCase();if(!/^(NI|NC|NB|NO)(?:-\d+(?:\.\d+)*)$/.test(code)||codes.has(code))fail('Kode eNCPT tidak valid atau duplikat.');codes.add(code);
  if(typeof t.active!=='boolean')fail('Status istilah tidak valid.');
  const name=text(t.name,250,true),source=text(t.source,500,true);
  const etiologies=t.etiologies??[];if(!Array.isArray(etiologies)||etiologies.length>15)fail('Daftar etiologi tidak valid.');
  return {code,name,source,active:t.active,etiologies:[...new Set(etiologies.map(e=>text(e,250,true)))]};
 });
 const value={labs,terms};if(new TextEncoder().encode(JSON.stringify(value)).length>80000)fail('Paket referensi terlalu besar.');
 return value;
}
export async function privateClinicalReferences(storage,req){
 try{
  if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
  const b=await req.json(),actor=b.actor;
  if(!actor||typeof actor.uid!=='string'||!(actor.asuhan===true||actor.ncp===true))throw new Problem(403,'Akses referensi tidak diberikan.');
  if(b.action==='read'){const {revision,labs,terms}=await storage.get('clinical:active')||blank();return json({revision,labs,terms});}
  if(actor.admin!==true||actor.asuhan!==true||actor.readOnly===true)throw new Problem(403,'Hak administrasi referensi tidak diberikan.');
  if(b.action==='manage')return json({active:await storage.get('clinical:active')||blank(),draft:await storage.get('clinical:draft')||null,history:await storage.get('clinical:history')||[],catalog:PES_CATALOG.map(x=>({code:x.kode,name:x.nama}))});
  if(b.action==='version'){
   if(typeof b.revision!=='string'||!(/^[a-f0-9-]{36}$/).test(b.revision))fail('Versi tidak valid.');
   const result=await storage.get('clinical:version:'+b.revision);if(!result)throw new Problem(404,'Versi tidak tersedia.');return json(result);
  }
  if(!['saveDraft','publish'].includes(b.action))fail('Aksi tidak dikenal.');
  const scope=b.scope;
  if(scope!==undefined&&!['labs','terms'].includes(scope))fail('Lingkup referensi tidak valid.');
  const result=await storage.transaction(async tx=>{
   const prior=await tx.get('clinical:draft')||null;
   const active=await tx.get('clinical:active')||blank();
   if(b.expected!==(prior?.revision??'')||b.expectedActive!==active.revision)throw new Problem(409,'Referensi telah berubah. Muat ulang.');
   const meta={revision:crypto.randomUUID(),at:new Date().toISOString(),uid:actor.uid};
   if(b.action==='saveDraft'){
    const other=scope==='labs'?'terms':'labs';
    if(scope!==undefined&&(!b.data||Object.keys(b.data).length!==1||!Object.hasOwn(b.data,scope)))fail('Draf hanya boleh berisi lingkup yang dipilih.');
    const input=scope===undefined?b.data:{[scope]:b.data[scope],[other]:(prior||active)[other]};
    const data=normalizeClinicalReferences(input);const draft={...data,...meta};await tx.put('clinical:draft',draft);return {draft,active};
   }
   if(!prior||b.confirm!=='SETUJUI REFERENSI')fail('Konfirmasi publikasi tidak valid.');
   if(scope!==undefined&&JSON.stringify(prior[scope])===JSON.stringify(active[scope]))fail('Tidak ada perubahan pada lingkup ini untuk diterbitkan.');
   const review=text(b.review,500,true);
   // Immutable published snapshots. A restore is an explicit new draft/publish.
   const other=scope==='labs'?'terms':'labs';
   const input=scope===undefined?prior:{[scope]:prior[scope],[other]:active[other]};
   const published={...normalizeClinicalReferences(input),...meta,review};
   // Publish only the selected section. Preserve an existing unpublished draft in
   // the other section, including drafts created by the former combined editor.
   let remaining=null;
   if(scope!==undefined&&JSON.stringify(prior[other])!==JSON.stringify(active[other])){
    remaining={...normalizeClinicalReferences({[scope]:published[scope],[other]:prior[other]}),revision:crypto.randomUUID(),at:meta.at,uid:prior.uid};
   }
   let history=await tx.get('clinical:history')||[];
   if(history.length>=100)throw new Problem(409,'Batas versi konfigurasi tercapai. Hubungi administrator.');
   history=[{...meta,review},...history];
   await tx.put('clinical:version:'+published.revision,published);await tx.put('clinical:history',history);await tx.put('clinical:active',published);if(remaining)await tx.put('clinical:draft',remaining);else await tx.delete('clinical:draft');
   return {active:published,draft:remaining};
  });
  return json(result);
 }catch(e){return errorResponse(e);}
}
