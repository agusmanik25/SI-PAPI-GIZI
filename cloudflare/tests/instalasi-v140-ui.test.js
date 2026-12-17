import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext,Script} from 'node:vm';
import {TextEncoder,TextDecoder} from 'node:util';
import {renderPage,routes} from '../src/instalasi/ui.js';
import {readFileSync} from 'node:fs';
test('all new UI pages render with nonce and valid script syntax; admin controls are role limited',()=>{
 for(const page of Object.keys(routes)){
  const html=renderPage(page,{admin:true,asuhan:true,suhu:true,name:'<uji>'},'test-nonce');
  assert.ok(!html.includes('<!--ROLE:'));assert.ok(/href="\/" class="brand"|class="navbar-brand" href="\/"/.test(html));
  for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce="test-nonce"/);new Script(m[2]);}
 }
 const user=renderPage('home',{admin:false,asuhan:true,suhu:false},'test-nonce');
 assert.ok(!user.includes('page=admin'));assert.ok(!user.includes('id="check"'));assert.equal(routes.admin,'admin');
 const admin=renderPage('admin',{admin:true,asuhan:true,suhu:false},'test-nonce');assert.ok(!admin.includes('id="limitsPanel"'));
});
test('xlsx stored ZIP entries have inline strings, numeric temperature and escaped XML',()=>{
 const src=readFileSync(new URL('../web/instalasi/Reports.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
 const context={TextEncoder};runInNewContext(src,context);
 const bytes=context.makeXlsx([['RM','Nama','Suhu'],['000123','=1+1 & <Uji>',-4.2]]);
 const dv=new DataView(bytes.buffer),decoder=new TextDecoder();const files=new Map();let i=0;
 while(dv.getUint32(i,true)===0x04034b50){const size=dv.getUint32(i+18,true),nameLen=dv.getUint16(i+26,true),extra=dv.getUint16(i+28,true),name=decoder.decode(bytes.slice(i+30,i+30+nameLen));const start=i+30+nameLen+extra;files.set(name,decoder.decode(bytes.slice(start,start+size)));i=start+size;}
 assert.equal(files.size,5);const xml=files.get('xl/worksheets/sheet1.xml');
 assert.match(xml,/t="inlineStr".*000123/);assert.match(xml,/=1\+1 &amp; &lt;Uji&gt;/);assert.match(xml,/<v>-4\.2<\/v>/);assert.ok(!xml.includes('<f>'));assert.equal(dv.getUint32(i,true),0x02014b50);
});
test('v141 anthropometry page separates clinical print and synthetic simulation for clinical users',()=>{
 const html=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');
 assert.match(html,/id="clinicalTab" aria-pressed="true"/);assert.match(html,/id="simulationMode" hidden/);
 assert.match(html,/KHUSUS SIMULASI — BUKAN UNTUK PASIEN/);assert.match(html,/id="simFilter"/);
 assert.match(html,/run\('runAnthroSimulationCase',\{methodId:m.id,version:m.version,caseIndex\}\)/);
 assert.match(html,/if\(mode!=='clinical'\|\|!lastResult\|\|!current\)return;/);
 assert.match(html,/@media print\{#simulationMode,#anthroModes\{display:none!important\}/);
 assert.ok(!html.includes('page=antropometri_admin'));
});
test('v142 category and sex filters share both catalogs and group visible methods by category',()=>{
 const html=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');
 assert.match(html,/id="categoryFilter"/);assert.match(html,/id="sexFilter"/);assert.match(html,/id="basicImt"/);
 const src=html.slice(html.indexOf('const methodKey='),html.indexOf('function showBasic()'));
 const elements={categoryFilter:{value:''},sexFilter:{value:''},ageFilter:{value:''}};
 class Option{constructor(text,value){Object.assign(this,{text,value});}}
 const ctx={URLSearchParams,location:{search:'?page=antropometri&category=tb'},$:id=>elements[id],Option,document:{createElement:tag=>({tag,children:[],append(x){this.children.push(x);}})}};
 runInNewContext(src,ctx);
 assert.equal(elements.categoryFilter.value,'Estimasi tinggi badan');
 const list=[
 {id:'imt',version:1,name:'IMT',category:'Perhitungan IMT',sexOptions:[]},
 {id:'tb',version:1,name:'Metode TB',category:'Estimasi tinggi badan',sexOptions:['Perempuan']},
 {id:'bb',version:2,name:'Metode BB',category:'Estimasi berat badan',sexOptions:['Laki-laki']},
 {id:'custom',version:1,name:'Khusus',category:'Kategori baru',sexOptions:[]}
 ];
 assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['tb']);
 elements.sexFilter.value='Laki-laki';assert.equal(list.filter(ctx.categoryMatch).length,0);
 elements.categoryFilter.value='';assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['imt','bb','custom']);assert.deepEqual(Array.from(ctx.methodFit(list[0]).reasons),['jenis kelamin belum dinyatakan']);
 elements.sexFilter.value='unspecified';assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['imt','custom']);
 elements.sexFilter.value='';const select={value:'bb@2',children:[],replaceChildren(x){this.children=[x];this.value='';},append(x){this.children.push(x);}};
 ctx.groupMethods(select,list,m=>m.name);assert.equal(select.value,'bb@2');
 assert.deepEqual(select.children.slice(1).map(g=>g.label),['Perhitungan IMT','Estimasi berat badan','Estimasi tinggi badan','Kategori baru']);
 assert.match(html,/visible=methods.filter\(m=>categoryMatch\(m\)/);assert.match(html,/visible=simMethods.filter\(m=>categoryMatch\(m\)/);
 const admin=renderPage('antropometri_admin',{admin:true,asuhan:true,suhu:false},'test-nonce');assert.match(admin,/id="methodCategory" list="methodCategorySuggestions"/);
});
test('v143 calculator separates fully contained age ranges, partial/unknown review, and excludes incompatible methods',()=>{
 const html=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');
 assert.match(html,/Kalkulator antropometri/);assert.match(html,/id="ageFilter"/);assert.match(html,/id="clinicalSelect"/);assert.match(html,/id="simulationSelect" hidden/);
 assert.match(html,/<details class="advanced" id="clinicalAdvanced">/);
 const src=html.slice(html.indexOf('const methodKey='),html.indexOf('function showBasic()'));
 const elements={categoryFilter:{value:''},sexFilter:{value:'Laki-laki'},ageFilter:{value:'18-29'}};
 class Option{constructor(text,value){Object.assign(this,{text,value});}}
 const ctx={URLSearchParams,location:{search:'?page=antropometri&category=tb'},$:id=>elements[id],Option,document:{createElement:tag=>({tag,children:[],append(x){this.children.push(x);}})}};
 runInNewContext(src,ctx);
 const make=(id,ageRange,sexOptions=['Laki-laki'])=>({id,version:1,name:id,category:'Estimasi tinggi badan',ageRange,sexOptions});
 const fully=make('full',{min:18,max:64}),part=make('part',{min:20,max:23}),out=make('out',{min:60,max:90}),unknown=make('unknown',null),sexUnknown=make('sexunknown',{min:18,max:64},[]),wrongSex=make('wrong',{min:18,max:64},['Perempuan']),impossible=make('empty',{empty:true});
 const list=[fully,part,out,unknown,sexUnknown,wrongSex,impossible];
 assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['full','part','unknown','sexunknown']);
 assert.equal(ctx.methodFit(fully).reasons.length,0);
 assert.equal(ctx.methodFit(part).reasons[0],'hanya sebagian rentang usia');
 assert.equal(ctx.methodFit(unknown).reasons[0],'usia belum dinyatakan');
 assert.equal(ctx.methodFit(sexUnknown).reasons[0],'jenis kelamin belum dinyatakan');
 const select={value:'out@1',children:[],replaceChildren(x){this.children=[x];this.value='';},append(x){this.children.push(x);}};
 ctx.groupMethods(select,list.filter(ctx.categoryMatch),m=>m.name);
 assert.equal(select.value,'');assert.deepEqual(select.children.slice(1).map(g=>g.label),['Estimasi tinggi badan','Periksa cakupan — Estimasi tinggi badan']);
 assert.match(select.children[2].children.find(o=>o.value==='part@1').text,/20–23 th/);
 elements.ageFilter.value='60-64';assert.equal(ctx.categoryMatch(part),false);assert.equal(ctx.categoryMatch(out),true);
 elements.ageFilter.value='100+';assert.equal(ctx.categoryMatch(out),false);assert.equal(ctx.categoryMatch(unknown),true);
 assert.match(html,/for\(const id of \['clinicalSelect','clinicalAdvanced','catalogStatus'\]\)/);
 assert.match(html,/run\('runAnthroSimulationCase',\{methodId:m.id,version:m.version,caseIndex\}\)/);
});

test('v144 manual simulation renders required bounded inputs and confirmation for every field; preset and clinical paths remain separate',()=>{
 const html=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');
 assert.match(html,/id="simManualForm"/);assert.match(html,/id="syntheticConfirmed" type="checkbox" required/);
 assert.match(html,/id="runSimInput" type="submit" class="btn" disabled/);
 assert.match(html,/run\('runAnthroSimulationInput',\{methodId:m.id,version:m.version,input,syntheticConfirmed:true\}\)/);
 assert.match(html,/run\('runAnthroSimulationCase',\{methodId:m.id,version:m.version,caseIndex\}\)/);
 assert.match(html,/if\(r.mode!=='simulation'\|\|r.synthetic!==true\)/);
 assert.match(html,/\$\('simCase'\).append\(new Option\('Masukkan nilai fiktif sendiri','manual'\)\)/);
 assert.match(html,/\$\('simManualForm'\).addEventListener\('reset'/);
 assert.match(html,/\$\('simManualForm'\).addEventListener\('input',resetSim\)/);
 assert.match(html,/if\(token!==simToken\|\|mode!=='simulation'\|\|\$\('simCase'\).value!=='manual'\)return/);
 const src=html.slice(html.indexOf('function drawMeasurementInputs('),html.indexOf('function drawMethod()'));
 class Option{constructor(text,value){Object.assign(this,{text,value});}}
 const node=tag=>({tag,children:[],append(...x){this.children.push(...x);}});
 const ctx={Option,document:{createElement:node},$:()=>({value:'Perempuan'})};
 runInNewContext(src,ctx);
 const fields=[{id:'usia',label:'Usia',type:'number',unit:'tahun',min:18,max:90},{id:'jk',label:'Jenis kelamin',type:'select',options:['Laki-laki','Wanita']},{id:'confirm',label:'Konfirmasi cakupan',type:'select',options:['Ya - simulasi']}],container=node('div'),map=new Map();
 ctx.drawMeasurementInputs(fields,container,map,'simInput_');
 assert.equal(map.size,3);assert.equal(map.get('usia').input.min,18);assert.equal(map.get('usia').input.max,90);assert.equal(map.get('usia').input.required,true);
 assert.equal(map.get('jk').input.id,'simInput_jk');assert.equal(map.get('jk').input.value,'Wanita');
 assert.equal(map.get('confirm').input.value,undefined);assert.equal(map.get('confirm').input.required,true);
});

test('v145 admin batch panel is separate from clinical calculator and requires one explicit review confirmation',()=>{
 const html=renderPage('antropometri_admin',{admin:true,asuhan:true,suhu:false},'test-nonce');
 assert.match(html,/id="publicationPanel"/);
 assert.match(html,/id="publicationNote" maxlength="400"/);
 assert.match(html,/id="publicationConfirmed"/);
 assert.match(html,/id="publishBatch" disabled/);
 assert.doesNotMatch(html,/Catatan sumber, pemeriksa dan validasi klinis \(wajib\)/);
 assert.match(html,/run\('previewAnthroPublication'\)/);
 assert.match(html,/run\('publishAnthroBatch',\{selected:selection,confirmed:true,note\}\)/);
 assert.match(html,/if\(anthroReadOnly\|\|busy\|\|dirty\|\|!publicationPlan\|\|!E\('publicationConfirmed'\).checked\)return/);
 const chart=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');assert.doesNotMatch(chart,/id="publicationPanel"/);
 // Exercise the real selection and controls logic without DOM/network.
 const js=html.slice(html.indexOf('function selectedPublications(){'),html.indexOf('function clearPublication(){'));
 const nodes=new Map(),E=id=>{if(!nodes.has(id))nodes.set(id,{checked:false});return nodes.get(id);};
 const a={methodId:'ready',version:2,active:1,eligible:true},b={methodId:'blocked',version:1,active:null,eligible:false};
 const context={E,anthroReadOnly:false,busy:false,dirty:false,publicationPlan:{methods:[a,b],maxBatch:100},publicationChoices:new Map([['ready',{checked:true}],['blocked',{checked:true}]])};
 runInNewContext(js,context);
 assert.deepEqual(JSON.parse(JSON.stringify(context.selectedPublications())),[{methodId:'ready',version:2,active:1}]);
 context.publicationControls();assert.equal(E('publishBatch').disabled,true);
 assert.equal(context.publicationChoices.get('blocked').disabled,true);
 E('publicationConfirmed').checked=true;context.publicationControls();assert.equal(E('publishBatch').disabled,false);
 context.dirty=true;context.publicationControls();assert.equal(E('publishBatch').disabled,true);assert.equal(E('publicationConfirmed').checked,false);
 context.dirty=false;context.busy=true;context.publicationControls();assert.equal(E('publishBatch').disabled,true);
 context.busy=false;context.anthroReadOnly=true;E('publicationConfirmed').checked=true;context.publicationControls();assert.equal(E('publishBatch').disabled,true);
});

test('v145 formula reference tab works independently of admin, includes equations, tables, ages, sources and guards against unsafe links',()=>{
 const html=renderPage('antropometri',{admin:false,asuhan:true,suhu:false},'test-nonce');
 for(const id of ['formulaTab','formulaMode','formulaSearch','formulaCategory','formulaFilter','formulaMethod','formulaVersionStatus','formulaFields','formulaEligibility','formulaOutputs','formulaTables','formulaClassifications','formulaSources','formulaTests','formulaDemographic'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.doesNotMatch(html,/page=antropometri_admin/);assert.match(html,/getAnthroFormulaCatalog/);assert.match(html,/getAnthroFormulaDetail/);
 assert.match(html,/token!==formulaDetailToken\|\|mode!=='formula'/);
 assert.match(html,/REFERENSI \/ SIMULASI — bukan untuk keputusan pasien/);
 assert.match(html,/Uji aritmetika tersimpan:/);assert.match(html,/Pengujian aritmetika bukan validasi klinis/);
 assert.match(html,/\['http:','https:'\]\.includes\(url.protocol\)/);assert.match(html,/a.rel='noopener noreferrer'/);
 assert.match(html,/body.formula-view main\{display:none!important\}/);
 const src=html.slice(html.indexOf('function formulaFilterRows('),html.indexOf('function formulaNode('));
 const ctx={};runInNewContext(src,ctx);
 const rows=[{name:'Lorenz',id:'a',category:'Estimasi berat badan',group:'Dewasa',status:'active',sourceNames:['Lorenz dkk. (2007)']},{name:'LiLA',id:'b',category:'Estimasi berat badan',group:'Dewasa',status:'simulation_only',sourceNames:['Parasvita (2025)']},{name:'ULNA',id:'c',category:'Estimasi tinggi badan',group:'Dewasa',status:'draft',sourceNames:['Ilayperuma']}];
 assert.deepEqual(rows.filter(m=>ctx.formulaFilterRows([m],'parasvita','','').length).map(m=>m.id),['b']);
 assert.deepEqual(rows.filter(m=>ctx.formulaFilterRows([m],'','Estimasi berat badan','active').length).map(m=>m.id),['a']);
 assert.equal(ctx.formulaFilterRows(rows,'Tidak ada','','').length,0);
});

test('v145 formula detail renders exact expression, decimal age, literal text and full lookup rows without interpreting markup',()=>{
 const html=renderPage('antropometri',{asuhan:true,admin:false,suhu:false},'test-nonce');
 const src=html.slice(html.indexOf('function formulaNode('),html.indexOf('function resetFormulaDetail()'))+
  html.slice(html.indexOf('function drawFormulaDetail('),html.indexOf('async function loadFormulaDetail()'));
 const node=tag=>({tag,children:[],textContent:'',append(...items){this.children.push(...items)},insertRow(){const r=node('tr');this.append(r);return r;},insertCell(){const c=node('td');this.append(c);return c;},createTHead(){const h=node('thead');this.append(h);return h;},createTBody(){const b=node('tbody');this.append(b);return b;}});
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,node('div'));return nodes.get(id);};
 const ctx={$,document:{createElement:node},status:(el,msg,type)=>{el.textContent=msg;el.type=type;},witaDateTime:()=> 'WITA',formulaLabels:{simulation_only:'Khusus simulasi'},fillTable:(el,rows)=>{el.rows=rows;},URL};
 runInNewContext(src,ctx);
 const d={scope:'Cakupan <img>',notes:'Rujuk sumber',fields:[{id:'usia',label:'Usia',type:'number',unit:'tahun',min:18,max:75.8}],outputs:[{id:'bb_estimasi',label:'BB',unit:'kg',expression:'-11.715-6.263*ref(kode,g)+2.807*lila',source:'p',decimals:2}],sources:[{id:'p',title:'<script>literal</script>',author:'Penulis',location:'Tabel 3',url:'javascript:alert(1)'},{id:'q',title:'Sumber',author:'Penulis',location:'Bagian',url:'https://example.invalid'}],tables:[{id:'kode',label:'Kode',source:'p',keys:['jk'],columns:['g'],rows:[{keys:['Perempuan'],values:[0]},{keys:['Laki-laki'],values:[1]}]}],eligibility:[],classifications:[]};
 const m={id:'x',name:'Metode',version:1,isLatest:true,active:null,clinicalAvailable:false,status:'simulation_only',testCount:2,testsPassed:2,enoughTests:true,group:'Dewasa',sexOptions:['Laki-laki','Perempuan']};
 ctx.drawFormulaDetail(m,d);
 assert.match($('formulaDemographic').textContent,/18–75.8 tahun/);
 assert.equal($('formulaScope').textContent,'Cakupan <img>');
 assert.equal($('formulaOutputs').children[0].children[1].textContent,'bb_estimasi = '+d.outputs[0].expression);
 const lookup=$('formulaTables').children[0].children[2].children[0].children[1];
 assert.deepEqual(lookup.children.map(tr=>tr.children.map(td=>td.textContent)),[['Perempuan','0'],['Laki-laki','1']]);
 assert.equal($('formulaSources').children[0].children[0].textContent,'p — <script>literal</script>');
 assert.equal($('formulaSources').children[0].children.filter(x=>x.tag==='a').length,0);
 assert.equal($('formulaSources').children[1].children.find(x=>x.tag==='a').href,'https://example.invalid/');
 assert.equal($('formulaDetail').hidden,false);
 assert.match($('formulaVersionStatus').textContent,/bukan untuk keputusan pasien/);
});
