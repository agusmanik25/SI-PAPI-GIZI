// Separate staging and clinical monitoring in a new tab of the configured Status Gizi spreadsheet.
// All mutations target only the verified new tab; no migration or legacy cell writes.
import {Problem,json,errorResponse} from './errors.js';
import {createHash} from 'node:crypto';
import {sheetsTransport} from './google.js';
import {HDR_PASIEN,HDR_UKUR} from './schema.js';
import {stagingIdentity,productionIdentity} from './release-identity.js';
import {pediatricAge} from './pediatric-preview.js';
import {childAnthro} from './pediatric-anthro.js';

export const ANAK_ROUTE='/apps/status-gizi-anak-remaja';
export const ANAK_API='/api/anak-remaja';
export const ANAK_SHEET='AnakRemaja_v1';
export const ANAK_HEADERS=Object.freeze(['UAT_RECORD_UUID','ID_FIKTIF','TGL_LAHIR','JK','TGL_UKUR','RUANGAN_FIKTIF','BB_KG','TB_CM','ELIGIBLE','USIA_BULAN','IMT_U_Z','IMT_U_KATEGORI','TB_U_Z','TB_U_KATEGORI','ACUAN','CATATAN_ACUAN','PETUGAS','WAKTU_UTC']);
export const ANAK_CLINICAL_HEADERS=Object.freeze(ANAK_HEADERS.map((h,i)=>({0:'RECORD_UUID',1:'NO_RM',5:'RUANGAN'})[i]??h));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const synthetic=/^UAT-[A-Z0-9][A-Z0-9-]{1,29}$/;
const clinicalText=(value,max)=>typeof value==='string'&&value===value.trim()&&value.length>0&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value)&&!/^UAT[-_]/i.test(value);
const validIdentity=(code,room,mode)=>mode==='clinical'?clinicalText(code,100)&&clinicalText(room,150):synthetic.test(code||'')&&synthetic.test(room||'');
const sheetId=/^[\w-]{20,200}$/;
const otherIds=['INSTALASI_ASUHAN_SHEET_ID','INSTALASI_SUHU_SHEET_ID'];
// Hash of the previously verified production Status Gizi ID. Never expose the ID in this patch.
const productionSheetHash='4f7c27f43d3fd092fa98fe594cc6af2f0174048146d5426095922aa6a0cf57de';
const parseCred=x=>{try{return JSON.parse(x||'');}catch{return null;}};
export const anakMode=env=>stagingIdentity(env)&&env.ANAK_REMAJA_STAGING_ENABLED==='true'?'uat':productionIdentity(env)&&env.ANAK_REMAJA_PRODUCTION_ENABLED==='true'?'clinical':'disabled';
export const anakEnabled=env=>anakMode(env)!=='disabled';
export const canAnak=(env,p)=>anakEnabled(env)&&p?.active===true&&p.accessApp2===true&&['admin','user'].includes(p.role);
export function requireAnak(env,p,write=false){
 if(!anakEnabled(env))throw new Problem(404,'Fitur tidak tersedia.');
 if(!canAnak(env,p)||write&&p.readOnlyApp2===true)throw new Problem(403,'Akses modul tidak diberikan.');
}
export function environmentLabel(env,kind){
 if(stagingIdentity(env))return kind==='mealplan'?'Lingkungan staging · data fiktif. Database terpisah untuk pengujian.':'Lingkungan staging · data fiktif'+(anakEnabled(env)?' · Pengukuran baru khusus usia kurang dari 5 tahun. Anak dan Remaja di modul terpisah.':'');
 if(productionIdentity(env))return kind==='mealplan'?'Lingkungan produksi · data disimpan menggunakan sesi SI-PAPI GIZI.':'Lingkungan produksi'+(anakEnabled(env)?' · Pengukuran baru khusus usia kurang dari 5 tahun. Anak dan Remaja di modul terpisah.':'');
 return 'Identitas lingkungan belum terverifikasi.';
}
export function decorateEnvironment(html,env,kind){
 const label=environmentLabel(env,kind);
 if(kind!=='mealplan')return html.replaceAll('Lingkungan uji · data fiktif',label);
 const name=productionIdentity(env)?'produksi':stagingIdentity(env)?'staging':'belum terverifikasi';
 return html.replaceAll('Data disimpan ke database staging menggunakan sesi SI-PAPI GIZI.',label)
  .replaceAll('Versi staging 1.4.7 Hybrid','Versi '+name+' 1.4.7 Hybrid')
  .replaceAll('Data tersimpan di database staging.','Data tersimpan di database '+name+'.')
  .replaceAll('bahan ke staging?','bahan ke database '+name+'?')
  .replaceAll('Database staging tersedia.','Database '+name+' tersedia.')
  .replaceAll('Database staging belum tersimpan.','Database '+name+' belum tersimpan.');
}
export function anakConfig(env){
 if(!anakEnabled(env))throw new Problem(404,'Fitur tidak tersedia.');
 const id=env.SIPAPI_SHEET_ID,c=parseCred(env.GOOGLE_SHEETS_CREDENTIALS_V2);
 // Reuse only the verified existing staging Status Gizi configuration. No new credential, no request-supplied ID.
 const mode=anakMode(env),isProd=mode==='clinical';
 if(!sheetId.test(id||'')||id.startsWith('GANTI_')||(createHash('sha256').update(id).digest('hex')===productionSheetHash)!==isProd||otherIds.some(k=>!sheetId.test(env[k]||'')||env[k]===id))throw new Problem(503,'ID Status Gizi belum terverifikasi atau bertabrakan.');
 const emailOK=isProd?typeof c?.client_email==='string'&&c.client_email.endsWith('@si-papigizi.iam.gserviceaccount.com')&&/^[-a-z0-9]+@[-a-z0-9.]+$/.test(c.client_email):c?.client_email==='sipapi-sheets-staging@si-papi-gizi-staging.iam.gserviceaccount.com';
 if(c?.type!=='service_account'||c.project_id!==env.FIREBASE_PROJECT_ID||!emailOK||typeof c.private_key!=='string'||!c.private_key.startsWith('-----BEGIN PRIVATE KEY-----')||typeof c.private_key_id!=='string')throw new Problem(503,'Service account Status Gizi belum terverifikasi.');
 return {id,mode};
}
const todayWita=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function anakPreview(input,{today=todayWita(),mode='uat'}={}){
 if(!['uat','clinical'].includes(mode))throw new Problem(404,'Fitur tidak tersedia.');
 const age=pediatricAge(input?.birth,input?.exam);
 if(!age||age.months<60||age.months>=216||input.exam>today)throw new Problem(400,'Usia ukur harus 5 sampai kurang dari 18 tahun; tanggal pengukuran tidak boleh mendatang.');
 if(!validIdentity(input.code,input.room,mode))throw new Problem(400,mode==='uat'?'Gunakan kode pasien dan ruangan fiktif berawalan UAT-.':'Lengkapi No. RM dan ruangan yang valid; kode UAT tidak diterima.');
 if(mode==='uat'&&(input.fictional!==true||input.clinicalConfirmed===true))throw new Problem(400,'Konfirmasi data fiktif diperlukan.');
 if(mode==='clinical'&&(input.fictional!==false||input.clinicalConfirmed!==true))throw new Problem(400,'Konfirmasi dokumentasi klinis wajib; data UAT dilarang.');
 if(!['M','F'].includes(input.sex)||typeof input.kg!=='number'||typeof input.cm!=='number'||!Number.isFinite(input.kg)||!Number.isFinite(input.cm)||input.kg<=0||input.cm<=0||input.kg>1000||input.cm>500)throw new Problem(400,'Lengkapi jenis kelamin, BB kg dan TB cm yang valid.');
 // Reuse the unchanged ADIME anthropometry engine, including its existing month-60 reference behavior.
 const a=childAnthro({age,sex:input.sex,kg:input.kg,cm:input.cm,measure:'TB',eligible:input.eligible===true,workflowMode:mode});
 const bmi=a.indices.find(x=>x.index==='IMT/U'),height=a.indices.find(x=>x.index==='TB/U');
 return {code:input.code,room:input.room,birth:input.birth,sex:input.sex,exam:input.exam,kg:input.kg,cm:input.cm,eligible:input.eligible===true,months:age.months,bmiZ:bmi?.z??null,bmiCategory:bmi?.category||'',heightZ:height?.z??null,heightCategory:height?.category||'',reference:a.reference,note:a.note};
}
const maxRows=2500;
const range=encodeURIComponent("'"+ANAK_SHEET+"'!A1:R"+(maxRows+2));

