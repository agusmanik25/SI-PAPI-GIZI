import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {adultNutrition,bmiIndonesia,BMI_KEMENKES} from '../src/instalasi/nutrition.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ncp=read('assets/private/ncp.html'),adult=read('web/instalasi/IndexAsuhan.html');
const part=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)+start.length));
const calculation=part(ncp,'    /* AUDIT 3: adult estimates','    /* DIAGNOSIS & PES GENERATION LOGIC */');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
function harness(initial={},withReports=false){
 const fields=new Map();let copied='';
 function node(id=''){
  const obj={id,value:'',textContent:'',dataset:{},style:{},validity:{badInput:false},checked:false,className:'',children:[],
   append(...v){this.children.push(...v);},appendChild(v){this.children.push(v);return v;},insertCell(){return this.appendChild(node());}};
  Object.defineProperty(obj,'innerHTML',{get(){return this._html;},set(v){this._html=v;this.children=[];}});
  return obj;
 }
 const $=id=>{if(!fields.has(id))fields.set(id,node(id));return fields.get(id)};
 for(const [k,v] of Object.entries(initial))$(k).value=String(v);
 const lab=part(ncp,'    const LAB_REFS = {','    /* STATE OF ACTIVE DIAGNOSES */');
 const reset=part(ncp,'    function resetForm() {','    /* COPY REPORT TEXT');
 const context=vm.createContext({window:{},document:{getElementById:$,createElement:()=>node(),querySelectorAll:()=>[]},navigator:{clipboard:{writeText(v){copied=v;return Promise.resolve();}}},alert(){},confirm:()=>true,populateDiagCodes(){},updatePesLivePreview(){},toggleCheckboxClass(){},renderDiagnosisList(){},updateReport(){},switchTab(){}});
 const report=withReports?part(ncp,'    function updateReport() {','    /* RESET FORM LOGIC */')+part(ncp,'    function copyReportText() {','  </script>'):'';
 const energyEngine=ncp.match(/<!-- BEGIN CUSTOM ENERGY ENGINE -->[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];vm.runInContext(energyEngine,context);
 vm.runInContext(lab+calculation+'\nlet savedDiagnoses=[];\n'+reset+'\n'+report+'\nglobalThis.api={numeric,bmiAsia,ncpNutritionValues,ncpMacros,compareLab,adequacyRatio,ncpEnergyChanged,calculateNutrition,calculateMacros,ncpChangeMacroMode,ncpToggleCarb,macroValues,calculateAdequacy,checkLabLimits,markNcpTarget,useNcpEstimate,targetBasis,resetForm,reportedNumber,ncpLabReference,updateReport,copyReportText:typeof copyReportText==="function"?copyReportText:null};',context);
 return {...context.api,$,copied:()=>copied};
}
const plain=v=>JSON.parse(JSON.stringify(v));
const base={bb:64.7,tb:167.5,usia:37,jk:'Laki - Laki',metodeBMR:'mifflin',aktivitas:1.375,faktorStres:1.3};
test('Audit 3: BMI standards retain different explicit categories and use unrounded boundary values',()=>{
 const {bmiAsia}=harness();
 // Indonesia Permenkes 41/2014: <17, <18.5, <=25, <=27, >27.
 for(const [x,category] of [[16.999,'Sangat Kurus'],[17,'Kurus'],[18.4,'Kurus'],[18.499,'Kurus'],[18.5,'Normal'],[25,'Normal'],[25.001,'Gemuk (Overweight)'],[27,'Gemuk (Overweight)'],[27.001,'Obesitas']])assert.equal(bmiIndonesia(x),category);
 // Asia Pacific PNPK 2025: <18.5, <23, <25, <30, >=30.
 for(const [x,category] of [[18.499,'Berat badan kurang'],[18.5,'Normal'],[22.999,'Normal'],[23,'Berat badan lebih / berisiko'],[24.999,'Berat badan lebih / berisiko'],[25,'Obesitas I'],[29.999,'Obesitas I'],[30,'Obesitas II']])assert.equal(bmiAsia(x)[0],category);
 assert.equal(bmiAsia(0),null);assert.throws(()=>bmiIndonesia(Infinity));
 assert.match(BMI_KEMENKES,/41\/2014/);
});
test('Audit 3: Mifflin and revised Harris match independent decimal vectors in both engines; round only after multiplication',()=>{
 const {ncpNutritionValues}=harness();
 for(const [jk,gender,metodeBMR,formula,bmr,tee] of [
 ['Laki - Laki','Laki-laki','mifflin','Mifflin',1513.875,2706.0515625],
 ['Perempuan','Perempuan','mifflin','Mifflin',1347.875,2409.3265625],
 ['Laki - Laki','Laki-laki','harris','Harris',1548.9314,2768.71487750],
 ['Perempuan','Perempuan','harris','Harris',1404.5789,2510.68478375],
 ]){
  const r=adultNutrition({...base,jk,metodeBMR});
  const n=ncpNutritionValues({tb:base.tb,bb:base.bb,age:base.usia,gender,formula,act:base.aktivitas,stress:base.faktorStres});
  near(r.bmr,bmr);near(r.tdee,tee);near(n.bmr,bmr);near(n.tee,tee);
  near(r.protein*4+r.lemak*9+r.karbo*4,r.tdee);
 }
});
test('Audit 3: modified Broca threshold, unavailable nonpositive BBI, invalid factors, sex and age',()=>{
 for(const [jk,tb,bbi] of [['Laki - Laki',159,59],['Laki - Laki',160,54],['Perempuan',149,49],['Perempuan',150,45]])near(adultNutrition({...base,jk,tb}).bbi,bbi);
 assert.equal(adultNutrition({...base,tb:100}).bbi,null);
 assert.match(adultNutrition({...base,usia:18}).notes.join(' '),/19–78/);
 assert.match(adultNutrition({...base,usia:79}).notes.join(' '),/19–78/);
 for(const variant of [{tb:0},{tb:301},{bb:0},{bb:1001},{usia:17},{usia:131},{usia:18.5},{jk:'unknown'},{aktivitas:1.21},{faktorStres:0},{metodeBMR:'unknown'},{metodeBMR:'perkeni'}])
  assert.throws(()=>adultNutrition({...base,...variant}));
 assert.throws(()=>adultNutrition({...base,bb:1,tb:1,usia:100,jk:'Perempuan'}));
 const {ncpNutritionValues:n}=harness();
 const p={tb:160,bb:60,age:30,gender:'Perempuan',formula:'Mifflin',act:1.2,stress:1};
 assert.equal(n({...p,age:17}).imt,null);
 assert.equal(n({...p,age:17}).bmr,null);assert.equal(n({...p,age:131}).bmr,null);
 assert.equal(n({...p,gender:''}).bmr,null);
 assert.equal(n({...p,act:null}).tee,null);
 assert.equal(n({...p,formula:'unknown'}).bmr,null);
 assert.equal(n({...p,tb:100}).bbi,null);
});
test('Audit 3: NCP initial fields blank, explicit factor selection, automatic target clears and manual target including 1800 is never silently overwritten',()=>{
 const h=harness(),{$}=h;
 h.calculateNutrition();assert.equal($('imtVal').textContent,'-');assert.equal($('intTargetEnergi').value,'');assert.equal($('pctEnergi').textContent,'-');
 for(const [id,v] of Object.entries({antropTB:'160',antropBB:'60',pasienUsia:'30',pasienGender:'Perempuan',intFormula:'Mifflin',intFaktorAktivitas:'1.2',intFaktorStres:'1'}))$(id).value=v;
 h.calculateNutrition();assert.equal($('bmrCalcVal').textContent,'1289 kcal');assert.equal($('teeCalcVal').textContent,'1547 kcal');assert.equal($('intTargetEnergi').value,'1547');
 $('antropBB').value='';h.calculateNutrition();assert.equal($('intTargetEnergi').value,'');assert.equal($('teeCalcVal').textContent,'-');
 $('intTargetEnergi').value='1800';h.markNcpTarget();$('antropBB').value='60';h.calculateNutrition();assert.equal($('intTargetEnergi').value,'1800');assert.match(h.targetBasis(),/manual/);
 h.useNcpEstimate();assert.equal($('intTargetEnergi').value,'1547');assert.match(h.targetBasis(),/estimasi otomatis/);
 for(const id of ['pasienUsia','antropTB','antropBB','asupanEnergi','asupanProtein','asupanLemak','asupanKarbo','intTargetEnergi','pctCarb','pctProt','pctFat']){
  const tag=ncp.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))[0];assert.doesNotMatch(tag,/\svalue=/,id);
 }
});
test('Audit 3: macro energy conservation, decimal shares, zero, incomplete and invalid targets; adequacy uses real denominators only',()=>{
 const h=harness(),{ncpMacros:m,adequacyRatio:a}=h;
 const r=m(1800,60,15,25);near(r.grams.carb,270);near(r.grams.protein,67.5);near(r.grams.fat,50);near(r.grams.carb*4+r.grams.protein*4+r.grams.fat*9,1800);
 assert.equal(m(2000,33.3,33.3,33.4).valid,true);
 assert.equal(m(2000,50,50,0).grams.fat,0);
 for(const args of [[1800,50,15,25],[1800,110,-10,0],[1800,null,50,50],[null,60,15,25],[0,60,15,25]])assert.equal(m(...args).grams,null);
 assert.equal(a(0,100),0);assert.equal(a(null,100),null);assert.equal(a(50,0),null);assert.equal(a(50,null),null);assert.equal(a(-1,10),null);assert.equal(a(200,100),200);
 const {$}=h;$('intTargetEnergi').value='1800';$('pctCarb').value='60';$('pctProt').value='15';$('pctFat').value='25';$('asupanEnergi').value='0';h.calculateMacros();
 assert.equal($('pctEnergi').textContent,'0%');assert.equal($('pctProtein').textContent,'-');assert.equal($('gCarbVal').textContent,'270.0 g');
 $('pctFat').value='20';h.calculateMacros();assert.equal($('gCarbVal').textContent,'-');assert.equal($('pctProtein').textContent,'-');assert.equal($('macroPctWarning').style.display,'inline');
});
test('Audit 3: NCP and adult laboratory comparator use entered references, inclusive boundaries and distinguish unknown/zero/invalid',()=>{
 const h=harness(),c=h.compareLab;
 for(const [input,state] of [[['','',''],'empty'],[['0','',''],'missing'],[['0','0','1'],'within'],[['2','2','3'],'within'],[['3','2','3'],'within'],[['1.99','2','3'],'outside'],[['3.01','2','3'],'outside'],[['2','','3'],'within'],[['0.100000000000000001','0.1','0.1'],'outside'],[['2','3','1'],'invalid'],[['','2','3'],'invalid'],[['-1','',''],'invalid'],[['1e999','',''],'invalid']])assert.equal(c(...input).state,state,input.join('/'));
 h.$('labHb').value='12';h.checkLabLimits();assert.equal(h.$('statusHb').textContent,'Rujukan belum diisi');
 h.$('labHbMin').value='13';h.$('labHbMax').value='17';h.checkLabLimits();assert.equal(h.$('statusHb').textContent,'Rendah (di bawah rujukan)');
 const refs=part(ncp,'    const LAB_REFS = {','    /* STATE OF ACTIVE DIAGNOSES */');
 assert.doesNotMatch(refs,/\bmin:|\bmax:/);assert.equal((ncp.match(/id="lab(?:Hb|Alb|Gds|Kol|Ureum|Kreatinin)(?:Min|Max)"/g)||[]).length,12);
 assert.match(ncp,/tr\.insertCell\(\)\.textContent=\(result\.state==='invalid'\?'Periksa isian':ncpLabReference\(min,max\)\)/);
 assert.match(ncp,/labStr \+= .*rujukan/);
});
test('Audit 3: NCP reset clears patient-specific age, sex, factors, lab bounds, targets, diagnosis and monitoring plan',()=>{
 const h=harness(),{$}=h;
 for(const id of ['pasienNama','pasienRm','pasienUsia','pasienGender','antropBB','antropTB','intFaktorAktivitas','intFaktorStres','labHb','labHbMin','labHbMax','intTargetEnergi','pctProt','meAsupanTarget','meBioWaktu','diagE','diagS','intBentukMakanan','intRute'])$(id).value='example';
 $('intTargetEnergi').dataset.modified='true';h.resetForm();
 for(const id of ['pasienNama','pasienRm','pasienUsia','pasienGender','antropBB','antropTB','intFaktorAktivitas','intFaktorStres','labHb','labHbMin','labHbMax','intTargetEnergi','pctProt','meAsupanTarget','meBioWaktu','diagE','diagS','intBentukMakanan','intRute'])assert.equal($(id).value,'',id);
 assert.equal($('intTargetEnergi').dataset.modified,'false');assert.equal($('imtVal').textContent,'-');
});
test('Audit 3: reports identify reference standard, method, estimate/manual target and prototype macro/fluid outputs',()=>{
 assert.match(ncp,/PNPK 2025; sebelum pembulatan/);assert.match(ncp,/rCalcBasis/);assert.match(ncp,/rTargetBasis/);
 assert.match(ncp,/window\.addEventListener\("beforeprint",\(\)=>\{calculateNutrition\(\);checkLabLimits\(\);updateReport\(\);\}\)/);
 assert.match(adult,/PERKENI lama — menunggu validasi koreksi/);assert.match(adult,/value="perkeni" disabled/);
 assert.match(adult,/Kategori IMT \(Kemenkes RI 2014\)/);
 assert.match(adult,/Pembagian makronutrien mengikuti pengaturan simulasi yang disimpan, bukan target terapi individual/);
 assert.match(adult,/\.\.\.estimateFields\(r\.estimasi\)/);
 assert.match(adult,/Estimasi energi\/makro\/cairan tersimpan bersama asesmen; bukan preskripsi/);
});

