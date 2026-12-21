import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const file=readFileSync(new URL('../web/instalasi/Reports.html',import.meta.url),'utf8');
const source=file.match(/<script>([\s\S]*?)<\/script>/)[1];
function node(){
 const flags=new Set(),n={children:[],handlers:{},style:{},classList:{add:(...a)=>a.forEach(k=>flags.add(k)),remove:(...a)=>a.forEach(k=>flags.delete(k)),contains:k=>flags.has(k)},append(...a){this.children.push(...a)},prepend(...a){this.children.unshift(...a)},replaceChildren(...a){this.children=a},addEventListener(k,f){this.handlers[k]=f},setAttribute(){},focus(){this.focused=true},
 createTHead(){const t=node();this.append(t);return t},createTBody(){const t=node();this.append(t);return t},insertRow(){const t=node();this.append(t);return t},insertCell(){const t=node();this.append(t);return t}};return n;
}
test('print preview retains selected report after print returns, closes explicitly and denies print while session screen hidden',()=>{
 const paper=node(),body=node(),original=node();let calls=0;const document={body,activeElement:original,createElement:()=>node(),getElementById:id=>id==='adultPrint'?paper:undefined};const window={scrollY:50,scrollTo(){},print(){calls++}};
 const c=vm.createContext({document,window,Date,Intl});vm.runInContext(source,c);
 c.printReport('adultPrint','ASESMEN FIKTIF','Uji',['Komponen','Hasil'],[['No. RM','UJI100']]);
 assert.equal(body.classList.contains('report-preview'),true);assert.equal(paper.classList.contains('active'),true);
 const [toolbar,...report]=paper.children,[close,print,hint]=toolbar.children;
 assert.ok(report.length>0);print.handlers.click();assert.equal(calls,1);assert.equal(paper.children.length,report.length+1);
 body.style.visibility='hidden';print.handlers.click();assert.equal(calls,1);assert.match(hint.textContent,/tidak tersedia/);
 body.style.visibility='';close.handlers.click();assert.equal(paper.children.length,0);assert.equal(body.classList.contains('report-preview'),false);assert.equal(original.focused,true);
 assert.match(file,/@media print\{#sipapi-session-cover\{display:none!important\}/);
});
