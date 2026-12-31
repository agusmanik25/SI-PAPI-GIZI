// PREVIEW ONLY: synthetic account and in-memory data, never deploy.
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=existsSync(resolve('cloudflare/src/worker.js'))?resolve('cloudflare'):resolve('.');
assert.ok(existsSync(join(root,'src/worker.js')),'Run from SI-PAPI-GIZI or cloudflare');
const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));assert.equal(pkg.version,'1.4.7');
const imp=rel=>import(pathToFileURL(join(root,rel)).href);
const {makeWorker,InstalasiWriteLock}=await imp('src/worker.js');
const {executeRpc}=await imp('src/instalasi/data.js');
// Any unintended server-side external fetch is blocked. Only synthetic client is supplied.
globalThis.fetch=async()=>{throw Error('Pratinjau memblokir jaringan eksternal');};
const ENV={ASUHAN_SPREADSHEET_ID:'asuhan_test_001',TEMP_SPREADSHEET_ID:'temp_test_001',APP_TIMEZONE:'Asia/Makassar',TEMP_STORAGE_MODE:'PER_ROOM',TEMP_MASTER_HAS_HEADER:'false',PES_FROM_HISTORY:'true'};
const admin={uid:'admin-test',name:'Admin Demo',username:'admin.demo',admin:true,asuhan:true,suhu:true};
const temperature={uid:'suhu-test',name:'Suhu Demo',username:'suhu.demo',admin:false,asuhan:false,suhu:true};
const clinical={uid:'gizi-test',name:'Gizi Demo',username:'gizi.demo',admin:false,asuhan:true,suhu:false};
const header=n=>Array.from({length:n},(_,i)=>'col'+(i+1));
const room=['NO','Tanggal','Jam','Suhu','Petugas','Keterangan'];
const input={ruangan:'Melati',noRM:'000123',nutrisionis:'Demo Gizi',namaAnak:'Pasien Uji',namaOrtu:'Ortu Uji',alamat:'',jenisKelamin:'Laki - Laki',tglLahir:'2022-12-17',tglPengukuran:'2026-12-17',kategoriUsia:'balita',bb:15,tb:100,biokimia:'bio',fisikKlinis:'klinis',diagnosisGizi:['P berkaitan dengan E ditandai dengan S'],diet:'diet uji'};
const rec={ruangan:'Chiller 1',petugas:'Demo Petugas',tanggal:'2026-12-17',jam:'07:10',suhu:'-4.2',keterangan:'Catatan uji'};
const adult={...input,noRM:'000789',nama:'Pasien Dewasa Uji',tglLahir:'1990-01-01',tglMasukRS:'2026-12-16',tglAssesment:'2026-12-17',bb:60,tb:165,aktivitas:'1.375',faktorStres:'1.0',metodeBMR:'mifflin'};
const ref=(name,key)=>[name,[header(8),[key,1,2,3,4,5,6,7]]];
function cell(v){
 if(v&&typeof v==='object'&&v.effectiveValue)return v;
 if(v===''||v==null)return {};
 const x=typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v)};
 return {effectiveValue:x,userEnteredValue:x,formattedValue:String(v)};
}
class MockSheets{
 constructor(){
  const a=[['Input_0_s_d_60_Bln',[header(26)]],['Input_5_s_d_18_Thn',[header(20)]],['Input_Dewasa',[header(20)]],['Ruangan',[['Ruangan'],['Melati']]],['Nama_Nutrisionis',[['Nama'],['Demo Gizi']]],ref('BB_Umur','48Laki - Laki'),ref('TB_Umur','48Laki - Laki'),ref('BB_PB_24_s_d_60_Bln','100Laki - Laki'),ref('IMT_Umur_0_s_d_60_Bln','48Laki - Laki'),ref('IMT_Umur_5_s_d_18_thn','10 Tahun 0 Bulan Laki - Laki')];
  const t=[['Chiller 1',[room,[1,'2026-12-15','06:00',0,'Demo Petugas',''],[2,'2026-12-16','08:00','','Demo Petugas','']]],['Pencatatan_Suhu',[['Timestamp','Ruangan','Suhu (°C)','Petugas','Keterangan'],['2026-12-16 06:00','Chiller 1',-3,'Demo Petugas','']]],['List_Ruangan',[['Chiller 1']]],['Pencatat_Suhu',[['Demo Petugas']]],['RAHASIA_BUKAN_MASTER',[['jangan dibaca']]]];
  this.store=new Map([[ENV.ASUHAN_SPREADSHEET_ID,this.sheetMap(a)],[ENV.TEMP_SPREADSHEET_ID,this.sheetMap(t)]]);this.reads=[];this.writes=[];this.fail=false;
 }
 sheetMap(list){return new Map(list.map(([name,rows],i)=>[name,{properties:{title:name,sheetId:i+1,gridProperties:{rowCount:1000,columnCount:100}},rows:rows.map(r=>[...r])}]));}
 rows(module,name){return this.store.get(ENV[module]).get(name).rows;}
 async metadata(id){this.reads.push({id,meta:true});const store=this.store.get(id);if(!store)throw Error('not mapped');return {properties:{timeZone:'Asia/Makassar'},sheets:[...store.values()].map(s=>({properties:s.properties}))};}
 async readSheets(id,names,{headerOnly=false,headerRow=false,diagnosisOnly=false}={}){this.reads.push({id,names:[...names],headerOnly,headerRow,diagnosisOnly});return names.map(name=>{const s=this.store.get(id).get(name);return {properties:s.properties,data:[{startRow:0,startColumn:diagnosisOnly?17:0,rowData:(headerOnly||headerRow?s.rows.slice(0,1):s.rows).map(r=>({values:(diagnosisOnly?r.slice(17,18):r).map(cell)}))}]};});}
 async batchUpdate(id,requests){
  if(this.fail)throw Error('mock commit failure');
  this.writes.push({id,requests:structuredClone(requests)});const book=this.store.get(id);
  for(const r of requests){if(r.addSheet){const p=r.addSheet.properties;book.set(p.title,{properties:p,rows:[]});}
   if(r.appendCells){const sh=[...book.values()].find(s=>s.properties.sheetId===r.appendCells.sheetId);
    for(const row of r.appendCells.rows)sh.rows.push(row.values.map(c=>{const v=c.userEnteredValue||{};assert.ok(!Object.hasOwn(v,'formulaValue'));return v.stringValue??v.numberValue??v.boolValue??'';}));}}
  return {};
 }
}

