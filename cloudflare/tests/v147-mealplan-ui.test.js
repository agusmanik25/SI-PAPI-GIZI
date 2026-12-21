import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
const html=readFileSync(new URL('../assets/private/mealplan.html',import.meta.url),'utf8');
import {MEALPLAN_REFERENCE_VERSION} from '../src/mealplan/api.js';
const baseText=readFileSync(new URL('../assets/private/mealplan-reference.json',import.meta.url),'utf8'),base=JSON.parse(baseText);
const referenceState={urt:base.referenceDb.activeUrt,factors:base.referenceDb.factors,factorMapping:base.referenceDb.factorMapping};
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hashes={...Object.fromEntries(Object.entries(referenceState).map(([k,v])=>[k,digest(v)])),food:digest([])};
function fullResponse(){return {uid:'test',permissions:['module','plan','plan.write','analysis','needs','foods','foods.write','recipes','recipes.write','urt','urt.write','factors','factors.write','standards','standards.write','diets','diets.write','prices','prices.write','settings','export','archive','review','approve','restore','import'],state:structuredClone(referenceState),overrides:[],revisions:{food:'seed',urt:'seed',factors:'seed',factorMapping:'seed'},reference:{baseVersion:MEALPLAN_REFERENCE_VERSION,unchanged:[],foodMode:'full',hashes:{...hashes}}}}
const js=html.split('<script>')[1].split('</script>')[0];
test('integrated UI starts with verified remote load, never localStorage, renders views, exports known values and missing values',async()=>{
 let nodes={},response=fullResponse(),calls=[];
 const node=()=>({children:[],append(...v){this.children.push(...v)},prepend(...v){this.children.unshift(...v)},addEventListener(){},dataset:{},style:{},classList:{remove(){},add(){},toggle(){}},querySelectorAll:()=>[],insertAdjacentHTML(){}});
 let doc={createElement:node,querySelector:()=>({content:'test'}),getElementById:id=>nodes[id]??=({innerHTML:'',textContent:'',...node()}),documentElement:{dataset:{}},addEventListener(){}};
 const ctx={document:doc,crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,DataView,structuredClone,console,AbortSignal,setTimeout,clearTimeout,assert,fetch:async(url,o)=>{if(url.endsWith('/reference'))return new Response(baseText);calls.push(JSON.parse(o.body));return new Response(JSON.stringify(response))}};
 vm.createContext(ctx);vm.runInContext(js,ctx);for(let i=0;i<100&&!vm.runInContext('loaded',ctx);i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(calls[0].action,'load');assert(!js.includes('localStorage.'));
 vm.runInContext(`
 assert.equal(loaded,true);assert.equal(foods.size,5288);assert.equal(state.urt.length,149);
 state.plan.days[0][0].push({kind:'food',code:'AP0001',grams:100});
 assert.equal(nutrientSum(dayItems()).energi_kkal.value,180);
 assert.equal(calculateYield(100,.4,80).gross,50);
 assert.equal(calculateYield(100,.4,null).gross,null);
 assert.equal(needRows([0])[0].cost,null);
 for(const n of navItems){page=n[0];render();assert(document.getElementById('app').innerHTML.length>100,n[0])}
 reportConfig.kind='lengkap';let sheets=reportSheets();assert(sheets.find(x=>x.name==='Kebutuhan Mentah'));assert(xlsx(sheets).byteLength>100);assert(pdf(sheets).byteLength>100);
 assert.equal(csvRows('a,b\\n"x,y",2')[1][0],'x,y');
 let arr=tabularImport([['kode_pangan','nama_pangan','sumber_lokal','energi_kkal'],['A','Contoh','Uji','']]);assert.equal(arr[0].energi_kkal,null);
 `,ctx)
});
// Minimal transaction test double (not a browser engine); persistence shared across VM pages.
function fakeIndexedDB(){
 let store=new Map(),created=false;const later=fn=>queueMicrotask(fn);
 const indexedDB={open(){const request={};later(()=>{const db={objectStoreNames:{contains:()=>created},createObjectStore(){created=true},close(){},transaction(){
  const tx={objectStore(){const op=(fn)=>{const r={};later(()=>{r.result=fn();tx.oncomplete?.()});return r};return {get:k=>op(()=>structuredClone(store.get(k))),put:(v,k)=>op(()=>{store.set(k,structuredClone(v));return k}),delete:k=>op(()=>store.delete(k))}}};return tx
 }};request.result=db;if(!created)request.onupgradeneeded?.();request.onsuccess?.()});return request}};
 return {indexedDB,store};
}
async function hybridPage({indexedDB,respond,requests}){
 let nodes={};const doc={querySelector:()=>({content:'test'}),getElementById:id=>nodes[id]??=({innerHTML:'',textContent:'',style:{},dataset:{},classList:{remove(){},add(){},toggle(){}},querySelectorAll:()=>[],insertAdjacentHTML(){}}),documentElement:{dataset:{}},addEventListener(){}};
 const ctx=vm.createContext({indexedDB,document:doc,crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,DataView,structuredClone,console,AbortSignal,setTimeout,clearTimeout,assert,fetch:async(url,o)=>{requests.push({url,body:o.body?JSON.parse(o.body):null});return url.endsWith('/reference')?new Response(baseText):respond(JSON.parse(o.body))}});
 vm.runInContext(js,ctx);
 for(let i=0;i<200;i++){if(vm.runInContext('loadingRemote===0',ctx))break;await new Promise(r=>setTimeout(r,10))}
 return {ctx,nodes};
}
test('persistent reference cache is used after authorization, changed food merges, no private data persists, revoke clears cache',async()=>{
 const {indexedDB,store}=fakeIndexedDB();let requests=[];
 let first=fullResponse();first.state.plan={id:'private-secret-plan',name:'PRIVATE_PATIENT'};first.state.prices=[{price:12345}];first.state.prefs={author:'SECRET_USER'};first.state.cost=true;
 // Do not render an invalid plan; use valid shape.
 first.state.plan={...first.state.plan,diet:'Makanan biasa',portions:1,days:Array.from({length:11},()=>Array.from({length:5},()=>[]))};
 let {ctx}=await hybridPage({indexedDB,requests,respond:()=>new Response(JSON.stringify(first))});
 assert.equal(vm.runInContext('loaded&&cacheDurable',ctx),true);assert.equal(requests.filter(r=>r.url.endsWith('/reference')).length,1);
 const saved=JSON.parse(store.get('current').payload);assert.deepEqual(Object.keys(saved).sort(),['baseText','baseVersion','groups','overrides','versions']);assert(!store.get('current').payload.includes('PRIVATE_PATIENT'));assert(!store.get('current').payload.includes('SECRET_USER'));assert.equal(saved.groups.prices,undefined);
 const second=fullResponse();second.reference.unchanged=['urt','factors','factorMapping'];second.reference.foodMode='delta';second.state={};second.revisions.food='rev2';second.overrides=[{code:'AP0001',known:true,data:{kode_pangan:'AP0001',energi_kkal:null}}];second.reference.hashes.food=digest(second.overrides);
 requests=[];let denied=false;const page=await hybridPage({indexedDB,requests,respond:()=>denied?new Response('{"error":"No"}',{status:403}):new Response(JSON.stringify(second))});ctx=page.ctx;
 assert.equal(vm.runInContext('loaded',ctx),true);assert.equal(requests.length,1);assert.equal(requests[0].body.referenceVersions.food,'seed');assert.equal(vm.runInContext("foods.get('AP0001').energi_kkal",ctx),null);assert.equal(vm.runInContext('state.prices.length',ctx),0);
 denied=true;await vm.runInContext('autoSync()',ctx);await new Promise(r=>setTimeout(r,5));assert.equal(vm.runInContext('loaded',ctx),false);assert.equal(store.has('current'),false);assert.equal(page.nodes.nav.innerHTML,'');
});
test('corruption or unavailable IndexedDB falls back to verified server catalog; network failure locks UI and retries',async()=>{
 const {indexedDB,store}=fakeIndexedDB();store.set('current',{payload:'corrupt',hash:'bad'});let requests=[],online=true;const response=()=>{if(!online)throw Error('offline');return new Response(JSON.stringify(fullResponse()))};
 const {ctx}=await hybridPage({indexedDB,requests,respond:response});assert.equal(requests.length,2);assert.equal(vm.runInContext('loaded',ctx),true);
 online=false;await vm.runInContext('autoSync()',ctx);assert.equal(vm.runInContext('loaded',ctx),false);
 online=true;await vm.runInContext('autoSync()',ctx);assert.equal(vm.runInContext('loaded',ctx),true);
});
test('server hashes reject locally modified master even if local checksum was recomputed; full recovery',async()=>{
 let {indexedDB,store}=fakeIndexedDB(),requests=[];
 await hybridPage({indexedDB,requests,respond:()=>new Response(JSON.stringify(fullResponse()))});
 let entry=store.get('current'),cached=JSON.parse(entry.payload);
 cached.groups.urt[0].grams=999999;entry.payload=JSON.stringify(cached);entry.hash=createHash('sha256').update(entry.payload).digest('hex');store.set('current',entry);
 const unchanged=fullResponse();unchanged.state={};unchanged.reference.unchanged=['urt','factors','factorMapping'];unchanged.reference.foodMode='unchanged';
 requests=[];const {ctx}=await hybridPage({indexedDB,requests,respond:b=>new Response(JSON.stringify(b.referenceVersions.food?unchanged:fullResponse()))});
 assert.equal(vm.runInContext('loaded',ctx),true);assert.equal(requests.filter(x=>x.body?.action==='load').length,2);assert.notEqual(vm.runInContext('state.urt[0].grams',ctx),999999);
});
