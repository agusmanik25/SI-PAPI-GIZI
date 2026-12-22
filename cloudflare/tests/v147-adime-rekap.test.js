import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {childAnthro} from '../src/pediatric-anthro.js';
import {WHO2007} from '../src/pediatric-who2007.js';
import {growthLms,growthWeightLengthLms,growthCentile} from '../src/monitoring-growth.js';
import {rekapSheets,rekapLabs,rekapNum,rekapSerialDate,splitRekapCare} from '../src/instalasi/adime-rekap.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const scenario=(months,days,sex,kg,cm,measure,eligible=true)=>({age:{months,days},sex,kg,cm,measure,eligible});
test('WHO 2006/WHO 2007 exact source domain, median and conditions; not adult formulas',()=>{
 for(const sex of ['M','F']){
  const day=400,cm=growthLms('TBU'+sex,day).M,kg=growthLms('BBU'+sex,day).M;
  const young=childAnthro(scenario(13,day,sex,kg,cm,'PB'));assert.equal(young.indices.length,4);
  assert.equal(young.indices[0].z,0);assert.equal(young.indices[1].z,0);
  for(const month of [61,102,215]){
   const [L,M,S]=WHO2007['BMI'+sex][month-61],h=WHO2007['HFA'+sex][month-61][1];
   for(const [z,cat] of [[-3,'Gizi kurang'],[-2,'Gizi baik'],[0,'Gizi baik'],[1,'Gizi baik'],[2,'Gizi lebih'],[3,'Obesitas']]){
    const bmi=growthCentile({L,M,S},z),r=childAnthro(scenario(month,month*30,sex,bmi*(h/100)**2,h,'TB'));
    assert.equal(r.indices[0].z,z);assert.equal(r.indices[0].category,cat);assert.equal(r.indices[1].z,0);
   }
  }
 }
 assert.equal(childAnthro(scenario(60,1856,'M',18,110,'TB')).indices.length,4);
 assert.equal(childAnthro(scenario(60,1857,'M',18,110,'TB')).indices.length,0);
 for(const c of [scenario(216,6500,'M',50,160,'TB'),scenario(12,365,'M',10,75,'TB'),scenario(102,3100,'M',25,125,'TB',false),scenario(102,3100,'M',0,125,'TB'),scenario(102,3100,'X',25,125,'TB')])assert.equal(childAnthro(c).indices.length,0);
 const outside=childAnthro(scenario(48,1450,'F',15,125,'TB'));assert.equal(outside.indices.find(i=>i.index==='BB/TB').z,null);
 const extreme=childAnthro(scenario(102,3111,'M',120,110,'TB'));assert.equal(extreme.indices[0].z,null);assert.equal(extreme.indices[0].flag,true);
});
test('official WHO2007 table rows complete and provenance hash recorded',()=>{
 const source=JSON.parse(read('docs/WHO2007-SOURCES.json'));assert.equal(Object.keys(source).length,4);
 for(const [k,v] of Object.entries(WHO2007)){assert.equal(v.length,168);assert.ok(v.every(r=>r.length===3&&r[1]>0&&r[2]>0));assert.match(source[k].sha256,/^[a-f0-9]{64}$/);assert.ok(source[k]['max_table_difference_-3_to_3']<.001);}
});
const row={assessmentId:'D-1',noRM:'000123',kelompok:'dewasa',nama:'Fiktif',ruangan:'Ruang Uji',jk:'Laki - Laki',tglLahir:'1996-12-20',tglMasukRS:'2026-12-20',tglAssesment:'2026-12-20',bb:60,tb:160,imt:'23.44',bbi:'54.0',statusGizi:'Normal',biokimia:'Hemoglobin (Hb): 13 g/dL (rujukan belum diisi; Rujukan belum diisi) | Versi referensi: builtin',diet:'Diet uji | Tujuan dan target intervensi: Uji | Evaluasi asuhan sebelumnya / tindak lanjut: Uji evaluasi',diagnosisGizi:'PES uji',nutrisionis:'Uji',estimasi:null};
test('Excel and database projections: one stable assessment per row, leading zero, date and numeric types; preserve text, no guessed values',()=>{
 const child={...row,assessmentId:'A-1',kelompok:'anak',usia:8,usiaBulan:102,usiaHari:3111,imt:null,bbi:null,measure:'TB',pediatricEstimate:{method:'schofield-w',bmr:1071.95,target:null,anthro:childAnthro(scenario(102,3111,'M',25,125,'TB'))},uat:true};
 const sheets=rekapSheets([row,child]),db=rekapSheets([row,child],{database:true});
 for(const s of [...sheets,...db])assert.ok(s.rows.every(r=>r.length===s.rows[0].length),s.name);
 assert.equal(sheets.length,6);assert.equal(db.length,2);
 const [head,one,two]=sheets[0].rows;
 const val=(r,h)=>r[head.indexOf(h)];assert.equal(val(one,'No. RM'),'000123');assert.equal(val(one,'IMT dewasa (kg/m²)'),23.44);assert.equal(val(two,'IMT dewasa (kg/m²)'),null);assert.equal(val(two,'Usia (tahun)'),8);
 assert.equal(val(two,'Estimasi tersimpan'),'Estimasi pediatrik tersedia');
 assert.equal(rekapSerialDate('2026-12-20'),46376);assert.equal(rekapSerialDate('2026-02-30'),null);assert.equal(rekapNum(''),null);assert.equal(rekapNum('0'),0);assert.equal(rekapNum('=1+1'),null);
 assert.equal(splitRekapCare(row.diet).pagtFollow,'Uji evaluasi');
 assert.equal(splitRekapCare('Diet | teks bebas | Tujuan dan target intervensi: a'),null);
 assert.equal(rekapLabs(row.biokimia)[0].value,13);assert.equal(rekapLabs(row.biokimia)[0].min,null);assert.equal(rekapLabs('Teks tanpa struktur')[0].raw,'Teks tanpa struktur');
 const b=rekapSheets([{...row,diet:'=1+1',noRM:'000001'}]);assert.ok(b[3].rows[1].includes('=1+1'));
});
test('click recomputes filter before exporting; no fallback to raw records and cancel stops',()=>{
 const src=read('web/instalasi/IndexAsuhan.html'),start=src.indexOf("  E('adultExcel').addEventListener('click'"),end=src.indexOf('  // Only split',start);
 let click,exported,yes=true,recompute=0;
 const ctx={E:()=>({addEventListener:(_,fn)=>click=fn,value:''}),historyReady:true,historyLoading:false,filteredAdult:[row,{...row,noRM:'excluded'}],rawRiwayatDewasa:[row,{...row,noRM:'excluded'}],renderRiwayatDewasaUI(){recompute++;ctx.filteredAdult=[row];},confirm:()=>yes,window:{SIPAPI_EXPORT_NAME:{period:()=>''},sipapiPediatricEnabled:()=>true,SIPAPI_ADIME_REKAP:{rekapSheets},SIPAPI_ADIME_XLSX:{download:(_n,s)=>exported=s}}};
 runInNewContext(src.slice(start,end),ctx);click();assert.equal(recompute,1);assert.equal(exported[0].rows.length,2);assert.equal(exported[0].rows[1][1],'000123');
 yes=false;exported=null;click();assert.equal(exported,null);
});
test('PDF/ADIME dynamic result title, snapshot and compact print scope',()=>{
 const s=read('web/instalasi/IndexAsuhan.html');
 assert.match(s,/id="adimeResultTitle"/);assert.match(s,/saved\.kelompok==='anak'\?'Anak':'Dewasa'/);assert.match(s,/Antropometri otomatis \(snapshot UAT\)/);
 assert.match(s,/body\.printing #adultPrint\.active \.adime-keep-together\{break-inside:avoid!important}/);
 assert.match(s,/SI-PAPI-ADIME-Dewasa/);assert.match(s,/SI-PAPI-ADIME-Anak-UAT/);
});
test('new pediatric macro projection uses recorded snapshot and leaves legacy columns untouched',()=>{
 const old={...row,assessmentId:'A-old',kelompok:'anak',pediatricEstimate:{method:'manual',target:100,protein:5,fat:2,carb:10,basis:'Fiktif'}};
 const next={...old,assessmentId:'A-new',pediatricEstimate:{...old.pediatricEstimate,targetSource:{mode:'perkg',factor:5,weight:20},macro:{config:{balance:'carb',protein:{value:.25}},protein:{gram:5,kcal:20,percent:20},fat:{gram:2,kcal:18,percent:18},carb:{gram:15.5,kcal:62,percent:62},total:{kcal:100,percent:100},proteinBasis:{mode:'gkg_bb',weight:20,source:'BB aktual (asesmen)'}}}};
 const [h,a,b]=rekapSheets([old,next])[3].rows;
 const v=(r,k)=>r[h.indexOf(k)];
 for(const k of ['Protein (kkal)','Protein (%)','Mode target','Mode karbohidrat','Dasar protein'])assert.equal(v(a,k),null);
 assert.equal(v(b,'Protein (kkal)'),20);assert.equal(v(b,'Protein (%)'),20);assert.equal(v(b,'Mode target'),'perkg');assert.equal(v(b,'Mode karbohidrat'),'carb');assert.equal(v(b,'Dasar protein'),'gkg_bb');
});
