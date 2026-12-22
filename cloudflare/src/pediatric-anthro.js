import {growthLms,growthZ,growthClass,growthWeightLengthLms,WHO_MAX_DAY,WHO_HEIGHT_DAY} from './monitoring-growth.js';
import {WHO2007} from './pediatric-who2007.js';
// Independently staged pediatric assessment. Existing growth and adult engines are not modified.
export const PED_ANTHRO_VERSION='WHO-2006-2007-PMK2-2020-v1';
export function childAnthro({age,sex,kg,cm,measure,eligible,workflowMode='uat'}){
 // The workflow only selects documentation wording. All inputs, LMS/indices and categories are unchanged.
 // Unknown or omitted modes retain the UAT label; the server supplies its verified environment mode.
 const label=workflowMode==='clinical'?'Dokumentasi mode klinis. ':'Data fiktif staging. ';
 const inputs={months:age?.months??null,days:age?.days??null,sex,kg,cm,measure,eligible:eligible===true};
 const result={version:1,reference:PED_ANTHRO_VERSION,inputs,indices:[],note:''};
 const no=note=>({...result,note:label+note});
 if(!eligible)return no('Kondisi acuan belum dikonfirmasi; hasil otomatis tidak tersedia.');
 if(!age||!Number.isInteger(age.months)||!Number.isInteger(age.days)||age.months<0||age.months>=216||age.days<0||!['M','F'].includes(sex)||!Number.isFinite(kg)||kg<=0||!Number.isFinite(cm)||cm<=0)return no('Usia, jenis kelamin atau ukuran belum sesuai.');
 const young=age.months<=60,expected=young&&age.days<WHO_HEIGHT_DAY?'PB':'TB';
 if(measure!==expected)return no('Posisi pengukuran harus '+expected+' sesuai usia acuan. Tidak dikonversi otomatis.');
 const bmi=kg/(cm/100)**2;
 const add=(index,lms,value,k,category)=>{const o=growthZ(lms,value,k);result.indices.push({index,z:o&&!o.flag?(o.z===0?0:o.z):null,category:o&&!o.flag?category(o):'',flag:o?.flag===true,value,unit:index==='BB/U'?'kg':index==='IMT/U'?'kg/m²':index==='TB/U'||index==='PB/U'?'cm':'kg'});};
 if(young){
  if(age.days>WHO_MAX_DAY)return no('Usia di luar domain harian WHO 2006.');
  add('BB/U',growthLms('BBU'+sex,age.days),kg,'w',o=>growthClass('w',o));
  add(measure+'/U',growthLms('TBU'+sex,age.days),cm,'l',o=>growthClass('l',o));
  add('BB/'+measure,growthWeightLengthLms(sex,cm,measure==='TB'),kg,'wl',o=>growthClass('wl',o));
  add('IMT/U',growthLms('IMTU'+sex,age.days),bmi,'bm',o=>growthClass('bm',o));
 }else{
  const lms=k=>{const a=WHO2007[k+sex]?.[age.months-61];return a?{L:a[0],M:a[1],S:a[2]}:null;};
  add('IMT/U',lms('BMI'),bmi,'bm',({z})=>z< -3?'Gizi buruk':z< -2?'Gizi kurang':z<=1?'Gizi baik':z<=2?'Gizi lebih':'Obesitas');
  add('TB/U',lms('HFA'),cm,'l',()=> ''); // WHO 2007 information only; no Indonesian adolescent height category asserted.
 }
 result.note=label+(young?'WHO 2006 (usia hari), Permenkes 2/2020.':'WHO 2007 (bulan lengkap), IMT/U Permenkes 2/2020; TB/U informatif.')+' Nilai di luar domain atau flag ekstrem tidak ditafsirkan. Bukan diagnosis.';
 return result;
}
export function childAnthroText(a){
 if(!a)return '';
 return (a.indices||[]).map(i=>i.index+': '+(i.z==null?'Tidak tersedia':i.z.toFixed(2)+' SD'+(i.category?' — '+i.category:''))+(i.flag?' (ekstrem)':'')).join(' | ');
}
