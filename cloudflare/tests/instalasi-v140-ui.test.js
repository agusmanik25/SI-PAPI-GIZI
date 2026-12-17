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
