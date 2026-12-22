import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {pediatricAge,schofield,pediatricMethods,pediatricNutrition} from '../src/pediatric-preview.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,String(a)+' != '+String(b));
const term={sex:'M',kg:12,cm:85,months:24,days:730,years:2,ga:280,pma:1010,route:'EN',healthy:true,birthGrams:3200};
const pre={...term,kg:1.5,cm:43,months:0,days:10,years:10/365.2425,ga:210,pma:220,birthGrams:1300,healthy:false};
test('Schofield age boundaries, 6 weight and 6 weight-height formulas',()=>{
 const cases=[['M',24,12,85,683.744,674.194],['F',24,12,85,668.704,651.244],['M',36,15,100,844.89,839.05],['F',36,15,100,790.625,787.535],['M',120,35,140,1277.21,1276.33],['F',120,35,140,1161.04,1143.775]];
 for(const [sex,months,kg,cm,w,wh] of cases){const c={sex,months,kg,cm,days:Math.floor(months*30.44)};near(schofield(c,'schofield-w'),w);near(schofield(c,'schofield-wh'),wh);}
});
test('Age uses calendar boundaries, rejects bad dates; Schofield no neonatal, adult or missing height fallback',()=>{
 assert.equal(pediatricAge('2023-12-21','2026-12-21').months,36);
 assert.equal(pediatricAge('2023-12-21','2026-12-20').months,35);
 assert.equal(pediatricAge('2008-12-21','2026-12-21').months,216);
 assert.equal(pediatricAge('2026-02-30','2026-03-03'),null);
 for(const bad of [{...term,months:216},{...term,days:27},{...term,sex:''},{...term,kg:0}])assert.throws(()=>schofield(bad,'schofield-w'));
 assert.throws(()=>schofield({...term,cm:0},'schofield-wh'));assert.ok(schofield({...term,cm:null},'schofield-w')>0);
});
test('ESPGHAN reference arithmetic, preterm/route/scope and explicit fictional scenario confirmation',()=>{
 assert.deepEqual(pediatricMethods(pre).map(x=>x[0]),['espghan','manual']);
 assert.throws(()=>pediatricNutrition(pre,'espghan'));
 const r=pediatricNutrition(pre,'espghan',{confirm:true}).rows;assert.deepEqual(r.map(x=>x.value),[[172.5,210],[5.25,6],[7.199999999999999,12.149999999999999],[16.5,22.5],[225,270]]);
 assert.throws(()=>pediatricNutrition({...pre,birthGrams:1800},'espghan',{confirm:true}));
 assert.throws(()=>pediatricNutrition({...pre,route:'PN'},'espghan',{confirm:true}));
});
test('NICE PN term/preterm phases, no fluid inference, no mixed route or unsupported phase',()=>{
 const p={...pre,days:1,route:'PN'};const opts={confirm:true,phase:'start'};
 const a=pediatricNutrition(p,'nice',opts).rows;assert.deepEqual(a[0].value,[60,90]);assert.deepEqual(a[1].value,[2.25,3]);assert.equal(a[4].value,null);
 const t={...p,ga:280,kg:3};assert.deepEqual(pediatricNutrition(t,'nice',opts).rows[1].value,[3,6]);
 assert.deepEqual(pediatricNutrition(t,'nice',{confirm:true,phase:'maintenance'}).rows[1].value,[7.5,9]);
 assert.throws(()=>pediatricNutrition({...p,days:4},'nice',opts));assert.throws(()=>pediatricNutrition({...p,days:28},'nice',opts));
 assert.throws(()=>pediatricNutrition(p,'nice',{confirm:true}));
});
test('FAO age-sex rates, AKG unchanged population values; no inference from unknown',()=>{
 near(pediatricNutrition(term,'fao').rows[0].value,1003.2);
 near(pediatricNutrition({...term,sex:'F',months:5,days:160,kg:6},'fao').rows[0].value,486);
 assert.deepEqual(pediatricNutrition(term,'akg').rows.map(x=>x.value),[1350,20,45,215,1150]);
 assert.deepEqual(pediatricNutrition({...term,months:48,days:1461},'akg').rows.map(x=>x.value),[1400,25,50,220,1450]);
 assert.throws(()=>pediatricNutrition({...term,healthy:false},'akg'));assert.throws(()=>pediatricNutrition(pre,'fao'));
});
test('DRI 2023 includes growth, exact source units and explicit PAL, not adult factors',()=>{
 near(pediatricNutrition(term,'dri').rows[0].value,996.97);
 const t={...term,months:48,years:4,days:1461,kg:16,cm:103};assert.throws(()=>pediatricNutrition(t,'dri'));
 near(pediatricNutrition(t,'dri',{pal:0}).rows[0].value,1132.64);
 near(pediatricNutrition({...t,sex:'F'},'dri',{pal:0}).rows[0].value,1123.0);
 assert.throws(()=>pediatricNutrition({...term,cm:0},'dri'));
});
test('manual arithmetic preserves missing, no fabricated defaults',()=>{
 assert.deepEqual(pediatricNutrition(pre,'manual',{manual:[100,null,4,null,150]}).rows.map(x=>x.value),[150,null,6,null,225]);
 assert.throws(()=>pediatricNutrition(pre,'manual',{manual:[0,null,-1]}));
});
const html=read('assets/private/status-gizi.html');
function harness(settings={}){
 const fields=['rm','bk','nm','sex','dob','gw','gd','dt','route','bw0','bw1','l0','l1','h0','h1','pnw','gain','td'];
 const nodes=Object.fromEntries([...fields,'ls','growthPatientDetails','ld','lw','ll','lh','addGrowthMeasurement','savePatientBtn'].map(k=>[k,{value:'',disabled:false,textContent:''}]));
 Object.assign(nodes.rm,{value:'FAKE'});Object.assign(nodes.nm,{value:'UJI'});nodes.lw.value='4000';
 const ctx=vm.createContext({$:id=>nodes[id],PF:fields,monitoringReadOnly:!!settings.readOnly,saving:false,loading:false,growthLogUncertain:false,cur:settings.new?'':'FAKE|',version:settings.new?'':'old',log:[],savedGrowthForm:Object.fromEntries(fields.map(k=>[k,nodes[k].value])),savedGrowthLog:[],recordedGrowth:{},navigator:{onLine:settings.online!==false},keyOf:o=>o.rm+'|'+o.bk,ptData:()=>Object.fromEntries(fields.map(k=>[k,nodes[k].value])),calc:()=>{},srv:(name,args,ok,fail)=>{calls.push({name,args,ok,fail});},confirm:()=>settings.confirm!==false,growthContext:()=>({}),currentGrowthForm:()=>({}),growthToday:()=>'2026-12-21',growthMeasures:raw=>({w:Number(raw.w),l:0,h:0})}); const calls=[];
 const a=html.slice(html.indexOf('function growthLogStatus('),html.indexOf("const APP_VER="));
 const b=html.slice(html.indexOf('function addLog()'),html.indexOf('// Birth is a separate event.'));
 vm.runInContext(a+'\n'+b,ctx);nodes.ld.value='2026-12-20';
 return {ctx,calls,nodes};
}
test('automatic measurement save waits for verified response, preserves inputs during write and blocks double click',()=>{
 const {ctx,calls,nodes}=harness();ctx.addLog();assert.equal(calls.length,1);assert.equal(calls[0].name,'savePatient');assert.equal(calls[0].args[2],'old');assert.equal(ctx.log.length,0);assert.equal(nodes.lw.value,'4000');ctx.addLog();assert.equal(calls.length,1);
 calls[0].ok({status:'ok',rm:'FAKE',bk:'',version:'next',measurementCount:1,recorder:{patient:'UJI'}});assert.equal(ctx.log.length,1);assert.equal(ctx.version,'next');assert.equal(nodes.lw.value,'');assert.match(nodes.ls.textContent,/berhasil disimpan/);
});
test('loss/conflict leaves draft intact and prevents retry; deletion waits for response and confirmation',()=>{
 const {ctx,calls,nodes}=harness();ctx.addLog();calls[0].fail(Error('Konflik versi'));assert.equal(ctx.log.length,0);assert.equal(nodes.lw.value,'4000');ctx.addLog();assert.equal(calls.length,1);assert.match(nodes.ls.textContent,/Muat ulang/);
 const h=harness();h.ctx.log=[{d:'2026-12-20',w:4000,l:0,h:0}];h.ctx.savedGrowthLog=[...h.ctx.log];h.ctx.delLog(0);assert.equal(h.ctx.log.length,1);assert.equal(h.calls[0].args[1].length,0);h.calls[0].ok({status:'ok',rm:'FAKE',bk:'',version:'v2',measurementCount:0});assert.equal(h.ctx.log.length,0);
 const c=harness({confirm:false});c.ctx.log=[{d:'2026-12-20',w:4000,l:0,h:0}];c.ctx.savedGrowthLog=[...c.ctx.log];c.ctx.delLog(0);assert.equal(c.calls.length,0);
});
test('autosave rejects new, dirty, read-only and offline patient before RPC',()=>{
 for(const config of [{new:true},{readOnly:true},{online:false}]){const h=harness(config);h.ctx.addLog();assert.equal(h.calls.length,0);}
 const h=harness();h.nodes.nm.value='EDIT';h.ctx.addLog();assert.equal(h.calls.length,0);
});
test('compact route presentation, one tab active, protected calculators separate and no new persistence',()=>{
 assert.match(read('web/instalasi/Anthropometry.html'),/repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(read('web/instalasi/Landing.html'),/<!--ROLE:asuhan--><a class="btn" href="\/apps\/instalasi\?page=antropometri">Kalkulator Antropometri/);
 assert.equal((html.match(/data-growth-chart="\w+"/g)||[]).length,3);
 assert.match(html,/id="growthChart-who6" hidden/);assert.match(html,/id="growthChart-who60" hidden/);
 for(const p of ['PediatricADIME','PediatricMonitoring']){const s=read('web/instalasi/'+p+'.html');assert.match(s,/si-papi-gizi-staging\.agusmanik25\.workers\.dev/);assert.doesNotMatch(s,/fetch\(|localStorage|sessionStorage|indexedDB|data-pagt-draft/);}
});
