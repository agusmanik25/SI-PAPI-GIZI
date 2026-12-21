import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {draftRequest} from '../src/instalasi/extended.js';
const adult=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const neo=readFileSync(new URL('../assets/private/status-gizi.html',import.meta.url),'utf8');
const js=(src,start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const a=vm.createContext({});vm.runInContext(js(adult,'function splitStoredAdultCarePlan','function adultReport'),a);
const g=vm.createContext({});vm.runInContext(js(neo,'function matchesGrowthIdentity','function previewGrowthPrint'),g);
const plain=x=>JSON.parse(JSON.stringify(x));
test('historical ADIME recognizes exact ordered application labels without losing original text',()=>{
 const raw='UAT fiktif | Tujuan dan target intervensi: Target uji | Bentuk, rute, jadwal dan frekuensi pemberian diet: Bentuk: Makanan Biasa | Edukasi / konseling dan koordinasi pelayanan: Uji edukasi | Indikator, target, jadwal monitoring dan evaluasi: Antropometri – Parameter: BB | Evaluasi asuhan sebelumnya / tindak lanjut: Uji lanjut';
 assert.deepEqual(plain(a.splitStoredAdultCarePlan(raw)),{dietDewasa:'UAT fiktif',pagtGoals:'Target uji',pagtRoute:'Bentuk: Makanan Biasa',pagtEducation:'Uji edukasi',pagtMonitoring:'Antropometri – Parameter: BB',pagtFollow:'Uji lanjut'});
 assert.equal(a.splitStoredAdultCarePlan('Indikator, target, jadwal monitoring dan evaluasi: 0').pagtMonitoring,'0');
});
test('ambiguous historical free text, literal separator, duplicate/reordered tags remain unchanged',()=>{
 for(const raw of ['-','Diet bebas','Diet | catatan literal | Indikator, target, jadwal monitoring dan evaluasi: Uji','Indikator, target, jadwal monitoring dan evaluasi: Uji | Tujuan dan target intervensi: Uji','Tujuan dan target intervensi: A | Tujuan dan target intervensi: B','Tujuan dan target intervensi: ','Diet : Indikator, target, jadwal monitoring dan evaluasi: Uji']) assert.equal(a.splitStoredAdultCarePlan(raw),null,raw);
});
const f={rm:'UAT-N',bk:'',nm:'Fiktif',dob:'2026-11-01',sex:'M',gw:'34',gd:'0',dt:'2026-12-20',bw0:'2100',l0:'44',h0:'31',bw1:'3400',l1:'51',h1:'35'};
const hist=[{d:'2026-12-13',w:3100,l:49,h:34}],rec={patient:'original_profile',measurements:{'2026-12-13':'actual_recorder'}};
const row=(d,w,l,h,recordSource,birth=false)=>({d,m:{w,l,h},recordSource,birth});
test('current and birth measurements match the saved profile; actual logged recorder remains distinct',()=>{
 assert.equal(g.matchesGrowthIdentity(f,{...f}),true);
 assert.equal(g.growthPrintRecord(row(f.dt,3400,51,35,'profile'),true,f,hist,rec).status,'Tersimpan · profil pasien');
 assert.equal(g.growthPrintRecord(row(f.dt,3400,51,35,'profile'),true,f,hist,rec).author,'Tidak tercatat terpisah');
 assert.equal(g.growthPrintRecord(row(f.dob,2100,44,31,null,true),true,f,hist,rec).status,'Tersimpan · profil lahir');
 assert.equal(g.growthPrintRecord(row('2026-12-13',3100,49,34,'log'),true,f,hist,rec).author,'actual_recorder');
});
test('changed date/measurement, prior profile, unsaved log and mismatched identity never show stored status',()=>{
 for(const r of [row(f.dt,3401,51,35,'profile'),row('2026-12-19',3400,51,35,'profile'),row(f.dt,3400,51,35,'log'),row('2026-12-13',3101,49,34,'log'),row(f.dob,2200,44,31,null,true)])assert.equal(g.growthPrintRecord(r,true,f,hist,rec).status,'Belum tersimpan');
 assert.equal(g.matchesGrowthIdentity(f,{...f,rm:'OTHER'}),false);
 assert.equal(g.growthPrintRecord(row(f.dt,3400,51,35,'profile'),false,f,hist,rec).status,'Belum tersimpan');
 assert.equal(g.growthPrintRecord(row('2026-12-13',3100,49,34,'log'),true,f,hist,{}).author,'Tidak tercatat');
});
test('synthetic draft lifecycle uses optimistic versions and account isolation with no final assessment write',async()=>{
 const m=new Map(),s={get:async k=>m.get(k),put:async(k,v)=>m.set(k,v),delete:async k=>m.delete(k),setAlarm:async()=>{},deleteAlarm:async()=>{}};
 const uid='qa-fiktif',now=Date.now(),draft={fields:{noRMDewasa:'UAT-DRAFT',namaDewasa:'Fiktif'},diagnoses:[]};
 assert.equal((await draftRequest(s,{uid,action:'get'},now)).draft,null);
 const saved=await draftRequest(s,{uid,action:'save',expectedVersion:'',draft},now);
 assert.equal((await draftRequest(s,{uid,action:'get'},now)).draft.fields.noRMDewasa,'UAT-DRAFT');
 await assert.rejects(draftRequest(s,{uid:'other',action:'get'},now),{status:403});
 await assert.rejects(draftRequest(s,{uid,action:'delete',expectedVersion:'wrong'},now),{status:409});
 await draftRequest(s,{uid,action:'delete',expectedVersion:saved.version},now);
 assert.equal((await draftRequest(s,{uid,action:'get'},now)).draft,null);
});