const client=new MockSheets();
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateOffset=i=>{const d=new Date(today()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)};
const equipment=['Chiller 1','Freezer 1','Ruang Persiapan'];
const tempTables=equipment.map((name,j)=>[name,[room,...Array.from({length:90},(_,i)=>[i+1,dateOffset(-29+Math.floor(i/3)),['06:00','14:00','22:00'][i%3],j===0?Number((3.8+Math.sin(i)*1.6).toFixed(1)):j===1?Number((-19+Math.sin(i)*2.1).toFixed(1)):Number((23+Math.sin(i)*3).toFixed(1)),'Petugas Uji','Data sintetis']).filter((r,i)=>i<87||(j===0&&i===87&&r[2]<=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Makassar',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())))]]);
client.store.set(ENV.TEMP_SPREADSHEET_ID,client.sheetMap([...tempTables,['List_Ruangan',equipment.map(n=>[n])],['Pencatat_Suhu',[['Petugas Uji']]]]));
const who={uid:'admin-test',p:{name:'Admin Demo',active:true,role:'admin',accessAsuhan:true,accessSuhu:true,accessApp2:true,accessNcp:true}};
const exec=(method,args,actor,_config,opts)=>executeRpc(method,args,actor,ENV,{...opts,client,logger:{info(){}}});
await exec('hitungGiziDewasa',[{...adult,tglAssesment:today(),tglMasukRS:dateOffset(-1)}],admin,ENV,{write:true});
for(const [name,min,max] of [['Chiller 1',2,5],['Freezer 1',-22,-18],['Ruang Persiapan',20,25]]){
 const r=await exec('setTemperatureLimit',[{room:name,min,max,active:true}],admin,ENV,{write:true});assert.equal(r.success,true);
}
const mockStore=()=>{const m=new Map();const storage={get:async k=>m.get(k),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k),list:async()=>new Map(m),transaction:async f=>f(storage),setAlarm:async()=>{},getAlarm:async()=>null,deleteAlarm:async()=>{}};return storage};
const origin='https://preview.invalid';
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const binding=(factory)=>{const m=new Map();return{idFromName:n=>n,get:n=>{if(!m.has(n))m.set(n,factory(n));const o=m.get(n);return{fetch:(url,opts)=>o.fetch(new Request(url,opts))}}}};
const env={APP_ORIGIN:origin,INSTALASI_ASUHAN_SHEET_ID:ENV.ASUHAN_SPREADSHEET_ID,INSTALASI_SUHU_SHEET_ID:ENV.TEMP_SPREADSHEET_ID,SIPAPI_SHEET_ID:'monitoring_synthetic_001',INSTALASI_TIMEZONE:'Asia/Makassar',INSTALASI_TEMP_MODE:'PER_ROOM',INSTALASI_TEMP_MASTER_HEADER:'false',INSTALASI_PES_FROM_HISTORY:'true',
 ASSETS:{fetch:async request=>{const path=new URL(request.url).pathname;if(!['/index.html','/private/ncp.html','/private/status-gizi.html','/session-renew.html'].includes(path))return new Response('',{status:404});return new Response(readFileSync(join(root,'assets',path.slice(1)),'utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}})}},
 SHEETS_DB:binding(()=>({fetch:async request=>{const b=await request.json();let result;
  if(b.action==='ping')result={name:'Spreadsheet Uji (RAM)',ver:'sipapi-1.2.1',patients:[]};
  else if(['listPatients','searchPatients'].includes(b.action))result=[];
  else if(b.action==='summaryMonitoring')result={success:true,patients:2,patientsInPeriod:2,measurements:3,period:b.args[0].period,prefix:today().slice(0,b.args[0].period==='year'?4:b.args[0].period==='month'?7:10),series:[{date:today(),count:3}]};
  else return json({error:'Operasi pemantauan ini tidak tersedia di pratinjau. Tidak ada data disimpan.'},403);
  return json({ok:true,result});
 }}))
};
env.INSTALASI_WRITE_LOCK=binding(()=>new InstalasiWriteLock({storage:mockStore()},env,{execute:exec}));
const handle=makeWorker({read:async()=> 'preview-token',verify:async()=>who,sessionControl:async()=>({remember:true}),resolveActor:async uid=>({uid,username:'admin.demo'}),executeInstalasi:exec});
// Portal uses original HTML/CSS; only the sign-in module is replaced with an illustrative local profile.
// No Firebase SDK or username/password requests are made.
const portalCode=`<script>
(()=>{const g=id=>document.getElementById(id);g('loginPage').hidden=true;g('dashboard').hidden=false;g('sectionTabs').hidden=false;g('tabUsers').hidden=false;g('tabDashboard').hidden=false;g('tabDashboard').disabled=false;g('anthroMenu').hidden=false;g('userName').textContent='Admin Demo';g('role').textContent='Administrator (UJI)';g('userUnit').textContent='Instalasi Gizi – data sintetis';for(const id of ['ncpStatus','app2Status','asuhanStatus','suhuStatus'])g(id).textContent='Akses simulasi diberikan';const routes={ncpBtn:'/apps/ncp',app2Btn:'/apps/status-gizi',asuhanBtn:'/apps/instalasi?page=asuhan',suhuBtn:'/apps/instalasi?page=suhu_form',anthroAllBtn:'/apps/instalasi?page=antropometri',anthroImtBtn:'/apps/instalasi?page=antropometri&category=imt',anthroBbBtn:'/apps/instalasi?page=antropometri&category=bb',anthroTbBtn:'/apps/instalasi?page=antropometri&category=tb',anthroGiziBtn:'/apps/instalasi?page=antropometri&category=gizi',tabDashboard:'/apps/instalasi?page=home'};for(const [id,url] of Object.entries(routes)){g(id).disabled=false;g(id).onclick=()=>location.href=url;}g('tabUsers').onclick=()=>{g('appSection').hidden=true;g('adminSection').hidden=false;g('manageInstalasi').hidden=false;g('manageAnthro').hidden=false;g('adminStatus').textContent='Pratinjau saja – pengguna Firebase tidak dimuat.'};g('tabApps').onclick=()=>{g('appSection').hidden=false;g('adminSection').hidden=true};g('logout').onclick=()=>location.href='/login-preview';})();
</script>`;
const marker='<div class="sipapi-test-warning" style="background:#fff1c9;color:#503500;text-align:center;padding:9px;border-bottom:1px solid #a07118;font:bold 12px system-ui">PRATINJAU LOKAL v1.4.7 — DATA SINTETIS — BUKAN PRODUKSI</div>';
const mark=html=>html.replace(/<body\b[^>]*>/i,x=>x+marker);
const portal=()=>readFileSync(join(root,'assets/index.html'),'utf8').replace(/<script type="module">[\s\S]*?<\/script>/g,'');
const safeCsp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const htmlResponse=html=>new Response(mark(html),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':safeCsp}});
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin);
  let out;
  if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html'))out=htmlResponse(portal().replace('</body>',portalCode+'</body>'));
  else if(req.method==='GET'&&url.pathname==='/login-preview')out=htmlResponse(portal().replace('</body>','<p style="text-align:center"><a href="/">Kembali ke akun uji</a> — login asli tidak dijalankan.</p></body>'));
  else if(url.pathname==='/session-renew')out=new Response('<!doctype html><script>addEventListener("message",e=>{if(e.origin===location.origin&&e.data?.type==="sipapi-renew")parent.postMessage({type:"sipapi-renew-result",requestId:e.data.requestId,ok:true},location.origin)});parent.postMessage({type:"sipapi-renew-ready"},location.origin)</script>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'self'"}});
  else if(['/api/logout','/api/session'].includes(url.pathname)&&req.method==='POST')out=json({ok:true,uid:who.uid});
  else{
   const headers=new Headers(req.headers);if(req.method==='POST')headers.set('origin',origin);
   const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>262144)throw Error('body too large');chunks.push(chunk);}
   out=await handle(new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),env);
   if(out.headers.get('Content-Type')?.includes('text/html')){
    const h=new Headers(out.headers);const csp=h.get('Content-Security-Policy');if(csp)h.set('Content-Security-Policy',csp.replace(/ https:\/\/fonts\.googleapis\.com| https:\/\/fonts\.gstatic\.com/g,''));
    out=new Response(mark(await out.text()),{status:out.status,headers:h});
   }
  }
  res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
 }catch(e){console.error('Preview only:',e.message);res.writeHead(500,{'Content-Type':'text/plain'});res.end('Kesalahan pratinjau lokal. Tidak ada data produksi yang digunakan.');}
});
server.listen(Number(process.env.PORT||8787),'0.0.0.0',()=>console.log('PRATINJAU LOKAL siap pada port '+(process.env.PORT||8787)+' – gunakan port Private; Ctrl+C untuk berhenti'));