function rowFrom(p,uuid,staff,now){return [uuid,p.code,p.birth,p.sex,p.exam,p.room,p.kg,p.cm,p.eligible?'YA':'TIDAK',p.months,p.bmiZ??'',p.bmiCategory,p.heightZ??'',p.heightCategory,p.reference,p.note,staff,now];}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const numOrNull=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
function publicRecord(row){
 const [uuid,code,birth,sex,exam,room,kg,cm,eligible,months,bmiZ,bmiCategory,heightZ,heightCategory,reference,note,staff,at]=row;
 return {uuid,code,birth,sex,exam,room,kg: numOrNull(kg),cm:numOrNull(cm),eligible:eligible==='YA',months:numOrNull(months),bmiZ:numOrNull(bmiZ),bmiCategory:String(bmiCategory||''),heightZ:numOrNull(heightZ),heightCategory:String(heightCategory||''),reference:String(reference||''),note:String(note||''),staff:String(staff||''),at:String(at||'')};
}
// Both create and append are batchUpdate requests with literal typed values, never formulas.
// The existing DO write lock serializes all application writes to the same staging spreadsheet.
const cells=values=>({values:values.map(v=>v===''?{userEnteredValue:{stringValue:''}}:{userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}})});
const sameHeader=(values,want)=>Array.isArray(values)&&want.every((h,i)=>String(values[i]??'').trim()===h);
const nextId=occupied=>{let id=1;while(occupied.has(id))id++;return id;};
export class AnakStore {
 constructor(env,transport){const cfg=anakConfig(env);this.id=cfg.id;this.mode=cfg.mode;this.headers=this.mode==='clinical'?ANAK_CLINICAL_HEADERS:ANAK_HEADERS;this.request=transport||sheetsTransport(env);}
 async inspect(){
  const meta=await this.request('?fields=spreadsheetId,sheets(properties(sheetId,title,sheetType,gridProperties(rowCount,columnCount)))');
  const tabs=meta?.sheets?.map(s=>s.properties);
  if(meta?.spreadsheetId!==this.id||!Array.isArray(tabs)||tabs.some(t=>!Number.isInteger(t?.sheetId)||t.sheetId<0||typeof t.title!=='string')||new Set(tabs.map(t=>t.sheetId)).size!==tabs.length)throw new Problem(409,'Metadata spreadsheet Status Gizi tidak valid.');
  const get=title=>{const matches=tabs.filter(t=>t.title===title);if(matches.length>1)throw new Problem(409,'Nama tab ganda.');return matches[0];};
  const p=get('Pasien'),m=get('Pengukuran'),target=get(ANAK_SHEET);
  if(p?.sheetType!=='GRID'||m?.sheetType!=='GRID')throw new Problem(409,'Tab Status Gizi Pasien dan Pengukuran tidak sesuai; tidak ada penulisan.');
  // Read only legacy header cells, never old data rows when provisioning this new tab.
  const legacy=await this.request('/values:batchGet?ranges=Pasien!A1:W1&ranges=Pengukuran!A1:R1&valueRenderOption=UNFORMATTED_VALUE');
  if(!sameHeader(legacy?.valueRanges?.[0]?.values?.[0],HDR_PASIEN)||!sameHeader(legacy?.valueRanges?.[1]?.values?.[0],HDR_UKUR))throw new Problem(409,'Header Status Gizi lama tidak sesuai; tidak ada penulisan.');
  if(!target)return {sheetId:null,rows:[],occupied:new Set(tabs.map(t=>t.sheetId))};
  const grid=target.gridProperties;
  if(target.sheetType!=='GRID'||grid?.rowCount!==maxRows+2||grid?.columnCount!==this.headers.length)throw new Problem(409,'Ukuran atau tipe tab AnakRemaja_v1 tidak sesuai; tidak ada perubahan otomatis.');
  const result=await this.request('/values/'+range+'?valueRenderOption=UNFORMATTED_VALUE');
  const values=result?.values;
  if(!Array.isArray(values)||!same(values[0],this.headers))throw new Problem(409,'Header tab AnakRemaja_v1 tidak sesuai; tidak ada penulisan.');
  if(values.length>maxRows+1)throw new Problem(413,'Batas baris tercapai; hubungi administrator.');
  const rows=values.slice(1),seen=new Set();
  for(const row of rows){
   if(!Array.isArray(row)||row.length!==this.headers.length||!UUID.test(row[0])||seen.has(row[0])||!validIdentity(row[1],row[5],this.mode))throw new Problem(409,'Isi tab bukan skema lingkungan yang valid. Berhenti tanpa penulisan.');
   seen.add(row[0]);
  }
  return {sheetId:target.sheetId,rows};
 }
 async list(){const state=await this.inspect();return {initialized:state.sheetId!==null,records:state.rows.map(publicRecord)};}
 async append(input,staff,{today,now=new Date().toISOString(),beforeWrite=()=>{}}={}){
  if(!UUID.test(input?.uuid||'')||!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(staff||''))throw new Problem(400,'ID operasi atau petugas tidak valid.');
  const p=anakPreview(input,{...(today?{today}:{}),mode:this.mode}),row=rowFrom(p,input.uuid,staff,now),state=await this.inspect(),rows=state.rows;
  const existing=rows.find(r=>r[0]===input.uuid);
  if(existing){if(!same(existing.slice(0,17),row.slice(0,17)))throw new Problem(409,'ID operasi sudah digunakan untuk data berbeda.');return {record:publicRecord(existing),duplicate:true,created:false};}
  if(rows.some(r=>r[1]===p.code&&(r[2]!==p.birth||r[3]!==p.sex)))throw new Problem(409,'Identitas telah digunakan dengan tanggal lahir atau JK berbeda.');
  if(rows.some(r=>r[1]===p.code&&r[4]===p.exam))throw new Problem(409,'Pengukuran kode dan tanggal ini sudah tercatat. Periksa riwayat.');
  if(rows.length>=maxRows)throw new Problem(413,'Batas baris tercapai.');
  const created=state.sheetId===null,id=created?nextId(state.occupied):state.sheetId;
  // First valid save creates the new tab, header and first record atomically.
  // For an existing tab append cells, never update or delete historic cells.
  const requests=created?[
   {addSheet:{properties:{sheetId:id,title:ANAK_SHEET,sheetType:'GRID',gridProperties:{rowCount:maxRows+2,columnCount:this.headers.length,frozenRowCount:1}}}},
   {updateCells:{range:{sheetId:id,startRowIndex:0,endRowIndex:2,startColumnIndex:0,endColumnIndex:this.headers.length},rows:[cells(this.headers),cells(row)],fields:'userEnteredValue'}}
  ]:[{appendCells:{sheetId:id,rows:[cells(row)],fields:'userEnteredValue'}}];
  beforeWrite();
  const result=await this.request(':batchUpdate',{requests,includeSpreadsheetInResponse:false});
  if(!Array.isArray(result?.replies)||result.replies.length!==requests.length||created&&(result.replies[0]?.addSheet?.properties?.sheetId!==id||result.replies[0]?.addSheet?.properties?.title!==ANAK_SHEET))throw new Problem(502,'Penyimpanan belum terkonfirmasi; periksa riwayat. Kunci tetap dipertahankan.');
  const fresh=await this.inspect(),match=fresh.rows.filter(r=>r[0]===input.uuid);
  if(fresh.sheetId!==id||match.length!==1||!same(match[0],row))throw new Problem(502,'Hasil penyimpanan belum terverifikasi. Hubungi administrator; kunci penyimpanan dipertahankan.');
  return {record:publicRecord(match[0]),duplicate:false,created};
 }
}
// Invoked through the existing Status Gizi Durable Object, with server-verified principal propagated.
export async function anakInternal(req,env,lock,{storeFactory=e=>new AnakStore(e)}={}){
 try{
  if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
  const {action,input,actor}=await req.json();
  if(!actor||typeof actor.uid!=='string'||!actor.uid||actor.uid.length>128)throw new Problem(403,'Aktor tidak valid.');
  requireAnak(env,actor.p,action==='append');
  if(!['list','append'].includes(action))throw new Problem(400,'Operasi tidak dikenal.');
  const store=storeFactory(env);
  if(action==='list')return json(await store.list());
  const token=await lock.acquire();
  let safeToRelease=true;
  try{const result=await store.append(input,actor.username,{beforeWrite:()=>{safeToRelease=false;}});safeToRelease=true;return json(result);}
  finally{if(safeToRelease)await lock.release(token);}
 }catch(e){return errorResponse(e);}
}
