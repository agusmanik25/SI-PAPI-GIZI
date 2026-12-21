import {Problem,json,errorResponse} from '../errors.js';
import {adultAnthropometry,adultEnergyNutrition} from './nutrition.js';
import {calculateEnergySource} from './energy-custom.js';
const fail=m=>{throw new Problem(400,m)};
const txt=(v,n)=>{if(typeof v!=='string'||!v.trim()||v.length>n||/[\x00-\x1f]/.test(v))fail('Nama, cakupan, dan referensi wajib valid.');return v.trim()};
const decimal=(v,lo,hi)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)fail('Nilai uji di luar batas.');return v};
export function registeredEnergy(formula,input){
 const a=adultAnthropometry(input);
 if(formula.weightBasis==='bbi'&&a.bbi===null)throw Error('BBI tidak tersedia.');
 // The existing adult validator is applied to the original measurements.
 return adultEnergyNutrition({...input,metodeBMR:'custom'},{mode:'custom',basis:formula.name,note:formula.reference,confirmed:true,expression:formula.expression,parameters:{}},(c,m,ctx)=>calculateEnergySource(c,m,{...ctx,BB:formula.weightBasis==='bbi'?a.bbi:ctx.BB}));
}
export function normalizeFormula(v){
 if(!v||!['actual','bbi'].includes(v.weightBasis)||!Array.isArray(v.tests)||v.tests.length<2||v.tests.length>10)fail('Pilih dasar BB dan masukkan 2–10 kasus uji independen.');
 const f={name:txt(v.name,120),scope:txt(v.scope,300),reference:txt(v.reference,400),unit:'kkal/hari',weightBasis:v.weightBasis,expression:txt(v.expression,200)};
 f.tests=v.tests.map(t=>{const input={bb:decimal(t.bb,.1,1000),tb:decimal(t.tb,.5,300),usia:decimal(t.usia,18,130),jk:t.jk},expected=decimal(t.expected,.01,1000000);let r;
 try{r=registeredEnergy(f,input).tdee;}catch(e){fail(e.message);}
 if(Math.abs(r-expected)>.05)fail('Kasus uji tidak cocok dengan hasil rujukan (toleransi 0,05 kkal).');
 return {...input,expected};});
 if(new Set(f.tests.map(({expected,...t})=>JSON.stringify(t))).size!==f.tests.length)fail('Kasus uji harus berbeda.');
 return f;
}
export async function privateNutritionFormulas(storage,req){
 try{
 const b=await req.json(),a=b.actor;
 if(req.method!=='POST'||a?.asuhan!==true)throw new Problem(403,'Akses tidak diberikan.');
 const key='nutrition-formulas-v147',state=await storage.get(key)||{revision:'',records:[]};
 if(b.action==='read')return json({revision:state.revision,records:a.admin&&!a.readOnly?state.records:state.records.filter(x=>x.status==='active').map(({tests,createdBy,...x})=>x)});
 if(a.admin!==true||a.readOnly===true)throw new Problem(403,'Izin administrator tulis diperlukan.');
 if(b.revision!==state.revision)throw new Problem(409,'Daftar berubah. Muat ulang.');
 if(b.action==='create'){
 if(state.records.length>=100)fail('Batas katalog 100 versi tercapai.');
 const f=normalizeFormula(b.formula);
 let prior=null;if(b.previousId){prior=state.records.find(x=>x.id===b.previousId);if(!prior)fail('Versi asal tidak ditemukan.');}
 const id=crypto.randomUUID(),family=prior?.family||id,version=1+Math.max(0,...state.records.filter(x=>x.family===family).map(x=>x.version));
 state.records.push({...f,id,family,version,status:'draft',createdBy:a.uid,createdAt:new Date().toISOString()});
 }else if(['activate','retire'].includes(b.action)){
 const f=state.records.find(x=>x.id===b.id);if(!f)fail('Rumus tidak ditemukan.');
 if(b.action==='activate'){
 if(b.confirmed!==true||f.status!=='draft')fail('Konfirmasi verifikasi sumber dan cakupan diperlukan.');
 normalizeFormula(f);if(state.records.some(x=>x.family===f.family&&x.status==='active'))fail('Nonaktifkan versi lama secara eksplisit dahulu.');
 f.status='active';f.verifiedAt=new Date().toISOString();
 }else{if(f.status!=='active')fail('Hanya versi aktif yang dapat dinonaktifkan.');f.status='retired';}
 }else fail('Aksi tidak dikenal.');
 state.revision=crypto.randomUUID();await storage.put(key,state);return json({revision:state.revision,records:state.records});
 }catch(e){return errorResponse(e);}
}
