// Staging-only arithmetic preview. No patient identifier, storage, prescription or adult validation changes.
// Reference sources and scope: docs/COMPACT-UAT-REVISIONS.md.
export const PEDIATRIC_METHODS=Object.freeze([
 ['espghan','ESPGHAN 2022 · enteral prematur'],['nice','NICE NG154 · PN neonatal'],
 ['fao','FAO/WHO/UNU 2004 · energi populasi'],['dri','DRI 2023 · EER anak sehat'],
 ['schofield-w','Schofield · BB (BMR)'],['schofield-wh','Schofield · BB + TB (BMR)'],
 ['akg','AKG Indonesia 2019 · acuan populasi'],['manual','Manual · per kg']
]);
function need(ok,msg){if(!ok)throw Error(msg);}
function positive(x){return typeof x==='number'&&Number.isFinite(x)&&x>0;}
export function pediatricAge(birth,exam){
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(!date(birth)||!date(exam)||birth>exam)return null;
 const b=birth.split('-').map(Number),e=exam.split('-').map(Number);
 const months=(e[0]-b[0])*12+e[1]-b[1]-(e[2]<b[2]?1:0);
 const days=(Date.parse(exam)-Date.parse(birth))/86400000;
 return {months,days,years:days/365.2425};
}
// W coefficients: Malaysian MOH RNI 2017 Appendix 1.1 (Schofield 1985);
// WH: NASPGHAN Nutrition Table 2, H in cm; not the typo-bearing secondary 2022 table.
const SCH={
 M:[[59.512,-30.4,.167,15.174,-617.6],[22.706,504.3,19.59,1.303,414.9],[17.686,658.2,16.25,1.372,515.5]],
 F:[[58.317,-31.1,16.252,10.232,-413.5],[20.315,485.9,16.969,1.618,371.2],[13.384,692.6,8.365,4.65,200]]
};
export function schofield({months,days,sex,kg,cm},method){
 need(Number.isInteger(months)&&months>=0&&months<216&&Number.isFinite(days)&&days>=28,'Usia di luar cakupan kalkulator anak (28 hari sampai kurang dari 18 tahun).');
 need(Object.hasOwn(SCH,sex)&&positive(kg),'Lengkapi jenis kelamin dan BB aktual (kg).');
 need(['schofield-w','schofield-wh'].includes(method),'Metode tidak tersedia.');
 const [a,b,c,d,e]=SCH[sex][months<36?0:months<120?1:2];
 if(method==='schofield-wh')need(positive(cm),'Lengkapi PB/TB (cm).');
 const v=method==='schofield-w'?a*kg+b:c*kg+d*cm+e;
 need(positive(v),'Hasil BMR tidak positif; periksa ukuran.');
 return v;
}
const FAO={M:[113,104,95,82,81,81,79,79,79,80,80,81],F:[107,101,94,84,82,81,78,78,78,79,79,79]};
const FAO_CHILD={M:[82.4,83.6,79.7,76.8,74.5],F:[80.1,80.6,76.5,73.9,71.5]};
const AKG=[[550,9,31,59,700],[800,15,35,105,900],[1350,20,45,215,1150],[1400,25,50,220,1450]];
const DRI={
 M:[[-447.51,3.68,13.01,13.15],[19.12,3.68,8.62,20.28],[-388.19,3.68,12.66,20.46],[-671.75,3.68,15.38,23.25]],
 F:[[55.59,-22.25,8.43,17.07],[-297.54,-22.25,12.77,14.73],[-189.55,-22.25,11.74,18.34],[-709.59,-22.25,18.22,14.25]]
};
export function pediatricMethods(c){
 if(!c||!positive(c.kg)||!Number.isInteger(c.days)||c.days<0||!Number.isInteger(c.months)||c.months<0||c.months>=60||!['M','F'].includes(c.sex))return [];
 const ids=['manual'];
 if(c.route==='PN'&&c.days<28&&Number.isFinite(c.ga)&&c.ga>=154)ids.push('nice');
 if(c.route==='EN'&&c.ga>=154&&c.ga<259&&c.pma<280&&positive(c.birthGrams)&&c.birthGrams<1800)ids.push('espghan');
 if(c.route==='EN'&&c.ga>=259&&c.days>=28&&c.healthy===true){ids.push('fao','dri','schofield-w','schofield-wh','akg');}
 return PEDIATRIC_METHODS.filter(([id])=>ids.includes(id));
}
const units=['kkal/hari','g/hari','g/hari','g/hari','mL/hari'];
function rows(values,labels=['Energi','Protein','Lemak','Karbohidrat','Cairan']){
 return labels.map((label,i)=>({label,unit:units[i],value:values[i]??null}));
}
function ranges(kg,values){return values.map(r=>r?r.map(n=>n*kg):null);}
export function pediatricNutrition(c,method,o={}){
 need(pediatricMethods(c).some(([id])=>id===method),'Metode tidak sesuai usia, gestasi, rute atau kondisi yang dipilih.');
 const {kg,months,days,sex,cm}=c;
 let result, note;
 if(method==='manual'){
  const values=Array.from({length:5},(_,i)=>o.manual?.[i]??null);
  need(values.some(positive)&&values.every(v=>v===null||positive(v)),'Isi nilai target per kg yang ditetapkan petugas; kosong tetap tidak tersedia.');
  result=rows(values.map(v=>v===null?null:v*kg));note='Aritmetika target dari petugas; bukan rekomendasi atau preskripsi.';
 }else if(method==='espghan'){
  need(o.confirm===true,'Konfirmasi skenario fiktif prematur stabil dengan enteral penuh.');
  result=rows(ranges(kg,[[115,140],[3.5,4],[4.8,8.1],[11,15],[150,180]]));note='Rentang standar referensi enteral prematur (BB lahir <1800 g); bukan target individual.';
 }else if(method==='nice'){
  need(o.confirm===true,'Konfirmasi skenario fiktif PN total, bukan kombinasi EN/PN dan bukan pasien kritis.');
  need(['start','maintenance'].includes(o.phase),'Pilih fase PN secara eksplisit.');
  need(o.phase!=='start'||days<4,'Fase awal hanya untuk awal PN pada 4 hari pertama.');
  const pre=c.ga<259,start=o.phase==='start';
  result=rows(ranges(kg,[start?[40,60]:[75,120],pre?(start?[1.5,2]:[3,4]):(start?[1,2]:[2.5,3]),start?[1,2]:[3,4],start?[6,9]:[9,16],null]),['Energi PN','Asam amino','Lipid','Glukosa','Cairan total']);
  note='Rentang komponen PN independen; bukan resep campuran atau laju infus. Cairan tidak ditentukan oleh metode ini.';
 }else if(method==='akg'){
  result=rows(AKG[months<6?0:months<12?1:months<48?2:3]);note='Angka populasi per hari (tidak dikalikan BB); bukan kebutuhan individual.';
 }else if(method==='fao'){
  const rate=months<12?FAO[sex][months]:FAO_CHILD[sex][Math.floor(months/12)-1];
  result=rows([kg*rate]);note='Acuan energi populasi sehat usia sesuai tabel; estimasi per kg berdasarkan BB aktual.';
 }else if(method==='dri'){
  need(positive(cm)&&Number.isFinite(c.years)&&c.years>=0,'Lengkapi panjang/tinggi badan dan usia.');
  let v;
  if(months<36){v=sex==='M'?-716.45-c.years+17.82*cm+15.06*kg+(months<3?200:months<6?50:20):-69.15+80*c.years+2.65*cm+54.15*kg+(months<3?180:months<6?60:months<12?20:15);}
  else {need(Number.isInteger(o.pal)&&o.pal>=0&&o.pal<=3,'Pilih kategori aktivitas PAL sesuai acuan DRI.');const [a,b,d,e]=DRI[sex][o.pal];v=a+b*c.years+d*cm+e*kg+(sex==='M'&&months<48?20:15);}
  result=rows([v]);note='EER populasi sehat, sudah termasuk energi pertumbuhan. Tidak dikalikan faktor dewasa.';
 }else{
  result=rows([schofield(c,method)],['BMR','Protein','Lemak','Karbohidrat','Cairan']);note='BMR saja, bukan total kebutuhan energi.';
 }
 need(result.every(r=>r.value===null||(Array.isArray(r.value)?r.value.every(positive):positive(r.value))),'Hasil tidak valid; periksa data dan satuan.');
 return {rows:result,note};
}
