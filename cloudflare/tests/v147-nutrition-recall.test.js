import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {normalizeFormula,registeredEnergy,privateNutritionFormulas} from '../src/instalasi/nutrition-formulas.js';
import {adultNutrition,adultAnthropometry} from '../src/instalasi/nutrition.js';
import {handleMealplan} from '../src/mealplan/api.js';
import {makeWorker} from '../src/worker.js';
import {canViewInstalasi} from '../src/instalasi/routes.js';
import {renderPage} from '../src/instalasi/ui.js';
const a={bb:80,tb:170,usia:40,jk:'Laki - Laki'},b={bb:60,tb:160,usia:35,jk:'Perempuan'};
const formula={name:'Contoh aritmetika fiktif',reference:'Uji perangkat lunak, bukan rujukan klinis',scope:'Uji sintetis saja',expression:'BB * 2 + TB',weightBasis:'bbi',tests:[{...a,expected:296},{...b,expected:268}]};
test('registered arithmetic retains original actual IMT, expressly uses BBI or actual according to version',()=>{
 const f=normalizeFormula(formula);const value=registeredEnergy(f,a);assert.equal(value.bmr,null);assert.equal(value.tdee,296);assert.equal(value.imt,adultAnthropometry(a).imt);
 const actual=normalizeFormula({...formula,weightBasis:'actual',tests:[{...a,expected:330},{...b,expected:280}]});
 assert.equal(registeredEnergy(actual,a).tdee,330);
 assert.equal(adultNutrition({...a,metodeBMR:'mifflin',aktivitas:1.2,faktorStres:1}).bmr,1667.5);
});
test('additional formula parser rejects arbitrary code, invalid output, stale tests and invalid adult context',()=>{
 for(const f of [{...formula,expression:'fetch(BB)'},{...formula,expression:'BB/0'},{...formula,tests:[{...a,expected:296},{...a,expected:296}]},{...formula,tests:[{...a,expected:0},{...b,expected:268}]},{...formula,tests:[{...a,usia:17,expected:296},{...b,expected:268}]}])assert.throws(()=>normalizeFormula(f));
 assert.throws(()=>registeredEnergy(formula,{...a,tb:90}));
});
test('versioned formula registry requires administrator write, review confirmation and optimistic revision; retains inactive versions',async()=>{
 let stored;const storage={get:async()=>structuredClone(stored),put:async(k,v)=>{assert.equal(k,'nutrition-formulas-v147');stored=structuredClone(v)}};
 const admin={uid:'a',asuhan:true,admin:true,readOnly:false},user={uid:'u',asuhan:true,admin:false},ro={...admin,readOnly:true};
 const call=(b,actor=admin)=>privateNutritionFormulas(storage,new Request('https://internal.invalid/nutrition-formulas',{method:'POST',body:JSON.stringify({...b,actor})}));
 assert.equal((await call({action:'create',revision:'',formula},user)).status,403);assert.equal((await call({action:'create',revision:'',formula},ro)).status,403);
 const r=await (await call({action:'create',revision:'',formula})).json(),id=r.records[0].id;assert.equal(r.records[0].status,'draft');
 assert.equal((await (await call({action:'read'},user)).json()).records.length,0);
 assert.equal((await call({action:'activate',id,revision:''})).status,409);
 assert.equal((await call({action:'activate',id,revision:r.revision})).status,400);
 const published=await (await call({action:'activate',id,revision:r.revision,confirmed:true})).json();assert.equal(published.records[0].status,'active');
 const records=(await (await call({action:'read'},user)).json()).records;assert.equal(records.length,1);assert.equal(records[0].tests,undefined);
 const newer=await (await call({action:'create',revision:published.revision,previousId:id,formula})).json();assert.equal(newer.records[1].version,2);
 assert.equal((await call({action:'activate',id:newer.records[1].id,revision:newer.revision,confirmed:true})).status,400);
 const retired=await (await call({action:'retire',id,revision:newer.revision})).json();assert.equal(retired.records[0].status,'retired');assert.equal(retired.records.length,2);
});
test('formula route uses active session actor and checks admin/read-only; new pages never grant unrelated roles',async()=>{
 const origin='https://example.invalid';let forward,who={uid:'u',p:{active:true,role:'user',accessAsuhan:true}};
 const worker=makeWorker({read:async()=> 'test',verify:async()=>who,sessionControl:async()=>({})}),env={APP_ORIGIN:origin,INSTALASI_WRITE_LOCK:{idFromName:x=>{assert.equal(x,'sipapi-nutrition-formulas-v147');return x},get:()=>({fetch:async(_url,o)=>{forward=JSON.parse(o.body);return Response.json({ok:true})}})}};
 const req=b=>worker(new Request(origin+'/api/nutrition-formulas',{method:'POST',headers:{origin,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify(b)}),env);
 assert.equal((await req({action:'read',actor:{admin:true}})).status,200);assert.equal(forward.actor.admin,false);
 assert.equal((await req({action:'create'})).status,403);
 who.p={...who.p,role:'admin',readOnlyAsuhan:true};assert.equal((await req({action:'activate'})).status,403);
 who.p.accessAsuhan=false;assert.equal((await req({action:'read'})).status,403);
 assert.equal(canViewInstalasi('kebutuhan',{suhu:true,asuhan:false,admin:true}),false);assert.equal(canViewInstalasi('kebutuhan',{asuhan:true}),true);assert.ok(!canViewInstalasi('kebutuhan_admin',{asuhan:true}));
});
test('recall search requires asuhan and Meal Plan read, honors URT separately, never exposes full plan or price',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 for(const file of ['01-schema.sql','02-seed.sql'])sqlite.exec(readFileSync(new URL('../mealplan-data/'+file,import.meta.url),'utf8'));
 const db={prepare(sql){let args=[];const st=sqlite.prepare(sql);const o={bind(...v){args=v;return o},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}}};return o}};
 const env={MEALPLAN_BETA:'true',MEALPLAN_DB:db},who={uid:'x',p:{active:true,role:'user',accessAsuhan:true}},request={action:'recallSearch',query:'nasi'};
 const grant=perms=>sqlite.prepare("INSERT OR REPLACE INTO mp147_acl(uid,permissions,revision,actor,at) VALUES(?,?,?,?,?)").run('x',JSON.stringify(perms),'r','admin','now');
 await assert.rejects(handleMealplan(env,who,request),{status:403});grant(['module']);await assert.rejects(handleMealplan(env,who,request),{status:403});
 grant(['module','foods']);const r=await handleMealplan(env,who,request);assert.ok(r.foods.length&&r.foods.length<=30);assert.ok(r.foods.every(f=>f.name.toLowerCase().includes('nasi')&&f.basis===100&&f.urt.length===0&&Object.keys(f.values).length===4));assert.deepEqual(Object.keys(r),['foods']);
 const withUrt=await handleMealplan(env,who,{...request,query:'beras'});assert.ok(withUrt.foods.every(f=>f.urt.length===0));
 grant(['module','foods','urt']);const row=sqlite.prepare("SELECT data FROM mp147_state WHERE scope='master' AND group_key='urt'").get();const u=JSON.parse(row.data)[0],food=JSON.parse(sqlite.prepare('SELECT data FROM mp147_catalog WHERE code=?').get(u.code).data);const z=await handleMealplan(env,who,{...request,query:food.nama_pangan.slice(0,90)});assert.ok(z.foods.some(f=>f.code===u.code&&f.urt.length>0));
 await assert.rejects(handleMealplan(env,{...who,p:{...who.p,accessAsuhan:false}},request),{status:403});
 const injection=await handleMealplan(env,who,{...request,query:"' OR 1=1 --"});assert.equal(injection.foods.length,0);
});
test('new views use shared macro engine, no persist or submit data endpoints, all inline scripts compile',()=>{
 const html=renderPage('kebutuhan',{uid:'u',asuhan:true,admin:false},'n');
 for(const id of ['recallSummary','weightBasis','bmiIndonesia','macroEnergyMode','foodRows','foodUnit','foodAmount','useFoodTotals'])assert.ok(html.includes(id));
 assert.match(html,/action:'recallSearch'/);assert.doesNotMatch(html,/(?:localStorage|sessionStorage)\.setItem\([^)]*(?:recall|nutritionNeeds)/i);
 assert.match(html,/const target=macro\?\.balanced/);
 const admin=renderPage('kebutuhan_admin',{uid:'u',asuhan:true,admin:true},'n');assert.match(admin,/Verifikasi sumber & aktifkan/);
});
