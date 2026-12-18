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
  constructor(tag='div'){this.tag=tag;this.children=[];this.events={};this.value='';this.textContent='';this.checked=false;this.hidden=false;this.disabled=false;}
  addEventListener(k,f){this.events[k]=f;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 const context=vm.createContext({document:{getElementById:get,createElement:tag=>new Node(tag)},window:{addEventListener:(k,f)=>windowListeners[k]=f},crypto:webcrypto,TextDecoder});
 vm.runInContext(script.replace(/\}\)\(\);\s*$/, 'globalThis.api={projectAudit,loadAudit,render,setRows:v=>{rows=v;}};})();'),context);
 return {...context.api,get,windowListeners};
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
test('v147 filter by keyword and domain, literal labels, no inheritance or clinical content',()=>{
 const h=harness(),d=fixture();
 d.terminology[1].term_id_harmonized='<img src=x onerror=bad()>';
 h.setRows(h.projectAudit(d));h.get('erSearch').value='TEST-1';h.get('erDomain').value='NI';h.render();
 assert.equal(h.get('erCount').textContent,'11 dari 178 kode audit');
 assert.match(h.get('erResults').children[0].children[0].textContent,/<img src=x onerror=bad\(\)>/);
 h.get('erSearch').value='TEST-177';h.get('erDomain').value='NC';h.render();
 assert.equal(h.get('erCount').textContent,'1 dari 178 kode audit');
 assert.match(h.get('erResults').children[0].children.at(-1).textContent,/Tidak mengambil isi dari kode induk/);
});
test('v147 local archive is opt-in, rejects altered/oversized data and clears on close or pagehide',async()=>{
 const h=harness(),file=h.get('erFile'),perm=h.get('erPermission');
 assert.equal(file.disabled,true);
 perm.checked=true;perm.events.change();assert.equal(file.disabled,false);
 const bytes=new TextEncoder().encode('{}');
 await assert.rejects(h.loadAudit({size:bytes.length,arrayBuffer:async()=>bytes.buffer}),/berbeda/);
 await assert.rejects(h.loadAudit({size:4*1024*1024}),/maks. 3 MB/);
 h.setRows(h.projectAudit(fixture()));h.render();assert.equal(h.get('erResults').children.length,178);
 h.get('erClear').events.click();assert.equal(h.get('erResults').children.length,0);assert.equal(h.get('erCatalog').hidden,true);assert.equal(perm.checked,false);
 perm.checked=true;perm.events.change();h.setRows(h.projectAudit(fixture()));h.render();h.windowListeners.pagehide();assert.equal(h.get('erResults').children.length,0);assert.equal(file.disabled,true);
});
