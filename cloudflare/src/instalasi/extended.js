import {normalizeLabDraft} from './lab-catalog.js';
import {Problem,json,errorResponse} from '../errors.js';
const DAYS=86400000;
const fields=['ruanganDewasa','noRMDewasa','namaDewasa','tglLahirDewasa','jkDewasa','tglMasukRS','tglAssesment','bbDewasa','tbDewasa','metodeBMR','aktivitasDewasa','faktorStres','biokimiaDewasa','fisikKlinisDewasa','dietDewasa','nutrisionisDewasa'];
const clinicalNumericFields=['labHbValue','labHbMin','labHbMax','labAlbuminValue','labAlbuminMin','labAlbuminMax','labGdsValue','labGdsMin','labGdsMax','labKolesterolValue','labKolesterolMin','labKolesterolMax','labUreumValue','labUreumMin','labUreumMax','labKreatininValue','labKreatininMin','labKreatininMax','vitalNadi','vitalSuhu','vitalRespirasi'];
const clinicalSymptomFields=['symMual','symMuntah','symDiare','symKonstipasi','symMenelan','symMengunyah','symEdema','symAsites'];
const clinicalFields=[...clinicalNumericFields,...clinicalSymptomFields,'vitalTekanan','labRefRevision','labApplyRef'];
const macroModes={macroEnergyMode:['estimate','manual'],macroBalance:['carb','manual'],macroProteinMode:['gram','kkal','persen','gkg_bb','gkg_bbi'],macroFatMode:['gram','kkal','persen'],macroCarbMode:['gram','kkal','persen']};
const macroNumbers=['macroEnergy','macroProteinValue','macroFatValue','macroCarbValue'];
const macroFields=[...Object.keys(macroModes),...macroNumbers];
const pagtDraftFields=['pagtEpisode','pagtScreening','pagtWeight','pagtIntake','pagtAllergy','pagtGoals','pagtRoute','pagtEducation','pagtMonitoring','pagtFollow'];
const energyDraftLimits={energyBasis:200,energyManualValue:40,energyExpression:200,energyParamA:40,energyParamB:40,energyParamC:40,energyNote:500};
export function normalizeDraft(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!raw.fields||!Array.isArray(raw.diagnoses))throw new Problem(400,'Format draf tidak valid.');
 const value=(v,max)=>{if(typeof v!=='string'||v.length>max)throw new Problem(400,'Data draf tidak valid.');return v;};
 const clean=Object.fromEntries(fields.map(k=>[k,value(raw.fields[k]??'',2000)]));
 if(Object.keys(raw.fields).some(k=>!fields.includes(k)&&!clinicalFields.includes(k)&&!macroFields.includes(k)&&!Object.hasOwn(energyDraftLimits,k)&&!pagtDraftFields.includes(k)&&k!=='customLabDraft'))throw new Problem(400,'Kolom draf tidak dikenali.');
 if(raw.fields.customLabDraft)clean.customLabDraft=normalizeLabDraft(raw.fields.customLabDraft);
 // Missing optional fields represent old drafts or unrecorded data: no inferred results.
 for(const k of clinicalFields){
  const v=value(raw.fields[k]??'',40);
  if((clinicalSymptomFields.includes(k)||k==='labApplyRef')&&v!==''&&v!=='1')throw new Problem(400,'Gejala draf tidak valid.');
  if(clinicalNumericFields.includes(k)&&v!==''&&!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v))throw new Problem(400,'Angka klinis draf tidak valid.');
  if(k==='labRefRevision'&&v!==''&&v!=='builtin'&&!/^[a-f0-9-]{36}$/.test(v))throw new Problem(400,'Versi referensi draf tidak valid.');
  if(v!=='')clean[k]=v;
 }
 for(const k of pagtDraftFields)if(Object.hasOwn(raw.fields,k))clean[k]=value(raw.fields[k],350);
 for(const k of macroFields){
  if(!Object.hasOwn(raw.fields,k))continue;
  const v=value(raw.fields[k],40);
  if(Object.hasOwn(macroModes,k)&&!macroModes[k].includes(v))throw new Problem(400,'Mode simulasi draf tidak valid.');
  if(macroNumbers.includes(k)&&v!==''&&(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)||!Number.isFinite(Number(v))||Number(v)>1000000))throw new Problem(400,'Angka simulasi draf tidak valid.');
  clean[k]=v;
 }
 for(const [k,max] of Object.entries(energyDraftLimits)){
  if(!Object.hasOwn(raw.fields,k))continue;
  const v=value(raw.fields[k],max);
  if(['energyManualValue','energyParamA','energyParamB','energyParamC'].includes(k)&&v!==''&&(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)||!Number.isFinite(Number(v))||Number(v)>1000000))throw new Problem(400,'Angka draf energi tidak valid.');
  clean[k]=v;
 }
 const diagnoses=raw.diagnoses.map(row=>{
  if(!Array.isArray(row)||![5,6].includes(row.length))throw new Problem(400,'Diagnosis draf tidak valid.');
  if(row.length===6&&!['','Diagnosis baru','Belum teratasi','Membaik','Teratasi','Tidak dapat dinilai'].includes(row[5]))throw new Problem(400,'Status evaluasi draf tidak valid.');
  return row.map(v=>value(v,2000));
 });
 if(new TextEncoder().encode(JSON.stringify({fields:clean,diagnoses})).length>100000)throw new Problem(400,'Draf terlalu besar.');
 return {fields:clean,diagnoses};
}
export async function draftRequest(storage,body,now=Date.now()){
 const {action,uid}=body||{};
 if(typeof uid!=='string'||!uid||uid.length>128)throw new Problem(403,'Akses ditolak.');
 const current=await storage.get('adultDraft');
 if(current&&current.uid!==uid)throw new Problem(403,'Akses ditolak.');
 if(action==='delete'){if(current&&current.expires>now&&body.expectedVersion!==current.version)throw new Problem(409,'Draf berubah. Muat ulang sebelum menghapus.');await storage.delete('adultDraft');await storage.deleteAlarm();return {success:true};}
 if(action==='get'){
  if(!current||current.expires<=now){if(current)await storage.delete('adultDraft');return {success:true,draft:null};}
  return {success:true,draft:current.draft,updatedAt:current.updatedAt,expires:current.expires,version:current.version};
 }
 if(action!=='save')throw new Problem(400,'Operasi draf tidak valid.');
 const expect=body.expectedVersion??'';
 if(typeof expect!=='string'||expect!==(current&&current.expires>now?current.version:''))throw new Problem(409,'Draf berubah di tab lain. Muat ulang draf sebelum menyimpan.');
 const draft=normalizeDraft(body.draft),version=crypto.randomUUID(),expires=now+DAYS;
 await storage.put('adultDraft',{uid,draft,version,updatedAt:now,expires});
 await storage.setAlarm(expires);
 return {success:true,version,updatedAt:now,expires};
}
export async function expireDraft(storage,now=Date.now()){
 const d=await storage.get('adultDraft');
 if(!d)return;
 if(d.expires<=now)await storage.delete('adultDraft');else await storage.setAlarm(d.expires);
}
export async function loginAudit(storage,b,now=Date.now()){
 if(b.action==='list')return {success:true,rows:(await storage.get('loginHistory')||[]).filter(x=>x.at>=now-30*DAYS).slice(0,500)};
 if(b.action!=='record'||typeof b.uid!=='string'||!b.uid||b.uid.length>128||typeof b.name!=='string'||b.name.length>150||!Number.isInteger(b.authTime))throw new Problem(400,'Data aktivitas login tidak valid.');
 return storage.transaction(async tx=>{
  let rows=(await tx.get('loginHistory')||[]).filter(x=>x.at>=now-30*DAYS);
  if(!rows.some(x=>x.uid===b.uid&&x.authTime===b.authTime)){
   rows.unshift({uid:b.uid,name:b.name,authTime:b.authTime,at:now,provider:b.provider==='google.com'?'Google':'Username / email',status:'BERHASIL'});
   await tx.put('loginHistory',rows.slice(0,500));
  }
  return {success:true};
 });
}
export async function privateExtended(storage,req,kind){
 try{
  if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
  const b=await req.json();
  return json(kind==='draft'?await draftRequest(storage,b):await loginAudit(storage,b));
 }catch(e){return errorResponse(e);}
}
