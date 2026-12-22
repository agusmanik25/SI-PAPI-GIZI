import {Problem,json,errorResponse} from '../errors.js';
const fail=m=>{throw new Problem(400,m)};
const text=(v,n,required=false)=>{
 if(typeof v!=='string'||v.length>n||/[\x00-\x1f\x7f]/.test(v)||required&&!v.trim())fail('Definisi pemeriksaan tidak valid. Jangan sertakan data pasien.');
 return v.trim();
};
const decimal=v=>{if(v==='')return '';if(typeof v!=='string'||v.length>24||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v)||!Number.isFinite(Number(v))||Number(v)>1e9)fail('Angka rujukan tidak valid.');return v};
export const labKey=(name,unit)=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()+'\u0000'+unit.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function normalizeLabDefinition(d){
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['name','unit','min','max','source'].includes(k)))fail('Hanya definisi pemeriksaan, tanpa hasil pasien.');
 const name=text(d.name,100,true),unit=text(d.unit,30,true),min=decimal(d.min??''),max=decimal(d.max??''),source=text(d.source??'',240,min!==''||max!=='');
 if(min!==''&&max!==''&&Number(min)>Number(max))fail('Minimum melebihi maksimum.');
 return {name,unit,min,max,source};
}
// The master stores definitions only; no RM, results, names of patients or contact fields.
export async function labCatalog(storage,b){
 const {actor,kind,action}=b||{};
 if(actor?.asuhan!==true||typeof actor.uid!=='string'||!actor.uid||actor.uid.length>128||!['personal','shared'].includes(kind))throw new Problem(403,'Akses pemeriksaan tidak diberikan.');
 if(action==='list'){const current=await storage.get('catalog')||{revision:'',items:[]};return {revision:current.revision,items:current.items};}
 if(actor.readOnly===true||kind==='shared'&&actor.admin!==true)throw new Problem(403,'Hak tulis tidak diberikan.');
 if(!['add','remove','import','edit','setActive'].includes(action))fail('Aksi tidak dikenal.');
 return storage.transaction(async tx=>{
  const current=await tx.get('catalog')||{revision:'',items:[]};
  if(b.expected!==current.revision)throw new Problem(409,'Daftar berubah. Muat ulang.');
  let items=[...current.items];
  if(action==='remove'){
   if(typeof b.id!=='string'||!items.some(x=>x.id===b.id))fail('Pemeriksaan tidak ditemukan.');
   items=items.filter(x=>x.id!==b.id);
  }else if(action==='edit'||action==='setActive'){
   const index=items.findIndex(x=>x.id===b.id);
   if(typeof b.id!=='string'||index<0)fail('Pemeriksaan tidak ditemukan.');
   if(kind==='shared'&&b.confirm!=='SETUJUI DEFINISI')fail('Konfirmasi administrator diperlukan.');
   const previous=items[index];
   if(action==='setActive'){
    if(typeof b.active!=='boolean')fail('Status tidak valid.');
    items[index]={...previous,active:b.active};
   }else{
    const d=normalizeLabDefinition(b.definition);
    if(items.some(x=>x.id!==b.id&&labKey(x.name,x.unit)===labKey(d.name,d.unit)))throw new Problem(409,'Pemeriksaan dan satuan sudah terdaftar.');
    items[index]={...previous,...d,...(b.favorite===undefined?{}:{favorite:b.favorite===true})};
   }
  }else{
   const definitions=action==='import'?b.definitions:[b.definition];
   if(action==='import'&&(kind!=='shared'||!Array.isArray(definitions)||!definitions.length||definitions.length>50))fail('Maksimal 50 definisi per impor administrator.');
   if(kind==='shared'&&b.confirm!=='SETUJUI DEFINISI')fail('Konfirmasi administrator diperlukan.');
   for(const definition of definitions){const d=normalizeLabDefinition(definition);
   if(items.some(x=>labKey(x.name,x.unit)===labKey(d.name,d.unit)))throw new Problem(409,'Pemeriksaan dan satuan sudah terdaftar.');
   if(items.length>=150)fail('Maksimal 150 definisi. Hapus definisi yang tidak diperlukan.');
   if(kind==='shared'&&b.confirm!=='SETUJUI DEFINISI')fail('Konfirmasi administrator diperlukan.');
   items.push({...d,id:crypto.randomUUID(),favorite:b.favorite===true});}
  }
  const next={items,revision:crypto.randomUUID()};
  await tx.put('catalog',next);return next;
 });
}
export async function privateLabCatalog(storage,req){
 try{if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');return json(await labCatalog(storage,await req.json()));}
 catch(e){return errorResponse(e);}
}

export function normalizeLabDraft(raw){
 if(typeof raw!=='string'||raw.length>12000)fail('Draf pemeriksaan terlalu besar.');
 let list;try{list=JSON.parse(raw)}catch{fail('Format draf pemeriksaan tidak valid.');}
 if(!Array.isArray(list)||list.length>20)fail('Maksimal 20 pemeriksaan tambahan.');
 const clean=list.map(row=>{
  if(!row||Object.keys(row).some(k=>!['definition','value','confirmed'].includes(k))||typeof row.confirmed!=='boolean')fail('Draf pemeriksaan tidak valid.');
  return {definition:normalizeLabDefinition(row.definition),value:decimal(row.value),confirmed:row.confirmed};
 });
 return JSON.stringify(clean);
}
