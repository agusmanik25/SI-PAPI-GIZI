import {Problem} from '../errors.js';
export const MEALPLAN_REFERENCE_VERSION='2c9a54d3cfb6ea78e682a7f79e5ac3403b79731c0fe1c8f4dd8a02c074cfa26a';
export const permissions=Object.freeze(['module','plan','plan.write','analysis','needs','foods','foods.write','import','urt','urt.write','recipes','recipes.write','standards','standards.write','diets','diets.write','factors','factors.write','prices','prices.write','export','backup','settings','archive','review','approve','restore']);
const groupRights={plan:'plan.write',prefs:'settings',food:'foods.write',urt:'urt.write',recipes:'recipes.write',diet:'diets.write',portionStandards:'standards.write',factors:'factors.write',factorMapping:'factors.write',prices:'prices.write',cost:'prices.write'};
const numeric='air_g energi_kkal protein_total_g protein_hewani_g protein_nabati_g lemak_g karbohidrat_g serat_g abu_g kalsium_mg fosfor_mg besi_mg magnesium_mg natrium_mg kalium_mg tembaga_mg seng_mg selenium_mcg vitamin_a_rae_mcg retinol_mcg beta_karoten_mcg karotenoid_total_mcg tiamin_b1_mg riboflavin_b2_mg niasin_b3_mg vitamin_c_mg folat_alami_mcg asam_folat_mcg folat_dfe_mcg vitamin_b12_mcg vitamin_d_mcg vitamin_e_mg vitamin_k_mcg'.split(' ');
const textFields=['nama_pangan','kelompok','tipe','nama_latin','asal','keterangan','sumber_url','sumber_lokal'];
const bad=(m='Data tidak valid.')=>{throw new Problem(400,m)};
const deny=()=>{throw new Problem(403,'Izin Meal Plan tidak diberikan.')};
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const str=(v,max=300,empty=false)=>{if(typeof v!=='string'||v.length>max||(!empty&&!v.trim()))bad();return v};
const id=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v)||/^(constructor|prototype|__proto__)$/i.test(v))bad('Kode tidak valid.');return v};
const number=(v,min=0,max=1e9,nullable=false)=>{if(nullable&&v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)bad('Nilai angka di luar rentang.');return v};
const array=(a,max=4000)=>{if(!Array.isArray(a)||a.length>max)bad();return a};
const unique=(rows,key)=>{if(new Set(rows.map(r=>r[key])).size!==rows.length)bad('Kode atau ID duplikat.');return rows};
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)bad('Tanggal tidak valid.');return v};
export function normalizeFood(v){if(!obj(v))bad();const out={kode_pangan:id(v.kode_pangan).toUpperCase(),basis_gram_edibel:100,status_detail:'data_lokal',nama_pangan:str(v.nama_pangan,300)};for(const k of textFields)if(k!=='nama_pangan'&&v[k]!=null)out[k]=str(v[k],2000,true);if(!out.sumber_lokal?.trim()&&!out.sumber_url?.trim())bad('Sumber data wajib diisi.');for(const k of numeric)if(Object.hasOwn(v,k))out[k]=number(v[k],0,k.endsWith('_g')?100:1000000,true);if(Object.hasOwn(v,'bdd_persen'))out.bdd_persen=number(v.bdd_persen,.01,100,true);if(Object.hasOwn(v,'inactive')){if(typeof v.inactive!=='boolean')bad();out.inactive=v.inactive}return out}
function item(i,recipe=false){if(!obj(i))bad();let r={kind:i.kind==='recipe'&&!recipe?'recipe':'food',grams:number(i.grams,.01,1000000,!recipe)};if(r.kind==='recipe')r.recipe=id(i.recipe);else r.code=id(i.code);for(const k of ['urtQty','urtFactor'])if(i[k]!=null)r[k]=number(i[k],.0001,1000000);for(const k of ['urtLabel','urtId'])if(i[k]!=null)r[k]=str(i[k],120,true);return r}
export function normalizeGroup(g,v){
 if(g==='cost'){if(typeof v!=='boolean')bad();return v}
 if(g==='plan'){if(!obj(v)||!Array.isArray(v.days)||v.days.length!==11||!Number.isInteger(v.portions))bad();return{id:id(v.id),name:str(v.name,150),diet:str(v.diet,100),portions:number(v.portions,1,100000),days:v.days.map(d=>{if(!Array.isArray(d)||d.length!==5)bad();return d.map(m=>array(m,100).map(i=>item(i)))})}}
 if(g==='prefs'){if(!obj(v)||!['light','dark'].includes(v.theme))bad();return {theme:v.theme,facility:str(v.facility,150,true),author:str(v.author,150,true),approver:str(v.approver,150,true)}}
 if(g==='diet'){let a=array(v,200).map(x=>str(x,100));if(!a.length||new Set(a.map(x=>x.toLowerCase())).size!==a.length)bad();return a}
 if(g==='recipes')return unique(array(v,1000).map(r=>({id:id(r.id),name:str(r.name,150),yield:number(r.yield,.01,1e6),...(r.portions!==undefined?{portions:Number.isInteger(r.portions)?number(r.portions,1,100000):bad('Jumlah porsi harus bulat.')}:{}),items:array(r.items,100).map(i=>item(i,true)),...Object.fromEntries(['origin','category','method','source'].filter(k=>r[k]!==undefined).map(k=>[k,str(r[k],k==='method'?2000:500,true)]))})),'id');
 if(g==='urt')return unique(array(v).map(r=>({id:id(r.id),code:id(r.code),label:str(r.label,120),grams:number(r.grams,.01,1e6),source:str(r.source,500),...(r.halaman_pdf!=null?{halaman_pdf:number(r.halaman_pdf,1,100000)}:{}),basis:'berat_edibel',...(r.nama_pangan?{nama_pangan:str(r.nama_pangan,300)}:{})})),'id');
 if(g==='prices')return unique(array(v,5000).map(r=>({id:id(r.id),code:id(r.code),price:number(r.price,0,1e9),date:day(r.date),supplier:str(r.supplier??'',150,true),note:str(r.note??'',300,true)})),'id');
 if(g==='portionStandards')return unique(array(v).map(r=>({id:id(r.id),...(r.recipe!==undefined?{recipe:id(r.recipe),...(r.rawGrams!==undefined?{rawGrams:number(r.rawGrams,.01,1e6)}:{}),...(r.urtQty!==undefined?{urtQty:number(r.urtQty,.01,1e6),urtLabel:str(r.urtLabel,120)}:{})}:{code:id(r.code)}),grams:number(r.grams,.01,1e6),diet:str(r.diet,100),...(r.source!==undefined?{source:str(r.source,500)}:{})})),'id');
 if(g==='factors')return unique(array(v,2000).map(r=>{let f=number(r.faktor_matang_ke_mentah,.001,1000);return {id:id(r.id),kelompok_sumber:str(r.kelompok_sumber,200),olahan:str(r.olahan,200),faktor_matang_ke_mentah:f,yield_mentah_ke_matang:1/f,status:['rujukan_uji','ambigu_tidak_otomatis'].includes(r.status)?r.status:'rujukan_uji',catatan:str(r.catatan??'',500,true),...(r.halaman_cetak!=null?{halaman_cetak:number(r.halaman_cetak,1,100000)}:{}),...(r.nomor_tabel!=null?{nomor_tabel:number(r.nomor_tabel,1,100000)}:{})}}),'id');
 if(g==='factorMapping')return unique(array(v,2000).map(r=>({kode_matang:id(r.kode_matang),kode_mentah:id(r.kode_mentah),nama_matang:str(r.nama_matang,300),nama_mentah:str(r.nama_mentah,300),id_faktor:id(r.id_faktor),faktor_matang_ke_mentah:number(r.faktor_matang_ke_mentah,.001,1000),status:'pemetaan_rujukan_uji',...(r.catatan!==undefined?{catatan:str(r.catatan,500)}:{})})),'kode_matang');
 bad('Kelompok data tidak dikenal.');
}
const now=()=>new Date().toISOString();
const parse=r=>r?JSON.parse(r.data):null;
const stmt=(db,q,...args)=>db.prepare(q).bind(...args);
const first=(db,q,...args)=>stmt(db,q,...args).first();
const all=async(db,q,...args)=>(await stmt(db,q,...args).all()).results;
const run=(db,q,...args)=>stmt(db,q,...args).run();
const changes=r=>r?.meta?.changes||0;
export function enabled(env){return env.MEALPLAN_BETA==='true'&&!!env.MEALPLAN_DB}
export async function rights(env,who){if(!enabled(env))return [];let r=await first(env.MEALPLAN_DB,'SELECT permissions FROM mp147_acl WHERE uid=?',who.uid);return r?JSON.parse(r.permissions).filter(x=>permissions.includes(x)):[]}
function can(a,p){if(!a.includes('module')||!a.includes(p))deny()}
function revision(v){if(typeof v!=='string'||v.length>128)bad();return v}
function scopeFor(g,uid){return ['plan','prefs'].includes(g)?'user:'+uid:'master'}
const getGroup=(db,scope,g)=>first(db,'SELECT group_key,data,revision FROM mp147_state WHERE scope=? AND group_key=?',scope,g);
function size(v,max=800000){const s=JSON.stringify(v);if(new TextEncoder().encode(s).length>max)throw new Problem(413,'Data terlalu besar. Pecah impor menjadi beberapa bagian.');return s}
const writeState=(db,scope,g,data,expected,rev,actor,at)=>expected===''?stmt(db,'INSERT OR IGNORE INTO mp147_state(scope,group_key,data,revision,actor,at) VALUES(?,?,?,?,?,?)',scope,g,data,rev,actor,at):stmt(db,'UPDATE mp147_state SET data=?,revision=?,actor=?,at=? WHERE scope=? AND group_key=? AND revision=?',data,rev,actor,at,scope,g,expected);
async function targetUser(env,who,uid,fetcher){id(uid);if(uid===who.uid)return;const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(env.FIREBASE_PROJECT_ID)+'/databases/(default)/documents/users/'+encodeURIComponent(uid),{headers:{Authorization:'Bearer '+who.token},signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Problem(r.status===404?404:403,'Profil pengguna tidak dapat diverifikasi.');}
export async function handleMealplan(env,who,b,{fetcher=fetch}={}){
 if(who?.p?.active!==true||!['admin','user'].includes(who.p.role))deny();
 if(!enabled(env))throw new Problem(503,'Meal Plan Beta belum diaktifkan.');
 const db=env.MEALPLAN_DB,a=await rights(env,who),admin=who.p.role==='admin'&&who.p.active===true;
 if(b.action==='recallSearch'){
  if(who.p.accessAsuhan!==true)deny();can(a,'foods');
  const q=str(b.query,100).trim();if(q.length<2)bad('Masukkan minimal dua karakter.');
  const rows=await all(db,`WITH codes AS (SELECT code FROM mp147_catalog UNION SELECT code FROM mp147_food),
  merged AS (SELECT j.code,json_patch(COALESCE(c.data,'{}'),COALESCE(f.data,'{}')) AS data FROM codes j LEFT JOIN mp147_catalog c ON c.code=j.code LEFT JOIN mp147_food f ON f.code=j.code)
  SELECT code,data FROM merged WHERE COALESCE(json_extract(data,'$.inactive'),0)=0 AND json_extract(data,'$.basis_gram_edibel')=100 AND instr(lower(COALESCE(json_extract(data,'$.nama_pangan'),'')),lower(?))>0 ORDER BY json_extract(data,'$.nama_pangan'),code LIMIT 30`,q);
  const urt=a.includes('urt')?(parse(await getGroup(db,'master','urt'))||[]):[];
  const foods=rows.map(r=>{const f=parse(r);return {code:r.code,name:f.nama_pangan,type:f.tipe||'',source:f.sumber_lokal||f.sumber_url||'',basis:f.basis_gram_edibel,values:Object.fromEntries(['energi_kkal','protein_total_g','lemak_g','karbohidrat_g'].map(k=>[k,typeof f[k]==='number'&&Number.isFinite(f[k])&&f[k]>=0?f[k]:null])),urt:urt.filter(u=>u.code===r.code&&u.basis==='berat_edibel'&&u.grams>0).map(u=>({label:u.label,grams:u.grams}))};});
  if(b.includeRecipes===true&&a.includes('recipes')){
   const recipes=(parse(await getGroup(db,'master','recipes'))||[]).filter(r=>r.name.toLowerCase().includes(q.toLowerCase())).slice(0,15);
   const codes=[...new Set(recipes.flatMap(r=>r.items.map(i=>i.code)))];
   if(codes.length){
    const selected=await all(db,'SELECT j.value AS code,c.data AS base,f.data AS overlay FROM json_each(?) j LEFT JOIN mp147_catalog c ON c.code=j.value LEFT JOIN mp147_food f ON f.code=j.value',JSON.stringify(codes));
    const catalog=new Map(selected.map(r=>[r.code,r.base||r.overlay?{...(r.base?JSON.parse(r.base):{}),...(r.overlay?JSON.parse(r.overlay):{})}:null]));
    const keys=['energi_kkal','protein_total_g','lemak_g','karbohidrat_g'];
    for(const r of recipes){if(!r.items.length||!Number.isFinite(r.yield)||r.yield<=0||r.items.some(i=>!catalog.get(i.code)||catalog.get(i.code).inactive||catalog.get(i.code).basis_gram_edibel!==100||!Number.isFinite(i.grams)||i.grams<=0))continue;
     const values=Object.fromEntries(keys.map(k=>[k,r.items.every(i=>Number.isFinite(catalog.get(i.code)[k])&&catalog.get(i.code)[k]>=0)?r.items.reduce((sum,i)=>sum+catalog.get(i.code)[k]*i.grams/r.yield,0):null]));
     foods.push({code:'recipe:'+r.id,name:r.name,type:'Resep',source:'Perhitungan bahan / berat hasil matang; kehilangan zat gizi tidak dimodelkan.',basis:100,values,urt:r.portions?[{label:'Porsi matang',grams:r.yield/r.portions}]:[]});
    }
   }
  }
  return {foods};
 }
 if(b.action==='accessInfo')return {enabled:true,permissions:a,admin,allowed:a.includes('module')};
 if(b.action==='listAclUsers'){
  if(!admin)deny();
  const base='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(env.FIREBASE_PROJECT_ID)+'/databases/(default)/documents/users';
  const users=[],seen=new Set();let pageToken='';
  for(let page=0;page<20;page++){
   const url=new URL(base);url.searchParams.set('pageSize','100');if(pageToken)url.searchParams.set('pageToken',pageToken);
   const r=await fetcher(url.toString(),{headers:{Authorization:'Bearer '+who.token},signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw new Problem(403,'Daftar pengguna tidak dapat diverifikasi.');
   const j=await r.json();if(!Array.isArray(j.documents??[]))bad('Daftar pengguna tidak valid.');
   for(const doc of j.documents??[]){const uid=doc.name?.split('/').at(-1),f=doc.fields;if(!f||!uid||seen.has(uid)||!/^[-A-Za-z0-9_]{1,128}$/.test(uid)||!['admin','user'].includes(f.role?.stringValue))continue;
    seen.add(uid);users.push({uid,name:String(f.name?.stringValue??'').slice(0,120),unit:String(f.unit?.stringValue??'').slice(0,120),role:f.role.stringValue,active:f.active?.booleanValue===true});}
   pageToken=j.nextPageToken??'';if(!pageToken)return {users:users.sort((a,b)=>a.name.localeCompare(b.name,'id'))};
  }
  throw new Problem(413,'Daftar pengguna terlalu banyak. Hubungi administrator.');
 }
 if(['getAcl','setAcl'].includes(b.action)){
  if(!admin)deny();const uid=id(b.uid);await targetUser(env,who,uid,fetcher);
  const current=await first(db,'SELECT permissions,revision FROM mp147_acl WHERE uid=?',uid);
  if(b.action==='getAcl')return {permissions:current?JSON.parse(current.permissions):[],revision:current?.revision??'',available:permissions};
  const p=array(b.permissions,permissions.length);if(p.some(x=>!permissions.includes(x))||new Set(p).size!==p.length||(!p.includes('module')&&p.length))bad('Izin tidak valid.');
  const expect=revision(b.expected),rev=crypto.randomUUID(),at=now(),data=JSON.stringify(p);
  let r=expect===''?await run(db,'INSERT OR IGNORE INTO mp147_acl(uid,permissions,revision,actor,at) VALUES(?,?,?,?,?)',uid,data,rev,who.uid,at):await run(db,'UPDATE mp147_acl SET permissions=?,revision=?,actor=?,at=? WHERE uid=? AND revision=?',data,rev,who.uid,at,uid,expect);
  if(changes(r)!==1)throw new Problem(409,'Izin telah berubah. Muat ulang.');return {ok:true,revision:rev}
 }
 can(a,'module');
 if(b.action==='load'){
  const cached=b.referenceVersions;
  const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),n=>n.toString(16).padStart(2,'0')).join('');
  if(cached!==undefined&&(!obj(cached)||Object.keys(cached).some(k=>!['food','urt','factors','factorMapping'].includes(k))||Object.values(cached).some(v=>typeof v!=='string'||v.length>128)))bad('Versi referensi tidak valid.');
  const compatible=b.baseVersion===MEALPLAN_REFERENCE_VERSION;
  const known=compatible&&cached?cached:{};
  const rows=await all(db,'SELECT group_key,data,revision FROM mp147_state WHERE scope=? OR scope=?','master','user:'+who.uid),result={},revisions={},unchanged=[],referenceHashes={};
  const cost=rows.find(r=>r.group_key==='cost'),priceAllowed=a.includes('prices')||a.includes('prices.write');
  for(const r of rows){
   if(r.group_key==='prices'&&(!priceAllowed||parse(cost)!==true))continue;
   if(r.group_key==='cost'&&!priceAllowed)continue;
   revisions[r.group_key]=r.revision;
   if(['urt','factors','factorMapping'].includes(r.group_key)){if(cached!==undefined)referenceHashes[r.group_key]=await digest(parse(r));if(known[r.group_key]===r.revision){unchanged.push(r.group_key);continue;}}
   result[r.group_key]=parse(r);
  }
  const selection='SELECT f.code,f.data,CASE WHEN c.code IS NULL THEN 0 ELSE 1 END AS known FROM mp147_food f LEFT JOIN mp147_catalog c ON c.code=f.code';
  let foodMode='full',overrides=[];
  if(known.food&&known.food===revisions.food){foodMode='unchanged';}
  else {
   const prior=known.food?await first(db,"SELECT id FROM mp147_audit WHERE scope='master' AND group_key='food' AND revision=? ORDER BY id DESC LIMIT 1",known.food):null;
   if(prior){foodMode='delta';overrides=await all(db,selection+" WHERE f.code IN (SELECT group_key FROM mp147_audit WHERE scope='food' AND id>? AND revision<>?) ORDER BY f.code",prior.id,known.food);}
   else overrides=await all(db,selection+' ORDER BY f.code');
  }
  const mapped=items=>items.map(r=>({code:r.code,data:parse(r),known:!!r.known}));
  if(cached!==undefined)referenceHashes.food=await digest(mapped(foodMode==='full'?overrides:await all(db,selection+' ORDER BY f.code')));
  // Refuse inconsistent revision and rows if a concurrent writer committed during the read.
  if((await getGroup(db,'master','food'))?.revision!==revisions.food)throw new Problem(409,'Referensi berubah saat sinkronisasi. Coba lagi.');
  return {state:result,revisions,overrides:mapped(overrides),permissions:a,uid:who.uid,reference:{baseVersion:MEALPLAN_REFERENCE_VERSION,unchanged,foodMode,hashes:referenceHashes}}
 }
 if(b.action==='save'){
  const g=b.group;if(!Object.hasOwn(groupRights,g)||g==='food')bad();can(a,groupRights[g]);if(b.import===true)can(a,'import');if(g==='cost'&&!admin)deny();
  if(g==='prices'&&parse(await getGroup(db,'master','cost'))!==true)deny();
  const scope=scopeFor(g,who.uid),value=normalizeGroup(g,b.value),expected=revision(b.expected),rev=crypto.randomUUID(),data=size(value),at=now();
  if(g==='prices'){const old=parse(await getGroup(db,'master','prices'))||[];const next=new Map(value.map(x=>[x.id,x]));for(const r of old){if(!next.has(r.id)||JSON.stringify(normalizeGroup('prices',[r])[0])!==JSON.stringify(next.get(r.id)))bad('Harga lama tidak boleh ditimpa/hapus. Tambahkan harga dengan tanggal baru.');}}
  let references=[];
  if(g==='plan'){const recipes=parse(await getGroup(db,'master','recipes'))||[];for(const i of value.days.flat(2)){if(i.kind==='recipe'){if(!recipes.some(r=>r.id===i.recipe))bad('Resep tidak tersedia.');}else references.push(i.code)}}
  if(g==='recipes')references=value.flatMap(r=>r.items.map(i=>i.code));
  if(['urt','prices','portionStandards'].includes(g))references=value.filter(r=>r.code!==undefined).map(r=>r.code);
  if(g==='portionStandards'){const recipes=parse(await getGroup(db,'master','recipes'))||[];if(value.some(r=>r.recipe&&!recipes.some(x=>x.id===r.recipe)))bad('Resep standar porsi belum tersedia.');}
  if(g==='factorMapping')references=value.flatMap(r=>[r.kode_matang,r.kode_mentah]);
  if(references.length){let absent=await first(db,'SELECT j.value AS code FROM json_each(?) j LEFT JOIN mp147_catalog c ON c.code=j.value LEFT JOIN mp147_food f ON f.code=j.value WHERE c.code IS NULL AND f.code IS NULL LIMIT 1',JSON.stringify([...new Set(references)]));if(absent)bad('Kode pangan belum tersedia: '+absent.code);}
  if(g==='factorMapping'){const fs=parse(await getGroup(db,'master','factors'))||[];for(const m of value){const f=fs.find(x=>x.id===m.id_faktor);if(!f||f.status==='ambigu_tidak_otomatis'||f.faktor_matang_ke_mentah!==m.faktor_matang_ke_mentah)bad('Faktor pemetaan tidak cocok atau ambigu.');}}
  const r=await writeState(db,scope,g,data,expected,rev,who.uid,at).run();if(changes(r)!==1)throw new Problem(409,'Data berubah di sesi lain. Muat ulang.');return {ok:true,revision:rev,value}
 }
 if(b.action==='saveFoods'){
  can(a,'foods.write');if(b.import===true)can(a,'import');
  const records=unique(array(b.records,100).map(normalizeFood),'kode_pangan');if(!records.length)bad();
  const expected=revision(b.expected),rev=crypto.randomUUID(),at=now();
  const existing=await all(db,'SELECT code,data FROM mp147_food WHERE code IN (SELECT value FROM json_each(?))',JSON.stringify(records.map(r=>r.kode_pangan)));
  const byCode=new Map(existing.map(x=>[x.code,parse(x)]));
  if(b.fillOnly===true){
   can(a,'import');
   const base=await all(db,'SELECT code,data FROM mp147_catalog WHERE code IN (SELECT value FROM json_each(?))',JSON.stringify(records.map(x=>x.kode_pangan))),original=new Map(base.map(x=>[x.code,parse(x)]));
   for(const r of records){const code=r.kode_pangan,prior=original.has(code)||byCode.has(code)?{...original.get(code),...byCode.get(code)}:null;if(!prior)continue;
    if(r.nama_pangan!==prior.nama_pangan||Object.keys(r).some(k=>!['kode_pangan','nama_pangan','status_detail','basis_gram_edibel','sumber_lokal','sumber_url',...numeric,'bdd_persen'].includes(k)))bad('Impor isi-kosong hanya menambah nilai dan sumber.');
    for(const k of [...numeric,'bdd_persen'])if(Object.hasOwn(r,k)&&prior[k]!=null&&r[k]!==prior[k])bad('Nilai lama tidak boleh ditimpa: '+code+' '+k);
   }
  }
  const payload=size(records.map(x=>({...byCode.get(x.kode_pangan),...x})),200000);
  // Both statements commit atomically. The second can write only if the CAS in the first acquired its unique revision.
  const results=await db.batch([writeState(db,'master','food','{}',expected,rev,who.uid,at),
  stmt(db,`INSERT INTO mp147_food(code,data,revision,actor,at)
 SELECT json_extract(j.value,'$.kode_pangan'),j.value,?,?,? FROM json_each(?) j
 WHERE EXISTS(SELECT 1 FROM mp147_state WHERE scope='master' AND group_key='food' AND revision=?)
 ON CONFLICT(code) DO UPDATE SET data=excluded.data,revision=excluded.revision,actor=excluded.actor,at=excluded.at`,rev,who.uid,at,payload,rev)]);
  if(changes(results[0])!==1)throw new Problem(409,'Master pangan berubah. Muat ulang.');return {ok:true,revision:rev}
 }
 if(b.action==='authorize'){if(!['export','backup','review','archive'].includes(b.permission))bad();can(a,b.permission);return {ok:true}}
 if(b.action==='history'){
  can(a,'review');let g=str(b.group,128);if(!Object.hasOwn(groupRights,g))bad();
  if(['prices','cost'].includes(g)&&!(a.includes('prices')||a.includes('prices.write')))deny();
  let scope=g==='plan'||g==='prefs'?'user:'+who.uid:g==='food'?'food':'master';
  let rows=await all(db,`SELECT h.id,h.group_key,h.revision,h.actor,h.at,
  (SELECT r.decision FROM mp147_review r WHERE r.audit_id=h.id ORDER BY r.at DESC LIMIT 1) AS decision
  FROM mp147_audit h WHERE h.scope=? AND (?='food' OR h.group_key=?) ORDER BY h.id DESC LIMIT 100`,scope,g,g);return {rows}
 }
 if(['reviewRecord','restoreRecord'].includes(b.action)){
  can(a,b.action==='reviewRecord'?'approve':'restore');can(a,'review');
  if(!Number.isInteger(b.id)||b.id<1)bad();
  let r=await first(db,'SELECT * FROM mp147_audit WHERE id=?',b.id);
  if(!r||!['master','food','user:'+who.uid].includes(r.scope))deny();
  let g=r.scope==='food'?'food':r.group_key;
  if(!Object.hasOwn(groupRights,g))bad();
  if(['prices','cost'].includes(g)&&!(a.includes('prices')||a.includes('prices.write')))deny();
  if(b.action==='reviewRecord'){
   if(!['ditinjau','perlu_koreksi'].includes(b.decision))bad();
   const note=str(b.note,500);
   await run(db,'INSERT INTO mp147_review(audit_id,reviewer,at,decision,note) VALUES(?,?,?,?,?) ON CONFLICT(audit_id,reviewer) DO UPDATE SET at=excluded.at,decision=excluded.decision,note=excluded.note',b.id,who.uid,now(),b.decision,note);
   return {ok:true,status:'Tinjauan internal, bukan validasi klinis.'}
  }
  if(['prices','cost'].includes(g))bad('Harga historis tidak dipulihkan dengan menimpa; tambahkan harga baru.');
  can(a,groupRights[g]);const current=await getGroup(db,r.scope==='food'?'master':r.scope,g);
  if(!current||current.revision!==revision(b.expected))throw new Problem(409,'Versi berubah. Muat ulang.');
  if(g==='food'&&r.scope!=='food')bad('Pilih riwayat kode pangan.');
  return handleMealplan(env,who,g==='food'?{action:'saveFoods',expected:b.expected,records:[parse(r)]}:{action:'save',group:g,value:parse(r),expected:b.expected},{fetcher});
 }
 if(b.action==='archive'){
  can(a,'archive');let g=await getGroup(db,'user:'+who.uid,'plan');if(!g)bad('Simpan menu dahulu.');
  let plan=parse(g),master=await all(db,"SELECT group_key,data,revision FROM mp147_state WHERE scope='master'");let groups=Object.fromEntries(master.map(x=>[x.group_key,parse(x)]));
  if(!(a.includes('prices')||a.includes('prices.write'))||groups.cost!==true)delete groups.prices;
  let codes=new Set();for(const i of plan.days.flat(2)){if(i.kind==='recipe'){const r=groups.recipes?.find(r=>r.id===i.recipe);for(let x of r?.items??[])codes.add(x.code)}else codes.add(i.code)}
  for(const x of groups.factorMapping??[])if(codes.has(x.kode_matang))codes.add(x.kode_mentah);
  const selected=await all(db,'SELECT j.value AS code,c.data AS base,f.data AS overlay FROM json_each(?) j LEFT JOIN mp147_catalog c ON c.code=j.value LEFT JOIN mp147_food f ON f.code=j.value',JSON.stringify([...codes]));
  const catalog=Object.fromEntries(selected.map(r=>[r.code,r.base||r.overlay?{...(r.base?JSON.parse(r.base):{}),...(r.overlay?JSON.parse(r.overlay):{})}:null]));
  let snapshot={plan,planRevision:g.revision,catalog,groups,masterRevisions:Object.fromEntries(master.map(x=>[x.group_key,x.revision])),status:'UJI_INTERNAL',source:'TKPI/Panganku v0.1.5 dan master lokal'};
  const archiveId=crypto.randomUUID();await run(db,'INSERT INTO mp147_archive(id,uid,at,title,data) VALUES(?,?,?,?,?)',archiveId,who.uid,now(),plan.name,size(snapshot,1500000));return {ok:true,id:archiveId}
 }
 if(b.action==='archives'){can(a,'archive');return {rows:await all(db,'SELECT id,at,title FROM mp147_archive WHERE uid=? ORDER BY at DESC LIMIT 100',who.uid)}}
 if(b.action==='archiveRead'){can(a,'archive');let r=await first(db,'SELECT data FROM mp147_archive WHERE uid=? AND id=?',who.uid,id(b.id));if(!r)throw new Problem(404,'Arsip tidak ada.');let s=parse(r);if(!(a.includes('prices')||a.includes('prices.write')))delete s.groups.prices;return {archive:s}}
 throw new Problem(400,'Operasi Meal Plan tidak dikenal.');
}
