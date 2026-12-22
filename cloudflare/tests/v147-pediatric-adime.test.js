import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {makeWorker,InstalasiWriteLock} from '../src/worker.js';
import {pediatricAdimeEnabled} from '../src/pediatric-adime.js';
import {childAnthro} from '../src/pediatric-anthro.js';
import * as ped from '../src/pediatric-preview.js';
import * as macro from '../src/instalasi/macronutrients.js';
import {renderPage} from '../src/instalasi/ui.js';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const origin='https://si-papi-gizi-staging.agusmanik25.workers.dev';
const env={APP_ORIGIN:origin,FIREBASE_PROJECT_ID:'si-papi-gizi-staging',PEDIATRIC_ADIME_ENABLED:'true',CMS_FOUNDATION_ENABLED:'true'};
test('stage-only gate and genuine verified profile are required at Worker and private write lock',async()=>{
 let p={active:true,role:'user',name:'Synthetic',accessAsuhan:true};let sent=[],calls=[];
 const worker=makeWorker({read:async()=> 'test',verify:async()=>({uid:'synthetic',p}),sessionControl:async()=>({}),resolveActor:async uid=>({uid,username:'test.user'}),executeInstalasi:async(method,args,actor,c,opts)=>{calls.push({method,actor,c,opts});return {success:true};}});
 const bindings={INSTALASI_WRITE_LOCK:{idFromName:n=>n,get:()=>({fetch:async(url,opts)=>{sent.push(JSON.parse(opts.body));return Response.json({result:{success:true}});}})}};
 const call=(m,args=[],e=env)=>worker(new Request(origin+'/api/instalasi/rpc/'+m,{method:'POST',headers:{'Origin':origin,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify({args})}),{...e,...bindings});
 assert.ok(pediatricAdimeEnabled(env));
 assert.equal((await call('getRiwayatTerpadu')).status,200);assert.equal(calls[0].c.PEDIATRIC_ADIME_ENABLED,'true');
 assert.equal((await call('saveAsuhanPediatrik',[{nutrisionis:'forged'}])).status,200);assert.equal(sent[0].actor.name,'Synthetic');assert.equal(sent[0].actor.username,'test.user');
 assert.equal((await call('saveAsuhanPediatrik',[{}],{...env,PEDIATRIC_ADIME_ENABLED:'false'})).status,404);
 assert.equal(sent.length,1);
 p={...p,readOnlyAsuhan:true};assert.equal((await call('saveAsuhanPediatrik',[{}])).status,403);
 p={...p,accessAsuhan:false,accessSuhu:true,role:'admin'};assert.equal((await call('getRiwayatTerpadu')).status,403);
 p={...p,accessAsuhan:true,active:false};assert.equal((await call('getRiwayatTerpadu')).status,403);
 const actor={uid:'synthetic',name:'Synthetic',username:'test.user',admin:false,asuhan:true,suhu:false};
 const lock=enable=>new InstalasiWriteLock({storage:{}},{...env,PEDIATRIC_ADIME_ENABLED:enable},{execute:async()=>({success:true})});
 const write=(l,a=actor)=>l.fetch(new Request('https://internal.invalid/instalasi-write',{method:'POST',body:JSON.stringify({method:'saveAsuhanPediatrik',args:[{}],actor:a})}));
 assert.equal((await write(lock('false'))).status,404);assert.equal((await write(lock('true'),{...actor,readOnlyAsuhan:true})).status,403);assert.equal((await write(lock('true'))).status,200);
});
test('server rendered flag and menu label respect opt-in; protected scripts parse and legacy adult is default',()=>{
 const a={uid:'x',name:'Test',asuhan:true,suhu:false};
 const h=renderPage('asuhan',{...a,pediatricAdime:true},'n');assert.match(h,/name="sipapi-pediatric-adime" content="true"/);assert.match(h,/<h1 class="h3 fw-bold">Asuhan Gizi<\/h1>/);assert.match(h,/Form Asesmen Gizi/);
 for(const m of h.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce=/);new Script(m[2]);}
 const old=renderPage('asuhan',a,'n');assert.match(old,/name="sipapi-pediatric-adime" content="false"/);assert.match(old,/Asuhan Gizi Dewasa<\/h1>/);
});
test('ADIME actual stored child renderer displays original notes and targets without recomputation; preview distinguished',()=>{
 const s=source('web/instalasi/IndexAsuhan.html');const body=s.slice(s.indexOf('  function splitStoredAdultCarePlan('),s.indexOf("  E('printAdult').addEventListener"));
 function node(){return {children:[],textContent:'',dataset:{},classList:{add(){}},replaceChildren(){this.children=[];},append(n){this.children.push(n);},insertRow(){const n=node();this.children.push(n);return n;}};}
 const ctx={document:{createElement:node},estimateFields:()=>[],showPrintPreview:()=>{}};
 runInNewContext(body,ctx);
 const r={kelompok:'anak',nama:'UJI ANAK',tglAssesment:'2026-12-17',noRM:'000012',jk:'Perempuan',usia:8,usiaBulan:99,usiaHari:3020,bb:24,tb:110,measure:'TB',statusGizi:'Contoh',statusSource:'Acuan manual',biokimia:'Uji bio',fisikKlinis:'uji fisik',diagnosisGizi:'uji PES',nutrisionis:'Pencatat Uji',diet:'Diet UAT | Indikator, target, jadwal monitoring dan evaluasi: pemantauan uji',pediatricEstimate:{method:'schofield-wh',bmr:123.456,target:null,protein:1,fat:2,carb:3,total:34,delta:null,basis:'Catatan uji'}};
 const el=node(),flatten=n=>[n.textContent,...n.children.flatMap(flatten)].join('|');
 ctx.renderUnifiedAdime(el,r,null,'stored');const t=flatten(el);
 for(const v of ['Asuhan Gizi Anak','Tersimpan di staging','000012','123.456','pemantauan uji','Acuan manual','Diet UAT','uji PES','Makronutrien manual'])assert.ok(t.includes(v),v);
 assert.doesNotMatch(t,/Kategori IMT \(Kemenkes|BBI/);
 ctx.renderUnifiedAdime(el,r,null,'preview');assert.match(flatten(el),/Pratinjau, belum disimpan/);
});
test('age switch enables child only in exact gated page; adult controls restored at age 18',()=>{
 const s=source('web/instalasi/PediatricADIME.html').split('<script>')[1].split('</script>')[0],nodes=new Map(),classes=new Set();
 function el(id){if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,required:true,disabled:false,textContent:'',replaceChildren(){},append(){},querySelectorAll:()=>[],classList:{contains:k=>classes.has(k),toggle(k,v){v?classes.add(k):classes.delete(k)}}});return nodes.get(id);}
 const window={SIPAPI_PEDIATRIC:ped,SIPAPI_CHILD_ANTHRO:{childAnthro},SIPAPI_MACRO:macro},meta={content:'true'},document={createElement:()=>({append(){}}),getElementById:el,querySelector:q=>q.startsWith('meta')?meta:el('adult-anthro-preview'),querySelectorAll:()=>[],addEventListener(){}};
 runInNewContext(s,{window,document,location:{hostname:'si-papi-gizi-staging.agusmanik25.workers.dev'}});
 el('tglLahirDewasa').value='2008-12-18';el('tglAssesment').value='2026-12-17';assert.equal(window.sipapiRefreshPediatricAdime(),true);
 assert.equal(el('pediatricAdimePreview').hidden,false);assert.equal(el('adultEnergyOriginal').hidden,true);assert.equal(el('metodeBMR').required,false);assert.equal(el('adult-anthro-preview').hidden,true);
 assert.doesNotMatch(source('web/instalasi/PediatricADIME.html'),/id="pediatricUAT"/);el('pediatricAdimeMethod').value='manual';el('pediatricMeasure').value='TB';assert.equal(window.sipapiChildPayload().pediatric.uat,true);
 el('bbDewasa').value='20';el('pediatricEnergyMode').value='perkg';el('pediatricEnergyFactor').value='10';el('pediatricAdimeProtein').value='20';el('pediatricProteinUnit').value='persen';el('pediatricAdimeFat').value='60';el('pediatricFatUnit').value='kkal';el('pediatricAutoCarb').checked=true;
 assert.equal(window.sipapiRefreshPediatricAdime(),true);assert.equal(el('pediatricAdimeTarget').value,'200');assert.match(el('pediatricCarbGrams').textContent,/25 g/);
 const payload=window.sipapiChildPayload().pediatric;assert.equal(payload.uat,true);assert.equal(payload.energyPerKg,'10');assert.equal(payload.target,'');assert.equal(payload.macroConfig.balance,'carb');
 el('tglAssesment').value='2026-12-18';assert.equal(window.sipapiRefreshPediatricAdime(),false);assert.equal(el('adultEnergyOriginal').hidden,false);assert.equal(el('metodeBMR').required,true);assert.equal(el('pediatricEnergyMode').value,'manual');assert.equal(el('pediatricAdimeProtein').value,'');assert.throws(()=>window.sipapiChildPayload(),/belum aktif/);
 meta.content='false';el('tglAssesment').value='2026-12-17';assert.equal(window.sipapiChildMode(),false);
});
