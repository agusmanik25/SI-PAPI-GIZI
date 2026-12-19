import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {renderPage} from '../src/instalasi/ui.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const template=read('web/instalasi/EncptReference.html');
const script=template.match(/<script>([\s\S]*?)<\/script>/)[1];
const fixture=()=>({
 metadata:{status:'DRAF_AUDIT_BUKAN_VALIDASI_KLINIS',clinical_signoff:false,license_verified:false},
 terminology:Array.from({length:178},(_,i)=>({code:'TEST-'+i,domain:i<81?'NI':'NC',anduid:String(i),term_id_harmonized:'Fiktif '+i,term_en:'Synthetic '+i,production_approved:0,auto_pes_allowed:0,clinical_content_gate:i<81?'REVIEW_REQUIRED':'NO_STANDALONE_DATA',text_id_full:'DO NOT EXPOSE',index_page:1})),
 clinical_sections:Array.from({length:243},(_,i)=>({code:'TEST-'+Math.floor(i/3),section:['definition','etiology','signs_symptoms'][i%3],clinical_review_status:i<56?'BLOCKED':'REVIEW_REQUIRED',production_approved:0,auto_pes_allowed:0,text_id_harmonized:'DO NOT EXPOSE',page_start:2,page_end:3}))
});
function harness(){
 const nodes=new Map(),windowListeners={};
 class Node{
  constructor(tag='div'){this.tag=tag;this.children=[];this.events={};this.value='';this.textContent='';this.checked=false;this.hidden=false;this.disabled=false;this.attrs={};}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){this.events[k]=f;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 const context=vm.createContext({document:{getElementById:get,createElement:tag=>new Node(tag)},window:{addEventListener:(k,f)=>windowListeners[k]=f},crypto:webcrypto,TextDecoder});
 vm.runInContext(script.replace(/\}\)\(\);\s*$/, 'globalThis.api={projectAudit,loadAudit,render,setRows:v=>{rows=v;}};})();'),context);
 return {...context.api,get,windowListeners,setBuiltin:context.window.SIPAPI_ENCPT_TABLE.setBuiltin};
}
test('v147 eNCPT reference viewer is included identically in protected NCP and Asuhan; controls are outside adult form and print excludes panel',()=>{
 const ncp=read('assets/private/ncp.html'),adult=renderPage('asuhan',{asuhan:true},'testnonce');
 assert.ok(ncp.includes(template.trim()));
 assert.ok(adult.indexOf('id="encptReference"')<adult.indexOf('id="formDewasa"'));
 assert.match(adult,/<script nonce="testnonce">\s*\(\(\)=>\{\s*'use strict';\s*const EXPECTED_SHA/);
 assert.match(template,/@media print\{\.encpt-ref\{display:none!important/);
 for(const link of template.matchAll(/<a [^>]+>/g))assert.match(link[0],/rel="noopener noreferrer"/);
 assert.match(template,/NO_STANDALONE_DATA/);
 assert.doesNotMatch(template,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|sendBeacon|innerHTML|insertAdjacentHTML)\b/);
});
test('v147 audit projects index and section statuses, not clinical text, patient data or mappings into PES',()=>{
 const h=harness(),d=fixture(),r=h.projectAudit(d);
 assert.equal(r.length,178);
 assert.equal(r[0].sections.length,3);
 assert.equal(r[0].sections[0].status,'BLOCKED');
 assert.equal(r[177].sections.length,0);
 assert.doesNotMatch(JSON.stringify(r),/DO NOT EXPOSE/);
 assert.doesNotMatch(JSON.stringify(r),/production_approved|auto_pes_allowed|text_id/);
 d.terminology[0].production_approved=1;assert.throws(()=>h.projectAudit(d));
 d.terminology[0].production_approved=0;d.clinical_sections[0].auto_pes_allowed=1;assert.throws(()=>h.projectAudit(d));
 d.clinical_sections[0].auto_pes_allowed=0;d.metadata.license_verified=true;assert.throws(()=>h.projectAudit(d));
});
const flatten=node=>[node,...node.children.flatMap(flatten)];
const descendants=(node,tag)=>flatten(node).filter(x=>x.tag===tag);
const allText=node=>flatten(node).map(x=>x.textContent).join(' ');
const bodyRows=node=>descendants(node,'tbody').flatMap(x=>x.children);
test('v147 filter by keyword and domain, literal labels, no inheritance or clinical content',()=>{
 const h=harness(),d=fixture();
 d.terminology[1].term_id_harmonized='<img src=x onerror=bad()>';
 h.setRows(h.projectAudit(d));h.get('erSearch').value='TEST-1';h.get('erDomain').value='NI';h.render();
 assert.equal(h.get('erCount').textContent,'11 dari 178 kode audit');
 assert.match(allText(h.get('erResults')),/<img src=x onerror=bad\(\)>/);
 assert.equal(descendants(h.get('erResults'),'img').length,0);
 assert.equal(bodyRows(h.get('erResults')).length,11);
 h.get('erSearch').value='TEST-177';h.get('erDomain').value='NC';h.render();
 assert.equal(h.get('erCount').textContent,'1 dari 178 kode audit');
 assert.match(allText(h.get('erResults')),/Tidak mengambil isi dari kode induk/);
 assert.equal(bodyRows(h.get('erResults')).length,1);
});
test('v147 local archive is opt-in, rejects altered/oversized data and clears on close or pagehide',async()=>{
 const h=harness(),file=h.get('erFile'),perm=h.get('erPermission');
 assert.equal(file.disabled,true);
 perm.checked=true;perm.events.change();assert.equal(file.disabled,false);
 const bytes=new TextEncoder().encode('{}');
 await assert.rejects(h.loadAudit({size:bytes.length,arrayBuffer:async()=>bytes.buffer}),/berbeda/);
 await assert.rejects(h.loadAudit({size:4*1024*1024}),/maks. 3 MB/);
 h.setRows(h.projectAudit(fixture()));h.render();assert.equal(bodyRows(h.get('erResults')).length,178);
 h.get('erClear').events.click();assert.equal(h.get('erResults').children.length,0);assert.equal(h.get('erTabs').children.length,0);assert.equal(h.get('erCatalog').hidden,true);assert.equal(perm.checked,false);
 perm.checked=true;perm.events.change();h.setRows(h.projectAudit(fixture()));h.render();h.windowListeners.pagehide();assert.equal(h.get('erResults').children.length,0);assert.equal(file.disabled,true);
});

test('v147 eNCPT table: all domain tabs and source subcategories, counts, bilingual labels, status and page details',()=>{
 const h=harness(),d=fixture();
 d.terminology[0].category_id='Synthetic group A';
 d.terminology[1].category_id='Synthetic group B';
 d.terminology[176].domain='NB';d.terminology[177].domain='NO';
 d.terminology[0].source_version='Source edition';d.terminology[0].sheet_edition_marker='Edition marker';
 h.setRows(h.projectAudit(d));h.render();
 const host=h.get('erResults'),tabs=h.get('erTabs');
 assert.deepEqual(host.children.map(x=>x.children[0].textContent),[
  'NI — Asupan (81)','NC — Klinis (95)','NB — Perilaku dan lingkungan (1)','NO — Situasi gizi (1)']);
 assert.equal(bodyRows(host).length,178);
 assert.equal(tabs.children[0].textContent,'Semua (178)');
 assert.equal(tabs.children[1].textContent,'NI — Asupan (81)');
 assert.equal(tabs.children[4].textContent,'NO — Situasi gizi (1)');
 assert.equal(tabs.children[0].attrs['aria-pressed'],'true');
 assert.equal(tabs.children[5].hidden,true);
 assert.match(allText(host),/Synthetic group A/);
 assert.match(allText(host),/Synthetic group B/);
 assert.match(allText(host),/Fiktif 0 Synthetic 0/);
 assert.match(allText(host),/Sumber: Source edition/);
 assert.match(allText(host),/Edisi pada lembar: Edition marker/);
 assert.match(allText(host),/Diblokir · hlm. 2–3/);
 assert.doesNotMatch(allText(host),/DO NOT EXPOSE/);
 tabs.children[4].events.click();
 assert.equal(h.get('erDomain').value,'NO');
 assert.equal(tabs.children[4].attrs['aria-pressed'],'true');
 assert.equal(bodyRows(host).length,1);
 h.get('erSearch').value='Synthetic 177';h.render();
 assert.equal(bodyRows(host).length,1);
 h.get('erSearch').value='Synthetic 0';h.render();
 assert.equal(bodyRows(host).length,0);
 assert.match(allText(host),/Tidak ada kode/);
});
test('v147 eNCPT built-in table: independent module data, read-only filters, no artificial ANDUID or translations',()=>{
 const h=harness();
 const adult=[
  {domain:'NI - Asupan',code:'NI-TEST',id:'Synthetic Adult',category:'Group A',anduid:'123'},
  {domain:'NC - Klinis',code:'NC-TEST',id:'Synthetic Clinical',category:'Group B'},
  {domain:'ZZ - Unknown',code:'ZZ-TEST',id:'<img onerror=bad()>'}
 ];
 const ncp=[{domain:'NC',code:'NC-TEST',id:'Different NCP label'}];
 h.setBuiltin('pesRef',adult);h.setBuiltin('ncpRef',ncp);
 assert.equal(h.get('erNcpBuiltin').hidden,false);
 assert.equal(bodyRows(h.get('pesRefResults')).length,3);
 assert.equal(bodyRows(h.get('ncpRefResults')).length,1);
 assert.match(allText(h.get('pesRefResults')),/Synthetic Adult/);
 assert.doesNotMatch(allText(h.get('ncpRefResults')),/Synthetic Adult|123/);
 assert.match(allText(h.get('ncpRefResults')),/Different NCP label.*—/);
 assert.equal(h.get('pesRefTabs').children[5].hidden,false);
 assert.equal(h.get('ncpRefTabs').children[4].textContent,'NO — Situasi gizi (0)');
 h.get('pesRefTabs').children[5].events.click();
 assert.equal(bodyRows(h.get('pesRefResults')).length,1);
 assert.match(allText(h.get('pesRefResults')),/<img onerror=bad\(\)>/);
 assert.equal(descendants(h.get('pesRefResults'),'img').length,0);
 assert.equal(bodyRows(h.get('ncpRefResults')).length,1);
 assert.ok(h.get('pesRefTabs').children.every(x=>x.type==='button'));
 let suppressed=false;
 h.get('pesRefSearch').events.keydown({key:'Enter',preventDefault(){suppressed=true;}});
 assert.equal(suppressed,true);
});
test('v147 eNCPT grouped table present in both generated modules; user rights, catalog choices and audit loader stay separate',()=>{
 const ncp=read('assets/private/ncp.html'),adult=renderPage('asuhan',{asuhan:true},'testnonce');
 assert.match(ncp,/SIPAPI_ENCPT_TABLE\.setBuiltin\('ncpRef',\s*Object.entries\(DIAGNOSIS_DB\)/);
 assert.match(adult,/SIPAPI_ENCPT_TABLE\.setBuiltin\('pesRef',masterNCPT.map/);
 assert.match(adult,/id="pesRefTabs"/);
 assert.match(ncp,/id="ncpRefTabs"/);
 assert.match(template,/er-table-wrap\{overflow-x:auto;min-width:0;max-width:100%/);
 assert.match(template,/aria-pressed/);
 assert.match(template,/expected_sha/i);
 assert.doesNotMatch(template,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|sendBeacon|innerHTML|insertAdjacentHTML)\b/);
});

test('v147 eNCPT reference renderer failure must not interrupt NCP or adult form initialization',()=>{
 const ncp=read('assets/private/ncp.html'),adult=read('web/instalasi/IndexAsuhan.html');
 const ncpBody=ncp.match(/\/\/ Isolate the read-only reference renderer from NCP initialization\.\n([\s\S]*?)\n    \/\* LAB PARAMETERS:/)[1];
 const adultBody=adult.match(/  function renderPESReference\(\)\{[\s\S]*?\n  \}/)[0];
 for(const window of [{},{SIPAPI_ENCPT_TABLE:{setBuiltin(){throw Error('synthetic render failure');}}}]){
  const stub={textContent:''},document={getElementById(){return stub;}};
  assert.doesNotThrow(()=>vm.runInNewContext(ncpBody,{window,document,DIAGNOSIS_DB:{NI:[{code:'TEST',text:'TEST Synthetic'}]}}));
  assert.doesNotThrow(()=>vm.runInNewContext(adultBody+';renderPESReference();',{window,document,masterNCPT:[{kode:'TEST'}]}));
  assert.match(stub.textContent,/belum dapat ditampilkan/);
 }
});