test('Audit 3: actual ADIME renderer and clipboard distinguish blank and zero, retain entered lab bounds, and carry estimate provenance',()=>{
 const h=harness({pasienUsia:'37',pasienGender:'Perempuan',antropTB:'167.5',antropBB:'64.7',intFormula:'Harris',intFaktorAktivitas:'1.375',intFaktorStres:'1.3',asupanEnergi:'0',labHb:'12',labHbMin:'13',labHbMax:'16'},true),{$}=h;
 h.calculateNutrition();h.checkLabLimits();h.updateReport();
 assert.equal($('rAsupEnergi').textContent,'0 kcal');assert.equal($('rAsupProtein').textContent,'- g');
 assert.equal($('rAdekuasiEnergi').textContent,'0%');assert.equal($('rAdekuasiProtein').textContent,'-');
 assert.match($('rCalcBasis').textContent,/Harris-Benedict revisi/);assert.match($('rTargetBasis').textContent,/estimasi otomatis/);
 const cells=$('rLabRows').children[0].children;
 assert.equal(cells[0].textContent,'Hemoglobin');assert.equal(cells[1].children[0].textContent,'12');
 assert.equal(cells[2].textContent,'13–16 g/dL');assert.match(cells[3].children[0].textContent,/Rendah/);
 assert.match($('rKlinisFisik').textContent,/Belum ada gejala yang dicatat/);
 h.copyReportText();assert.match(h.copied(),/Hemoglobin: 12 g\/dL \(rujukan 13–16; Rendah/);
 assert.match(h.copied(),/Asupan Energi: 0 kcal \(0%\)/);assert.match(h.copied(),/Asupan Protein: - g \(-\)/);
 assert.match(h.copied(),/Dasar estimasi: Harris-Benedict revisi/);
});

test('NCP manual/custom: use preview only until review, raw total feeds macro target; ADIME and clipboard preserve provenance',()=>{
 const h=harness({pasienUsia:'30',pasienGender:'Perempuan',antropTB:'165',antropBB:'60',intFormula:'Mifflin',intFaktorAktivitas:'1.375',intFaktorStres:'1.3',pctProt:'20',pctFat:'30',pctCarb:'50'},true),{$}=h;
 h.calculateNutrition();
 $('intFormula').value='manual';$('ncpEnergyBasis').value='Protokol sintetis';$('ncpEnergyValue').value='2000.25';
 h.calculateNutrition();assert.equal($('intTargetEnergi').value,'');assert.equal($('intTargetEnergi').disabled,true);
 assert.match($('teeCalcVal').textContent,/2000.25.*pratinjau/);assert.equal($('bmrCalcVal').textContent,'-');
 $('ncpEnergyConfirmed').checked=true;h.calculateNutrition();h.updateReport();
 assert.equal($('intTargetEnergi').value,'2000.25');assert.equal($('intTargetEnergi').disabled,false);assert.equal($('gProtVal').textContent,'100.0 g');
 assert.match($('rCalcBasis').textContent,/Protokol sintetis.*2000.25.*bukan metode tervalidasi/);
 assert.match($('rTargetBasis').textContent,/perhitungan petugas/);
 h.copyReportText();assert.match(h.copied(),/Protokol sintetis.*2000.25/);
 $('intFormula').value='custom';$('ncpEnergyExpression').value='BB * A';$('ncpParamA').value='26.5';h.calculateNutrition();
 assert.equal($('intTargetEnergi').value,'');assert.equal($('ncpEnergyConfirmed').checked,false);
 $('ncpEnergyConfirmed').checked=true;h.calculateNutrition();h.updateReport();assert.equal($('intTargetEnergi').value,'1590');
 assert.match($('rCalcBasis').textContent,/BB \* A.*BB=60.*A=26.5/);assert.equal($('intFaktorStres').disabled,true);
 $('ncpEnergyExpression').value='BB/0';h.ncpEnergyChanged();assert.equal($('intTargetEnergi').value,'');assert.equal($('gProtVal').textContent,'-');
 assert.match($('ncpCalcNote').textContent,/pembagian dengan nol/);
 h.resetForm();assert.equal($('ncpEnergyExpression').value,'');assert.equal($('ncpEnergyConfirmed').checked,false);assert.equal($('intFormula').value,'Mifflin');assert.equal($('intFaktorStres').disabled,false);
});

test('NCP protein weight: selected BB/BBI preserves grams on conversion, changes with assessment, flows to ADIME and clipboard',()=>{
 const h=harness({pasienUsia:'30',pasienGender:'Perempuan',antropTB:'165',antropBB:'60',intFormula:'Mifflin',intFaktorAktivitas:'1.2',intFaktorStres:'1',pctProt:'75',ncpProtMode:'gram',pctFat:'25',ncpFatMode:'persen'},true),{$}=h;
 $('intTargetEnergi').value='2000';h.markNcpTarget();$('ncpAutoCarb').checked=true;h.calculateNutrition();
 assert.equal($('gProtVal').textContent,'75.0 g');
 $('ncpProtMode').value='gkg_bb';h.ncpChangeMacroMode('protein');assert.equal($('pctProt').value,'1.25');
 $('antropBB').value='64';h.calculateNutrition();assert.equal($('gProtVal').textContent,'80.0 g');
 $('ncpProtMode').value='gkg_bbi';h.ncpChangeMacroMode('protein');assert.equal($('gProtVal').textContent,'80.0 g');
 h.updateReport();assert.match($('rProteinBasis').textContent,/BBI estimasi Broca.*58.50 kg/);
 h.copyReportText();assert.match(h.copied(),/Dasar protein: BBI estimasi Broca/);
 $('ncpAutoCarb').checked=false;h.ncpToggleCarb();assert.equal($('ncpCarbInputArea').hidden,false);assert.equal(h.macroValues().valid,true);
 $('pctFat').value='30';h.calculateMacros();assert.equal($('gProtVal').textContent,'-');assert.equal($('ncpPreviewProtGram').textContent,'80.0 g');assert.equal($('macroPctWarning').style.display,'inline');
 $('antropTB').value='99';h.calculateNutrition();h.updateReport();assert.equal($('gProtVal').textContent,'-');assert.match($('macroPctWarning').textContent,/BBI/);assert.equal($('rProteinBasisArea').hidden,true);
 h.resetForm();assert.equal($('ncpProtMode').value,'persen');assert.equal($('ncpAutoCarb').checked,false);
});
