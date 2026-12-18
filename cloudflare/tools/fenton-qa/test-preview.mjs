// DOM/Canvas mock smoke test. This is not a browser rendering or clinical validation.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {FENTON_PUBLIC_SHA256} from './fenton-lms.mjs';
const csvPath=process.argv[2];
if(!csvPath)throw Error('Penggunaan: node tools/fenton-qa/test-preview.mjs /path/dataset.csv');
const csv=readFileSync(csvPath);
const code=readFileSync(new URL('./fenton-lms.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
const html=readFileSync(new URL('./preview.template.html',import.meta.url),'utf8').replace(/\/\* BEGIN QA ENGINE \*\/[\s\S]*?\/\* END QA ENGINE \*\//,()=>code);
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1];
const nodes=new Map(),calls=[];
const canvas=new Proxy({}, {get:(o,k)=>o[k]??((...v)=>calls.push([k,...v])),set:(o,k,v)=>(o[k]=v,true)});
function node(){
 return {children:[],textContent:'',value:'',dataset:{},hidden:false,disabled:false,files:[],events:{},
 append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},
 addEventListener(t,fn){this.events[t]=fn},getContext(){return canvas}};
}
const el=id=>nodes.get(id)||((nodes.set(id,node())),nodes.get(id));el('sex').value='M';el('metric').value='w';
const doc={getElementById:el,createElement:node,documentElement:node()};
const context=vm.createContext({document:doc,window:{crypto:webcrypto},crypto:webcrypto,TextDecoder,console});
const makeFile=b=>({size:b.length,arrayBuffer:async()=>Uint8Array.from(b).buffer});
vm.runInContext(script,context);
assert.equal(vm.runInContext('FENTON_PUBLIC_SHA256',context),FENTON_PUBLIC_SHA256);
el('csv').files=[makeFile(csv)];
await el('csv').events.change();
assert.equal(el('status').className,'success');assert.equal(el('stats').hidden,false);assert.equal(el('points').children.length,4);
assert.equal(el('points').children[0].children[4].textContent,'-0,51');assert.equal(el('points').children[0].children[5].textContent,'30,4');
assert.equal(el('points').children[3].children[0].textContent,'50+0');
assert.ok(calls.some(c=>c[0]==='arc'));assert.ok(calls.some(c=>c[0]==='fillText'&&c[1].includes('BELUM TERVERIFIKASI')));
el('sex').value='F';el('sex').events.change();assert.equal(el('points').children[0].children[4].textContent,'-0,17');
el('metric').value='l';el('metric').events.change();assert.match(el('graphStatus').textContent,/23\+4–50\+0/);assert.equal(el('points').children[0].children[4].textContent,'0,24');
el('metric').value='h';el('metric').events.change();assert.match(el('graphStatus').textContent,/22\+4–50\+0/);assert.equal(el('points').children[0].children[4].textContent,'0,22');
el('theme').events.click();assert.equal(doc.documentElement.dataset.theme,'dark');
const bad=Buffer.concat([csv,Buffer.from('\n')]);el('csv').files=[makeFile(bad)];await el('csv').events.change();
assert.equal(el('status').className,'error');assert.equal(el('stats').hidden,true);assert.equal(el('tableZone').hidden,true);assert.equal(el('points').children.length,0);
let resolve;const slow={size:csv.length,arrayBuffer:()=>new Promise(r=>{resolve=r})};el('csv').files=[slow];const pending=el('csv').events.change();
el('csv').files=[makeFile(bad)];await el('csv').events.change();resolve(Uint8Array.from(csv).buffer);await pending;
assert.equal(el('status').className,'error');assert.equal(el('stats').hidden,true);
console.log('Smoke test DOM/Canvas: hash, 6 seri, 3 indikator, kedua jenis kelamin, 4 titik, mode gelap, gagal-aman, dan race condition lulus.');
