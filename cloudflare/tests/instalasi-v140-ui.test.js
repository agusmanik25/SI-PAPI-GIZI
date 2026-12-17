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
 const elements={categoryFilter:{value:''},sexFilter:{value:''}};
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
 elements.categoryFilter.value='';assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['bb']);
 elements.sexFilter.value='unspecified';assert.deepEqual(list.filter(ctx.categoryMatch).map(m=>m.id),['imt','custom']);
 const select={value:'bb@2',children:[],replaceChildren(x){this.children=[x];this.value='';},append(x){this.children.push(x);}};
 ctx.groupMethods(select,list,m=>m.name);assert.equal(select.value,'bb@2');
 assert.deepEqual(select.children.slice(1).map(g=>g.label),['Perhitungan IMT','Estimasi berat badan','Estimasi tinggi badan','Kategori baru']);
 assert.match(html,/visible=methods.filter\(m=>categoryMatch\(m\)/);assert.match(html,/visible=simMethods.filter\(m=>categoryMatch\(m\)/);
 const admin=renderPage('antropometri_admin',{admin:true,asuhan:true,suhu:false},'test-nonce');assert.match(admin,/id="methodCategory" list="methodCategorySuggestions"/);
});
