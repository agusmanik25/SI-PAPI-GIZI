import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {renderPage} from '../src/instalasi/ui.js';
import {adultNutrition,BMI_KEMENKES} from '../src/instalasi/nutrition.js';
import {createEstimate} from '../src/instalasi/macronutrients.js';
const src=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const code=src.slice(src.indexOf('  function renderAdultAdime('),src.indexOf('  const E=id=>document.getElementById(id)'));
function harness(){
 const fields={};
 function create(){return {textContent:'',hidden:false,style:{},children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},querySelectorAll(){return []}};}
 const document={getElementById:id=>fields[id]||=(create()),createElement:create};
 document.getElementById('resultDewasa').style.display='none';
 const ctx=vm.createContext({document,adultSaved:null,estimateFields:e=>e?[['Usia',e.usia],['Faktor stres',e.faktorStres],['Catatan',e.notes],['Selisih',0],['Kosong',null]]:[['Estimasi energi/makro/cairan','Belum tersedia pada rekam ini']]});
 vm.runInContext(code,ctx);
 return {ctx,fields,document};
}
const config={bb:60,tb:165,usia:36,jk:'Laki - Laki',metodeBMR:'mifflin',aktivitas:1.375,faktorStres:1};
const n=adultNutrition(config),estimasi=createEstimate(n,config);
const plan={dietDewasa:'Diet contoh | pasien tidak memiliki catatan tambahan',pagtGoals:'Tujuan fiktif',pagtRoute:'Bentuk: Makanan Biasa, Rute: Oral',pagtEducation:'Edukasi contoh',pagtMonitoring:'Antropometri – Parameter: BB, Target: sesuai asesmen',pagtFollow:'Catatan lanjutan fiktif'};
const diagnoses=['PES pertama | frasa literal', 'PES kedua'];
const dietSummary=[plan.dietDewasa,...[['Tujuan dan target intervensi','pagtGoals'],['Bentuk, rute, jadwal dan frekuensi pemberian diet','pagtRoute'],['Edukasi / konseling dan koordinasi pelayanan','pagtEducation'],['Indikator, target, jadwal monitoring dan evaluasi','pagtMonitoring'],['Evaluasi asuhan sebelumnya / tindak lanjut','pagtFollow']].map(([l,k])=>l+': '+plan[k])].join(' | ');
const saved={noRM:'UJI-0001',nama:'<img src=x onerror=alert(1)>',ruangan:'Fiktif',jenisKelamin:config.jk,tglLahir:'1990-01-01',usia:config.usia,tglMasukRS:'2026-12-18',tglAssesment:'2026-12-19',bb:config.bb,tb:config.tb,imt:n.imt.toFixed(2),bbi:n.bbi.toFixed(1),statusGizi:n.statusGizi,standarIMT:BMI_KEMENKES,nutrisionis:'Akun uji',biokimia:'Hb: nilai uji | Catatan <script>contoh</script>',fisikKlinis:'Gejala tercatat: mual | Riwayat asupan dan pola makan: uji',diagnosisGizi:diagnoses.join(' | '),diet:dietSummary,catatanPerhitungan:n.notes.join(' '),bmr:Math.round(n.bmr),tdee:Math.round(n.tdee),protein:estimasi.macro.protein.gram.toFixed(1),lemak:estimasi.macro.fat.gram.toFixed(1),karbo:estimasi.macro.carb.gram.toFixed(1),estimasi};

test('ADIME view presents authoritative saved demographics, anthropometry, clinical notes and PES without interpreting literal separators',()=>{
 const {ctx,fields}=harness();ctx.renderAdultAdime(saved,{plan,dietSummary,diagnoses});
 assert.equal(fields.resDewasaNama.textContent,saved.nama);
 assert.equal(fields.resDewasaNoRM.textContent,saved.noRM);
 assert.equal(fields.resDewasaUsia.textContent,'36');
 assert.equal(fields.dewasaIMT.textContent,saved.imt);
 assert.equal(fields.dewasaKatIMT.textContent,saved.statusGizi);
 assert.equal(fields.resDewasaBiokimia.textContent,saved.biokimia);
 assert.equal(fields.resDewasaFisik.textContent,saved.fisikKlinis);
 assert.deepEqual(fields.resDewasaDiagnosis.children.map(x=>x.textContent),diagnoses);
 assert.equal(fields.resDewasaDiet.textContent,plan.dietDewasa);
 assert.equal(fields.resDewasaGoals.textContent,plan.pagtGoals);
 assert.equal(fields.resDewasaMonitoring.textContent,plan.pagtMonitoring);
 assert.equal(fields.resDewasaFollow.textContent,plan.pagtFollow);
 assert.equal(fields.resDewasaNutrisionis.textContent,saved.nutrisionis);
 assert.equal(fields.adultAdimeDietRaw.hidden,true);
 assert.equal(fields.dewasaProteinDetail.textContent,'300.4 kkal · 15.0%');
 assert.equal(fields.dewasaMacroDetail.children.at(-1).children[1].textContent,'0');
 assert.equal(fields.resultDewasa.style.display,'block');
 assert.equal(fields.placeholderDewasa.style.display,'none');
 assert.doesNotMatch(code,/innerHTML|outerHTML|insertAdjacentHTML/);
});

