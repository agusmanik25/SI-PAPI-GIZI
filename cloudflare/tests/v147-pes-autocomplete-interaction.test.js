import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const start=html.indexOf('    let pointerSelecting=false;',html.indexOf('function inisialisasiAutocompleteRow'));
const end=html.indexOf('    refreshPESRows();\n  }',start);
assert.ok(start>0&&end>start);
const handlerSource=html.slice(start,end);
const outsideSource=html.split('\n').find(l=>l.startsWith("document.addEventListener('click',e=>{for(const list of document.querySelectorAll('.ncpt-dropdown-list'))"));
assert.ok(outsideSource);

function node(kind){
 const callbacks={};
 return {kind,style:{},children:[],value:'',disabled:false,readOnly:false,focused:false,
  addEventListener(type,fn){(callbacks[type]??=[]).push(fn);},
  emit(type,extra={}){const e={target:this,relatedTarget:null,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};for(const fn of callbacks[type]||[])fn(e);return e;},
  replaceChildren(){this.children=[];},
  append(x){this.children.push(x);},
  get firstElementChild(){return this.children[0];},
  focus(){this.focused=true;},
  closest(sel){if(sel==='.ncpt-dropdown-item')return this.kind==='button'?this:null;return null;}
 };
}
function fixture(){
 const input=node('input'),dropdown=node('dropdown'),row=node('row'),e=node('etiology'),s=node('sign'),outside=node('outside');
 const domain={value:''};let invalidations=0,hints=0;
 const a={kode:'NI-UAT',nama:'Fiktif A'},b={kode:'NC-UAT',nama:'Fiktif B'};
 row.querySelector=sel=>({'.diagnosis-etiology':e,'.diagnosis-sign':s})[sel];
 row.contains=el=>!!el&&[row,input,e,s,dropdown,...dropdown.children].includes(el);
 dropdown.closest=sel=>sel==='.diagnosis-row'?row:null;
 const doc=node('document');doc.getElementById=id=>id==='pesDomain'?domain:null;doc.createElement=()=>node('button');doc.querySelectorAll=()=>[dropdown];
 const context={input,dropdown,row,masterNCPT:[b,a],rankedPES:[a],currentDiagnosisHistory:()=>({ranked:[a],groups:{}}),document:doc,savingDewasa:false,draftBusy:false,invalidateAdultResult:()=>{invalidations++;},updatePESHints:()=>{hints++;}};
 vm.runInNewContext(handlerSource+'\n'+outsideSource,context);
 return {input,dropdown,row,e,s,doc,outside,domain,context,get invalidations(){return invalidations;},get hints(){return hints;}};
}
test('null-relatedTarget focusout does not hide suggestions before the tap is processed',()=>{
 const h=fixture();h.input.value='Fiktif';h.input.emit('input');
 assert.equal(h.dropdown.style.display,'block');
 assert.equal(h.dropdown.children.length,2);
 const first=h.dropdown.children[0];assert.equal(first.textContent,'[NI-UAT] Fiktif A');
 h.row.emit('focusout',{relatedTarget:null});assert.equal(h.dropdown.style.display,'block');
 assert.equal(h.dropdown.emit('mousedown',{target:first}).defaultPrevented,true);
 h.dropdown.emit('pointerdown',{target:first});h.row.emit('focusout',{relatedTarget:h.outside});assert.equal(h.dropdown.style.display,'block');
 h.dropdown.emit('pointerup',{target:first});first.emit('click');
 assert.equal(h.input.value,'[NI-UAT] Fiktif A');assert.equal(h.invalidations,1);assert.equal(h.e.focused,true);
 assert.equal(h.dropdown.style.display,'none');
});
test('outside click, keyboard escape and focus moving outside still close suggestions',()=>{
 const h=fixture();h.input.value='Fiktif';h.input.emit('input');
 h.doc.emit('click',{target:h.outside});assert.equal(h.dropdown.style.display,'none');
 h.input.emit('focus');h.input.emit('keydown',{key:'Escape'});assert.equal(h.dropdown.style.display,'none');
 h.input.emit('focus');assert.equal(h.input.emit('keydown',{key:'ArrowDown'}).defaultPrevented,true);assert.equal(h.dropdown.firstElementChild.focused,true);
 h.row.emit('focusout',{relatedTarget:h.dropdown.firstElementChild});assert.equal(h.dropdown.style.display,'block');
 h.row.emit('focusout',{relatedTarget:h.outside});assert.equal(h.dropdown.style.display,'none');
});
test('selection is refused for disabled fields or in-flight forms; domain and order unchanged',()=>{
 const h=fixture();h.input.value='Fiktif';h.input.emit('input');h.input.disabled=true;
 h.dropdown.firstElementChild.emit('click');assert.equal(h.input.value,'Fiktif');assert.equal(h.invalidations,0);
 h.input.disabled=false;h.context.draftBusy=true;h.dropdown.firstElementChild.emit('click');assert.equal(h.invalidations,0);
 h.context.draftBusy=false;h.domain.value='NC';h.input.emit('focus');
 assert.equal(h.dropdown.children.length,1);assert.equal(h.dropdown.firstElementChild.textContent,'[NC-UAT] Fiktif B');
 h.dropdown.firstElementChild.emit('click');assert.equal(h.input.value,'[NC-UAT] Fiktif B');
});
test('only pediatric layout places suggestions in normal flow; button is non-submit',()=>{
 assert.match(html,/\.pediatric-mode #containerDiagnosisGizi \.ncpt-dropdown-list\{position:relative/);
 assert.match(handlerSource,/button\.type='button'/);
 assert.doesNotMatch(handlerSource,/\.submit\(|\.fetch\(|\.save[A-Z]/);
});