test('ADIME uses intact server narrative if the submitted draft differs and labels missing clinical values accurately',()=>{
 const {ctx,fields}=harness();
 const confirmed={...saved,diet:'Raw saved record | text with arbitrary separators',diagnosisGizi:'Server PES',biokimia:'-',fisikKlinis:'',estimasi:null};
 ctx.renderAdultAdime(confirmed,{plan,dietSummary,diagnoses});
 assert.equal(fields.adultAdimeDietStructured.hidden,true);
 assert.equal(fields.adultAdimeMonitoringStructured.hidden,true);
 assert.equal(fields.adultAdimeDietRaw.hidden,false);
 assert.equal(fields.adultAdimeMonitoringRaw.hidden,false);
 assert.equal(fields.resDewasaDietRaw.textContent,confirmed.diet);
 assert.equal(fields.resDewasaGoals.textContent,'Belum diisi');
 assert.equal(fields.resDewasaBiokimia.textContent,'Belum diisi');
 assert.equal(fields.resDewasaFisik.textContent,'Belum diisi');
 assert.deepEqual(fields.resDewasaDiagnosis.children.map(x=>x.textContent),['Server PES']);
 assert.equal(fields.dewasaTarget.textContent,'—');
 assert.equal(fields.dewasaProteinDetail.textContent,'—');
});

test('ADIME invalidation prevents printing or retaining the previous saved record after form changes',()=>{
 const {ctx,fields}=harness();
 ctx.renderAdultAdime(saved,{plan,dietSummary,diagnoses});
 ctx.adultSaved=saved;
 fields.resultDewasa.querySelectorAll=()=>[fields.resDewasaNama,fields.resDewasaFisik,fields.resDewasaDiet,fields.resDewasaNutrisionis];
 ctx.invalidateAdultResult();
 assert.equal(ctx.adultSaved,null);assert.equal(fields.printAdult.disabled,true);
 assert.equal(fields.resultDewasa.style.display,'none');assert.equal(fields.placeholderDewasa.style.display,'block');
 assert.equal(fields.resDewasaNama.textContent,'—');
 assert.equal(fields.resDewasaDiagnosis.children.length,0);
 assert.equal(fields.dewasaMacroDetail.children.length,0);
});

test('ADIME result layout uses responsive sections and explicit preview without write, then confirmed save; print/export remain on saved record',()=>{
 const html=renderPage('asuhan',{asuhan:true,uid:'u',name:'U'},'nonce-test');
 for(const label of ['A — Asesmen gizi','D — Diagnosis gizi (PES)','I — Intervensi gizi','M-E — Monitoring &amp; evaluasi','Rincian dasar perhitungan'])assert.ok(html.includes(label),label);
 const ids=['resDewasaNoRM','resDewasaNama','resDewasaDiagnosis','resDewasaBiokimia','resDewasaFisik','resDewasaGoals','resDewasaMonitoring','resDewasaFollow','printAdult','adultPrint','dewasaIMT','dewasaKatIMT','dewasaMacroDetail'];
 for(const id of ids)assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/\.previewGiziDewasa\(formData\)/);
 assert.match(html,/adultPendingPreview=snapshot;renderAdultAdime\(res.data,snapshot.submitted\)/);
 assert.match(html,/adultSaved=res.data;[^\n]*renderAdultAdime\(res.data,snapshot.submitted\)[^\n]*disabled=false/);
 assert.match(html,/\.hitungGiziDewasa\(snapshot.formData\)/);
 assert.match(html,/formDewasa'\)\.addEventListener\('input',invalidateAdultResult\)/);
 assert.match(html,/formDewasa'\)\.addEventListener\('change',invalidateAdultResult\)/);
 assert.match(html,/if\(adultSaved\)adultReport\(adultSaved,adultSavedPlan\)/);
 assert.match(html,/\['Diet \/ intervensi \/ monitoring \(catatan tersimpan\)',r.diet\]/);
 assert.match(html,/\.adime-grid\{display:grid/);
 assert.match(html,/html\[data-sipapi-theme="dark"\] \.adime-section h3\{background:#29474b;color:#a1eadc/);
});
