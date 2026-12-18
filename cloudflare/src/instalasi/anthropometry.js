import {AppError} from './errors.js';
export const ANTHRO_SHEET='SI_PAPI_ANTRO_METODE';
const HEAD=['ID Metode','Versi','Aksi','Waktu UTC','UID','Username','Definisi JSON','Alasan'];
const MAX_DEF=45000, MAX_TABLE_ROWS=400;
const own=(o,k)=>Object.hasOwn(o,k);
const fail=(m,status=400)=>{throw new AppError(m,status);};
const check=(ok,m)=>{if(!ok)fail(m);};
const number=(x,m)=>{check(typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e15,m);return x;};
const str=(x,n,m,optional=false)=>{check(typeof x==='string'&&x.length<=n&&(optional||x.trim().length>0)&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(x),m);return x.trim();};
const cellStr=(x,n,m,optional=false)=>{const v=str(x,n,m,optional);check(!/[|\t\r\n]/.test(v),'Kolom editor tidak boleh memuat karakter pemisah |, tab, atau baris baru.');return v;};
const id=(x,m='ID tidak valid.')=>{check(typeof x==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x),m);return x;};
const arr=(x,n,m,min=0)=>{check(Array.isArray(x)&&x.length>=min&&x.length<=n,m);return x;};
const object=(x,m)=>{check(x&&typeof x==='object'&&!Array.isArray(x),m);return x;};
const unique=(x,m)=>{check(new Set(x).size===x.length,m);};
const admin=a=>{if(a?.admin!==true||a?.asuhan!==true||!a.uid)fail('Akses administrator Asuhan Gizi diperlukan.',403);};
const clinical=a=>{if(a?.asuhan!==true||!a.uid)fail('Akses Asuhan Gizi diperlukan.',403);};
const nmap=()=>Object.create(null);
const conditions=Object.freeze({ifeq:(a,b)=>a===b,ifne:(a,b)=>a!==b,iflt:(a,b)=>a<b,ifle:(a,b)=>a<=b,ifgt:(a,b)=>a>b,ifge:(a,b)=>a>=b});
const funcs=Object.freeze({sqrt:[1,1,Math.sqrt],abs:[1,1,Math.abs],ln:[1,1,Math.log],log10:[1,1,Math.log10],exp:[1,1,Math.exp],pow:[2,2,Math.pow],min:[1,8,Math.min],max:[1,8,Math.max],round:[1,1,Math.round],floor:[1,1,Math.floor],ceil:[1,1,Math.ceil]});
function safeNumber(v){if(!Number.isFinite(v)||Math.abs(v)>1e15)fail('Hasil perhitungan bukan angka terbatas. Periksa domain rumus dan input.');return v;}
/** Inert arithmetic AST; no eval, property access, strings, assignment, globals, loops or arbitrary code. */
export function compileExpression(source,variables,tables){
 const s=str(source,500,'Rumus wajib diisi (maksimal 500 karakter).'),tokens=[];let i=0;
 while(i<s.length){if(/\s/.test(s[i])){i++;continue;}const m=s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|^[a-z][a-z0-9_]{0,39}|^[+\-*/^(),]/);
  check(m,'Rumus mengandung karakter atau sintaks yang tidak didukung.');tokens.push(m[0]);i+=m[0].length;check(tokens.length<=160,'Rumus terlalu kompleks.');}
 let p=0,depth=0;const take=()=>tokens[p++],peek=()=>tokens[p];
 const expect=t=>check(take()===t,'Sintaks rumus tidak valid; periksa tanda kurung dan koma.');
 function atom(){check(++depth<=24,'Rumus terlalu dalam.');let n,t=take();
  if(t==='('){n=expr(0);expect(')');}
  else if(t==='+'||t==='-')n={op:'unary',sign:t,a:expr(30)};
  else if(t&&/^[.\d]/.test(t)){n={op:'num',v:number(Number(t),'Konstanta rumus tidak valid.')};}
  else if(t&&/^[a-z]/.test(t)){
   if(peek()==='('){take();
    if(t==='ref'){const table=take();expect(',');const col=take();expect(')');const info=tables.get(table);check(info&&info.columns.includes(col),'Tabel atau kolom referensi dalam rumus tidak ditemukan.');n={op:'ref',table,col};}
    else {check(own(funcs,t)||own(conditions,t),'Fungsi rumus tidak diizinkan.');const args=[];if(peek()!==')'){do{args.push(expr(0));if(peek()!==',')break;take();}while(true);}expect(')');if(own(conditions,t)){check(args.length===4,'Fungsi kondisi memerlukan empat argumen.');n={op:'cond',name:t,args};}else{check(args.length>=funcs[t][0]&&args.length<=funcs[t][1],'Jumlah argumen fungsi tidak sesuai.');n={op:'fn',name:t,args};}}
   }else{check(variables.has(t),'Variabel rumus tidak dikenal atau bukan angka: '+t);n={op:'var',name:t};}
  }else fail('Rumus tidak lengkap.');
  depth--;return n;
 }
 function expr(min){let a=atom();const prec={'+':10,'-':10,'*':20,'/':20,'^':30};while(own(prec,peek())&&prec[peek()]>=min){const op=take(),b=expr(prec[op]+(op==='^'?0:1));a={op,a,b};}return a;}
 const tree=expr(0);check(p===tokens.length,'Sintaks rumus tidak valid.');return tree;
}
function evalTree(n,context,tableLookup,depth=0){
 if(depth>160)fail('Rumus terlalu kompleks.');
 const ev=x=>evalTree(x,context,tableLookup,depth+1);
 if(n.op==='num')return n.v;if(n.op==='var')return safeNumber(context[n.name]);if(n.op==='ref')return tableLookup(n.table,n.col);
 if(n.op==='unary')return safeNumber(n.sign==='-'?-ev(n.a):ev(n.a));
 if(n.op==='cond'){const [a,b,yes,no]=n.args;return ev(conditions[n.name](ev(a),ev(b))?yes:no);}
 if(n.op==='fn')return safeNumber(funcs[n.name][2](...n.args.map(ev)));
 const a=ev(n.a),b=ev(n.b);
 return safeNumber(n.op==='+'?a+b:n.op==='-'?a-b:n.op==='*'?a*b:n.op==='/'?a/b:Math.pow(a,b));
}
function range(s,m){
 check(typeof s==='string'&&s.length<=100,m);
 const t=s.trim().match(/^([[(])\s*([^;]*?)\s*;\s*([^\])]*?)\s*([\])])$/);
 if(t){
  const bound=v=>{if(v==='')return null;check(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v),m);return number(Number(v),m);};
  const min=bound(t[2]),max=bound(t[3]),lo=t[1]==='[',hi=t[4]===']';
  check(min===null||max===null||min<max||min===max&&lo&&hi,m);return {min,max,lo,hi};
 }
 check(s.trim()!==''&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim()),m);
 const v=number(Number(s),m);return {min:v,max:v,lo:true,hi:true};
}
function inside(v,r){return (r.min===null||v>r.min||v===r.min&&r.lo)&&(r.max===null||v<r.max||v===r.max&&r.hi);}
function overlaps(a,b){
 if(a.max!==null&&b.min!==null&&(a.max<b.min||a.max===b.min&&!(a.hi&&b.lo)))return false;
 if(b.max!==null&&a.min!==null&&(b.max<a.min||b.max===a.min&&!(b.hi&&a.lo)))return false;
 return true;
}
function matcher(field,s){if(field.type==='number')return range(s,'Rentang angka tidak valid untuk '+field.id+'. Gunakan [min;max) atau angka tepat.');
 check(typeof s==='string'&&field.options.includes(s),'Pilihan referensi tidak tersedia untuk '+field.id+'.');return {exact:s};}
function match(v,r){return own(r,'exact')?v===r.exact:inside(v,r);}
function intersect(a,b){return own(a,'exact')?a.exact===b.exact:overlaps(a,b);}
function verifyInputs(input,fields){
 object(input,'Input perhitungan tidak valid.');const context=nmap();
 check(Object.keys(input).length===fields.length,'Isi seluruh input metode dan jangan sertakan kolom lain.');
 for(const f of fields){check(own(input,f.id),'Input wajib belum diisi: '+f.label);const v=input[f.id];
  if(f.type==='number'){number(v,'Input harus berupa angka: '+f.label);check(v>=f.min&&v<=f.max,'Input di luar rentang yang ditentukan untuk '+f.label+'.');}
  else check(typeof v==='string'&&f.options.includes(v),'Pilihan tidak valid: '+f.label);
  context[f.id]=v;
 }return context;
}
// Category is navigation metadata, not a clinical classification or permission.
export const ANTHRO_CATEGORIES=Object.freeze(['Perhitungan IMT','Estimasi berat badan','Estimasi tinggi badan','Penilaian status gizi','Lainnya']);
function canonicalCategory(value){
 const v=value.trim();return ANTHRO_CATEGORIES.find(c=>c.toLowerCase()===v.toLowerCase())||v;
}
export function methodCategory(d){
 if(typeof d.category==='string'&&d.category.trim())return canonicalCategory(d.category);
 // Legacy methods are grouped by the declared output IDs, never by patient data.
 const known=new Set();
 for(const o of Array.isArray(d.outputs)?d.outputs:[]){
  if(['imt','bmi'].includes(o?.id))known.add(ANTHRO_CATEGORIES[0]);
  else if(o?.id==='bb_estimasi')known.add(ANTHRO_CATEGORIES[1]);
  else if(['tb_estimasi','pb_rebah'].includes(o?.id))known.add(ANTHRO_CATEGORIES[2]);
  else if(['bbr','persen_lila'].includes(o?.id)||(o?.id==='rasio'&&/lila/i.test(o?.label||'')))known.add(ANTHRO_CATEGORIES[3]);
 }
 return known.size===1?[...known][0]:ANTHRO_CATEGORIES[4];
}
// Only explicit sex selection options (not an assertion of clinical applicability).
export function methodSexOptions(d){
 const found=new Set();
 for(const f of Array.isArray(d.fields)?d.fields:[]){
  if(f?.type!=='select'||!Array.isArray(f.options)||!(['jk','sex','gender','jenis_kelamin'].includes(f.id)||/^jenis kelamin$/i.test(f.label||'')))continue;
  const rules=(d.eligibility||[]).filter(r=>r.field===f.id);
  for(const v of f.options){
   if(typeof v!=='string'||rules.some(r=>r.match!==v))continue;
   if(/^(laki[ -]*laki|pria|male)$/i.test(v.trim()))found.add('Laki-laki');
   else if(/^(wanita|perempuan|female)$/i.test(v.trim()))found.add('Perempuan');
  }
 }
 return [...found];
}
// Navigation metadata: only explicit numeric age in years. Keep exact endpoints
// so a person aged 17.6 years is not excluded from the 13–17 completed-years band.
export function methodAgeInterval(d){
 const fields=d.fields.filter(f=>f.type==='number'&&(['usia','umur','age','usia_tahun','umur_tahun','age_years'].includes(f.id)||/^(usia|umur|age)$/i.test(f.label.trim()))&&/^(tahun|year|years|thn|th)$/i.test(f.unit.trim()));
 if(fields.length!==1)return null;
 const f=fields[0];let min=Math.max(0,f.min),max=f.max,lo=true,hi=true;
 for(const rule of d.eligibility.filter(r=>r.field===f.id)){
  const r=matcher(f,rule.match);
  if(r.min!==null){if(r.min>min){min=r.min;lo=r.lo;}else if(r.min===min)lo=lo&&r.lo;}
  if(r.max!==null){if(r.max<max){max=r.max;hi=r.hi;}else if(r.max===max)hi=hi&&r.hi;}
 }
 return min<max||min===max&&lo&&hi?{min,max,lo,hi}:{empty:true};
}
// Legacy integer metadata retained for existing clients, but new UI uses exact interval.
export function methodAgeRange(d){
 const r=methodAgeInterval(d);if(!r||r.empty)return r;
 const min=r.lo?Math.ceil(r.min):Math.floor(r.min)+1,max=r.hi?Math.floor(r.max):Math.ceil(r.max)-1;
 return min<=max?{min,max}:{empty:true};
}
/** Normalizes only accepted properties, stores bounded inert JSON. */
export function validateDefinition(raw){
 object(raw,'Definisi metode tidak valid.');const d={name:str(raw.name,120,'Nama metode wajib diisi.'),group:str(raw.group,100,'Kelompok pasien wajib diisi.'),scope:str(raw.scope,500,'Cakupan dan keterbatasan wajib diisi.'),notes:str(raw.notes??'',1000,'Petunjuk terlalu panjang.',true)};
 if(own(raw,'category')){const category=cellStr(raw.category,60,'Kategori metode maksimal 60 karakter.',true);if(category)d.category=canonicalCategory(category);}
 d.fields=arr(raw.fields,24,'Metode harus mempunyai 1–24 pengukuran.',1).map(x=>{object(x,'Pengukuran tidak valid.');
  const f={id:id(x.id),label:cellStr(x.label,100,'Nama pengukuran wajib diisi.'),unit:cellStr(x.unit??'',24,'Satuan terlalu panjang.',true),type:x.type};
  if(f.type==='number'){f.min=number(x.min,'Minimum pengukuran wajib berupa angka.');f.max=number(x.max,'Maksimum pengukuran wajib berupa angka.');check(f.min<f.max,'Minimum harus lebih kecil dari maksimum.');check(f.unit,'Satuan pengukuran angka wajib diisi.');}
  else{check(f.type==='select','Tipe pengukuran harus angka atau pilihan.');f.options=arr(x.options,20,'Pengukuran pilihan memerlukan 1–20 opsi.',1).map(v=>cellStr(v,60,'Pilihan tidak valid.'));unique(f.options,'Pilihan pengukuran tidak boleh ganda.');check(f.options.every(v=>!v.includes(';')),'Pilihan tidak boleh memuat pemisah titik koma.');}
  return f;
 });unique(d.fields.map(x=>x.id),'ID pengukuran tidak boleh ganda.');const fields=new Map(d.fields.map(f=>[f.id,f]));
 d.sources=arr(raw.sources,16,'Tambahkan 1–16 sumber referensi.',1).map(x=>{object(x,'Sumber referensi tidak valid.');return {id:id(x.id),title:cellStr(x.title,200,'Judul referensi wajib diisi.'),author:cellStr(x.author,150,'Penulis/instansi dan tahun wajib diisi.'),location:cellStr(x.location,200,'Edisi, halaman, tabel atau bagian wajib diisi.'),url:cellStr(x.url??'',300,'Tautan terlalu panjang.',true)};});
 unique(d.sources.map(x=>x.id),'ID sumber ganda.');const sources=new Set(d.sources.map(x=>x.id));
 const source=x=>{check(sources.has(x),'ID sumber referensi tidak ditemukan.');return x;};
 d.eligibility=arr(raw.eligibility??[],24,'Syarat kelompok terlalu banyak.').map(x=>{object(x,'Syarat tidak valid.');const field=fields.get(x.field);check(field,'ID pengukuran pada syarat kelompok tidak ditemukan.');const value=cellStr(x.match,100,'Syarat kelompok wajib diisi.');matcher(field,value);return {field:x.field,match:value};});
 let rowsTotal=0;const tables=new Map();d.tables=arr(raw.tables??[],12,'Maksimal 12 tabel referensi.').map(x=>{
  object(x,'Tabel referensi tidak valid.');const t={id:id(x.id),label:cellStr(x.label,100,'Nama tabel wajib diisi.'),source:source(x.source)};
  check(!tables.has(t.id),'ID tabel referensi ganda.');
  t.keys=arr(x.keys,5,'Tabel perlu 1–5 kunci pengukuran.',1).map(k=>{check(fields.has(k),'Kunci tabel bukan ID pengukuran yang dikenal.');return k;});unique(t.keys,'Kunci tabel ganda.');
  t.columns=arr(x.columns,12,'Tabel perlu 1–12 kolom nilai.',1).map(v=>id(v,'ID kolom tabel tidak valid.'));unique(t.columns,'Kolom tabel ganda.');
  t.rows=arr(x.rows,MAX_TABLE_ROWS,'Tabel harus berisi 1–400 baris.',1).map(r=>{object(r,'Baris referensi tidak valid.');check(Array.isArray(r.keys)&&r.keys.length===t.keys.length&&Array.isArray(r.values)&&r.values.length===t.columns.length,'Jumlah kolom baris referensi tidak sesuai.');
   const keys=r.keys.map((k,i)=>{const v=cellStr(k,100,'Kunci baris referensi kosong.');matcher(fields.get(t.keys[i]),v);return v;});return {keys,values:r.values.map(v=>number(v,'Nilai tabel harus berupa angka.'))};
  });
  rowsTotal+=t.rows.length;check(rowsTotal<=MAX_TABLE_ROWS,'Total referensi satu versi maksimal 400 baris.');
  const matched=t.rows.map(r=>r.keys.map((v,i)=>matcher(fields.get(t.keys[i]),v)));
  for(let i=0;i<matched.length;i++)for(let j=0;j<i;j++)if(matched[i].every((v,k)=>intersect(v,matched[j][k])))fail('Tabel '+t.id+' memiliki kunci atau rentang tumpang tindih (baris '+(j+1)+' dan '+(i+1)+').');
  tables.set(t.id,{...t,matched});return t;
 });
 const numbers=new Set(d.fields.filter(f=>f.type==='number').map(f=>f.id)),used=new Set(fields.keys()),trees=new Map();
 d.outputs=arr(raw.outputs,12,'Tambahkan 1–12 hasil rumus.',1).map(x=>{object(x,'Rumus tidak valid.');const o={id:id(x.id),label:cellStr(x.label,100,'Nama hasil wajib diisi.'),unit:cellStr(x.unit??'',24,'Satuan hasil terlalu panjang.',true),source:source(x.source),expression:cellStr(x.expression,500,'Rumus wajib diisi.'),decimals:x.decimals};
  check(!used.has(o.id),'ID rumus bertabrakan dengan pengukuran atau rumus lain.');check(Number.isInteger(o.decimals)&&o.decimals>=0&&o.decimals<=6,'Desimal hasil harus 0–6.');
  trees.set(o.id,compileExpression(o.expression,numbers,tables));used.add(o.id);numbers.add(o.id);return o;
 });const outputs=new Set(d.outputs.map(o=>o.id)),classifiers=new Map();
 d.classifications=arr(raw.classifications??[],80,'Maksimal 80 baris klasifikasi.').map(x=>{object(x,'Klasifikasi tidak valid.');check(outputs.has(x.output),'Klasifikasi harus mengacu ke ID hasil rumus.');
  const c={output:x.output,label:cellStr(x.label,100,'Kategori wajib diisi.'),range:cellStr(x.range,100,'Rentang kategori wajib diisi.'),source:source(x.source)};
  const r=range(c.range,'Rentang klasifikasi tidak valid.');const group=classifiers.get(c.output)||[];
  check(!group.some(y=>overlaps(r,y.r)),'Rentang klasifikasi tumpang tindih untuk '+c.output+'.');group.push({c,r});classifiers.set(c.output,group);return c;
 });
 d.tests=arr(raw.tests??[],20,'Maksimal 20 kasus simulasi per versi.').map(x=>{object(x,'Kasus uji tidak valid.');const input=verifyInputs(x.input,d.fields),expected=nmap();object(x.expected,'Hasil harapan wajib diisi.');
  check(Object.keys(x.expected).length===d.outputs.length,'Hasil harapan harus mencakup seluruh rumus.');
  for(const o of d.outputs){const v=object(x.expected[o.id],'Hasil harapan wajib diisi: '+o.id),value=number(v.value,'Hasil harapan wajib angka.'),tolerance=number(v.tolerance,'Toleransi numerik wajib diisi.');check(tolerance>=0&&tolerance<=Math.max(0.000001,Math.abs(value)*0.05),'Toleransi terlalu besar (maksimal 5% atau 0,000001).');
   const category=classifiers.has(o.id)?str(v.category,100,'Kategori harapan wajib diisi.',true):'';
   if(classifiers.has(o.id))check(classifiers.get(o.id).some(c=>c.c.label===category),'Kategori harapan tidak dikenali.');expected[o.id]={value,tolerance,category};
  }return {name:str(x.name,80,'Nama kasus uji wajib diisi.'),input,expected};
 });
 unique(d.tests.map(t=>t.name),'Nama kasus uji tidak boleh ganda.');
 check(new TextEncoder().encode(JSON.stringify(d)).length<=MAX_DEF,'Definisi terlalu besar (maksimal 45 KB per versi). Bagi metode/tabel menjadi beberapa metode.');
 return {d,fields,tables,trees,classifiers};
}
export function calculateDefinition(compiled,input){
 const {d,fields,tables,trees,classifiers}=compiled,context=verifyInputs(input,d.fields);
 for(const c of d.eligibility)if(!match(context[c.field],matcher(fields.get(c.field),c.match)))fail('Input tidak memenuhi cakupan metode: '+fields.get(c.field).label+'. Pilih metode yang sesuai.');
 const lookups=new Map();
 function tableLookup(table,col){
  const t=tables.get(table);if(!lookups.has(table)){
   const hits=t.matched.map((row,i)=>row.every((r,k)=>match(context[t.keys[k]],r))?i:-1).filter(i=>i!==-1);
   if(hits.length!==1)fail('Tidak ada satu baris referensi tepat pada tabel '+t.id+'. Tidak dilakukan interpolasi atau ekstrapolasi.');
   lookups.set(table,t.rows[hits[0]]);
  }return lookups.get(table).values[t.columns.indexOf(col)];
 }
 const results=d.outputs.map(o=>{
  const value=evalTree(trees.get(o.id),context,tableLookup);context[o.id]=value;
  const rules=classifiers.get(o.id)||[],cls=rules.find(r=>inside(value,r.r));
  return {id:o.id,label:o.label,unit:o.unit,value,display:Number(value.toFixed(o.decimals)),category:cls?.c.label??null,classification:rules.length?cls?'matched':'outside':'none',source:o.source,categorySource:cls?.c.source??null};
 });
 return results;
}
function testAll(compiled){
 const {d}=compiled;return d.tests.map(t=>{try{const result=calculateDefinition(compiled,t.input),passed=result.every(x=>Math.abs(x.value-t.expected[x.id].value)<=t.expected[x.id].tolerance&&(!compiled.classifiers.has(x.id)||x.category===t.expected[x.id].category));return {name:t.name,passed};}catch{return {name:t.name,passed:false};}});
}
function registry(book){
 const sh=book.getSheetByName(ANTHRO_SHEET),methods=new Map();if(!sh)return {sh:null,methods};
 if(sh.getLastRow()<1||sh.getLastColumn()<HEAD.length||sh.getRange(1,1,1,HEAD.length).getDisplayValues()[0].some((v,i)=>v!==HEAD[i]))fail('Header konfigurasi antropometri tidak sesuai. Hubungi administrator.',503);
 const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,HEAD.length).getValues():[];
 for(const [key,version,event,time,uid,username,definition,reason] of rows){
  if(typeof key!=='string'||!/^[a-z][a-z0-9_]{0,39}$/.test(key)||!Number.isInteger(version)||version<1||typeof time!=='string'||typeof username!=='string')fail('Data versi antropometri tidak valid.',503);
  let m=methods.get(key);if(!m){m={id:key,latest:0,active:null,versions:new Map(),events:[]};methods.set(key,m);}
  if(event==='DRAFT'){
   if(version!==m.latest+1||typeof definition!=='string'||definition.length>MAX_DEF)fail('Urutan versi antropometri tidak valid.',503);
   let d;try{d=JSON.parse(definition);}catch{fail('Definisi antropometri tidak dapat dibaca.',503);}
   if(!d||typeof d.name!=='string'||typeof d.group!=='string')fail('Definisi antropometri tidak valid.',503);
   m.latest=version;m.versions.set(version,{definition:d,createdAt:time,author:username});
  }else if(event==='PUBLISH'){
   if(version!==m.latest||m.versions.get(version)?.publishedAt||m.active===version)fail('Riwayat publikasi antropometri tidak valid.',503);
   m.active=version;m.versions.get(version).publishedAt=time;
  }else if(event==='DEACTIVATE'){
   if(m.active!==version)fail('Riwayat nonaktif antropometri tidak valid.',503);m.active=null;
  }else fail('Aksi versi antropometri tidak valid.',503);
  m.events.push({version,event,time,username,reason:String(reason??'')});
 }
 return {sh,methods};
}
function appendEvent(book,actor,key,version,event,def='',reason=''){
 let sh=book.getSheetByName(ANTHRO_SHEET);
 if(!sh){sh=book.insertSheet(ANTHRO_SHEET);sh.appendRow(HEAD);}
 sh.appendRow([key,version,event,new Date().toISOString(),actor.uid,actor.username,def,reason]);
}
function methodAt(book,key,version){
 const m=registry(book).methods.get(id(key));check(m,'Metode tidak ditemukan.');
 check(Number.isSafeInteger(version)&&m.versions.has(version),'Versi tidak ditemukan.');
 return {m,v:m.versions.get(version)};
}
export function adminList(book,a){admin(a);return {success:true,methods:[...registry(book).methods.values()].map(m=>({id:m.id,latest:m.latest,active:m.active,name:m.versions.get(m.latest).definition.name,group:m.versions.get(m.latest).definition.group,category:methodCategory(m.versions.get(m.latest).definition),versions:[...m.versions].map(([version,v])=>({version,createdAt:v.createdAt,author:v.author,publishedAt:v.publishedAt??null})).reverse(),events:m.events.slice(-30).reverse()}))};}
export function adminVersion(book,a,arg){admin(a);const {m,v}=methodAt(book,arg?.methodId,arg?.version);return {success:true,methodId:m.id,version:arg.version,active:m.active,latest:m.latest,category:methodCategory(v.definition),definition:v.definition};}
export function saveDraft(book,a,arg){admin(a);object(arg,'Parameter tidak valid.');const key=id(arg.methodId),m=registry(book).methods.get(key),latest=m?.latest??0;check(arg.expectedLatest===latest,'Versi telah berubah. Muat ulang daftar metode.');
 const compiled=validateDefinition(arg.definition),version=latest+1;
 appendEvent(book,a,key,version,'DRAFT',JSON.stringify(compiled.d),'Draf baru');
 return {success:true,methodId:key,version,tests:testAll(compiled),message:'Draf versi '+version+' disimpan; belum aktif.'};
}
export const IMPORT_FORMAT='si-papi-anthro-import-v1';
const MAX_IMPORT_BYTES=48000,MAX_IMPORT_METHODS=10;
function parseImport(raw){
 object(raw,'Paket impor bukan objek JSON yang valid.');
 check(Object.keys(raw).every(k=>['format','title','notes','methods'].includes(k)),'Paket impor memiliki kolom yang tidak dikenal.');
 check(raw.format===IMPORT_FORMAT,'Format paket tidak dikenali. Gunakan '+IMPORT_FORMAT+'.');
 check(new TextEncoder().encode(JSON.stringify(raw)).length<=MAX_IMPORT_BYTES,'Paket melebihi 48 KB. Bagi menjadi beberapa paket.');
 const title=str(raw.title,140,'Judul paket wajib diisi.');
 const notes=str(raw.notes??'',1200,'Catatan paket terlalu panjang.',true);
 const list=arr(raw.methods,MAX_IMPORT_METHODS,'Paket berisi 1–10 metode.',1);
 const ids=new Set();
 const methods=list.map((item,i)=>{
  object(item,'Isi metode ke-'+(i+1)+' tidak valid.');
  check(Object.keys(item).every(k=>['methodId','definition'].includes(k)),'Paket hanya boleh berisi ID metode dan definisi draf; status publikasi tidak diterima.');
  const methodId=id(item.methodId,'ID metode dalam paket tidak valid.');
  check(!ids.has(methodId),'ID metode ganda dalam satu paket: '+methodId);ids.add(methodId);
  try{const compiled=validateDefinition(item.definition);return {methodId,compiled};}
  catch(e){if(e instanceof AppError)fail('Metode '+methodId+': '+e.message);throw e;}
 });
 return {title,notes,methods};
}
const pendingSources=d=>d.sources.some(s=>[s.title,s.author,s.location].some(v=>v.includes('[PERLU DILENGKAPI]')));
const demoSources=d=>d.sources.some(s=>s.id==='latihan'&&s.title==='Contoh aritmetika internal (bukan buku klinis)');
// Explicit training-only declarations in imported AZURA definitions survive source edits.
const trainingOnly=d=>/^\[SIMULASI\]/i.test(d.name)||d.fields.some(f=>f.type==='select'&&f.options.some(v=>/^Ya - simulasi$/i.test(v)));
const reviewRequired=d=>pendingSources(d)||demoSources(d)||trainingOnly(d);
const enoughTests=d=>d.tests.length>=2&&new Set(d.tests.map(t=>JSON.stringify(t.input))).size>=2;
const eligibleClinical=compiled=>!reviewRequired(compiled.d)&&enoughTests(compiled.d)&&testAll(compiled).every(t=>t.passed);
function planImport(book,raw){
 const pack=parseImport(raw),existing=registry(book).methods;
 return {title:pack.title,notes:pack.notes,entries:pack.methods.map(({methodId,compiled})=>{
  const m=existing.get(methodId),latest=m?.latest??0;
  const tests=testAll(compiled),d=compiled.d;
  return {methodId,compiled,latest,active:m?.active??null,version:latest+1,name:d.name,group:d.group,category:methodCategory(d),tests,
   reviewRequired:reviewRequired(d),sourceCount:d.sources.length,outputCount:d.outputs.length,classificationCount:d.classifications.length};
 })};
}
const showPlan=x=>x.entries.map(({compiled,...e})=>e);
export function previewImport(book,a,arg){
 admin(a);object(arg,'Permintaan pratinjau tidak valid.');
 const plan=planImport(book,arg.package);
 return {success:true,title:plan.title,notes:plan.notes,methods:showPlan(plan),hasExisting:plan.entries.some(e=>e.latest>0)};
}
export function importDrafts(book,a,arg){
 admin(a);object(arg,'Permintaan impor tidak valid.');
 check(arg.confirmed===true,'Konfirmasi impor sebagai draf diperlukan.');
 check(typeof arg.allowExisting==='boolean','Pilihan versi yang sudah ada tidak valid.');
 const plan=planImport(book,arg.package);
 const expected=arr(arg.expected,MAX_IMPORT_METHODS,'Periksa paket sebelum mengimpor.',1);
 check(expected.length===plan.entries.length,'Jumlah metode berbeda dari pratinjau. Periksa paket kembali.');
 const versions=new Map();
 for(const e of expected){object(e,'Versi pratinjau tidak valid.');const key=id(e.methodId);check(!versions.has(key)&&Number.isSafeInteger(e.latest)&&e.latest>=0&&(e.active===null||Number.isSafeInteger(e.active)&&e.active>=1&&e.active<=e.latest),'Versi pratinjau tidak valid.');versions.set(key,{latest:e.latest,active:e.active});}
 for(const e of plan.entries){
  check(versions.has(e.methodId)&&versions.get(e.methodId).latest===e.latest&&versions.get(e.methodId).active===e.active,'Versi '+e.methodId+' telah berubah. Periksa paket kembali.');
  check(arg.allowExisting||e.latest===0,'Metode '+e.methodId+' sudah ada. Izinkan versi draf baru secara eksplisit atau gunakan ID berbeda.');
 }
 // All definitions, collisions and expected versions are checked before the first staged write.
 // Only DRAFT events are appended; the active pointer is not modified.
 for(const e of plan.entries)appendEvent(book,a,e.methodId,e.version,'DRAFT',JSON.stringify(e.compiled.d),'Impor paket: '+plan.title);
 return {success:true,methods:showPlan(plan),message:plan.entries.length+' metode disimpan sebagai draf. Tidak ada metode yang dipublikasikan.'};
}
export function simulateDraft(a,arg){admin(a);object(arg,'Parameter simulasi tidak valid.');const compiled=validateDefinition(arg.definition);return {success:true,results:calculateDefinition(compiled,arg.input),tests:testAll(compiled)};}
// Publication remains an explicit clinical approval of an immutable stored version.
const MAX_PUBLICATION_BATCH=100;
function publicationChecks(m,compiled){
 const {d}=compiled;
 const tests=testAll(compiled);
 const blockers=[];
 if(m.versions.get(m.latest)?.publishedAt)blockers.push(m.active===m.latest?'Versi terbaru sudah aktif.':'Versi terbaru pernah dipublikasikan; buat draf baru.');
 if(pendingSources(d))blockers.push('Referensi masih ditandai perlu dilengkapi. Perbaiki sumber dan simpan draf baru sebelum publikasi.');
 if(demoSources(d))blockers.push('Contoh latihan tidak dapat dipublikasikan. Ganti dengan sumber referensi dan metode yang telah disahkan.');
 if(trainingOnly(d))blockers.push('Metode khusus simulasi tidak dapat dipublikasikan. Tinjau cakupan dan sumber klinis, lalu simpan definisi baru yang disahkan.');
 if(!enoughTests(d))blockers.push('Minimal dua kasus uji berbeda diperlukan.');
 if(tests.some(t=>!t.passed))blockers.push('Seluruh kasus uji harus lulus sebelum publikasi.');
 return {tests,blockers,eligible:blockers.length===0};
}
function publicationEntry(m){
 const v=m.versions.get(m.latest);
 const base={methodId:m.id,version:m.latest,active:m.active,name:v.definition.name,category:methodCategory(v.definition)};
 try{
  const compiled=validateDefinition(v.definition),{d}=compiled;
  return {...base,group:d.group,scope:d.scope,notes:d.notes,sources:d.sources,...publicationChecks(m,compiled)};
 }catch(e){
  if(!(e instanceof AppError))throw e;
  return {...base,sources:[],tests:[],blockers:['Definisi tersimpan tidak valid. Periksa editor dan simpan draf baru.'],eligible:false};
 }
}
export function previewPublication(book,a){
 admin(a);
 const methods=[...registry(book).methods.values()].map(publicationEntry);
 return {success:true,methods,maxBatch:MAX_PUBLICATION_BATCH};
}
function approvalNote(compiled,tests,note,batch){
 // Identity and timestamp are already server-generated columns in PUBLISH events.
 // Source IDs resolve to the same immutable version's full bibliographic records.
 const ids=compiled.d.sources.map(x=>x.id).join(', ');
 return (batch?'Pengesahan klinis massal':'Pengesahan klinis')+' dikonfirmasi administrator. Referensi versi: '+ids+'. Uji aritmetika: '+tests.length+'/'+tests.length+' lulus.'+(note?' Catatan tambahan: '+note:'');
}
export function publishVersion(book,a,arg){
 admin(a);object(arg,'Parameter publikasi tidak valid.');const {m,v}=methodAt(book,arg.methodId,arg.version);
 check(arg.version===m.latest&&!v.publishedAt,'Hanya draf versi terbaru yang belum dipublikasikan yang dapat diaktifkan.');
 check(arg.confirmed===true,'Konfirmasi validasi klinis diperlukan.');
 const note=str(own(arg,'reason')?arg.reason:'',400,'Catatan tambahan tidak valid (maksimal 400 karakter).',true);
 const compiled=validateDefinition(v.definition),plan=publicationChecks(m,compiled);
 check(plan.eligible,plan.blockers[0]||'Metode belum memenuhi syarat publikasi.');
 appendEvent(book,a,m.id,arg.version,'PUBLISH','',approvalNote(compiled,plan.tests,note,false));
 return {success:true,message:'Versi '+arg.version+' dipublikasikan. Versi sebelumnya tetap tersimpan.'};
}
export function publishBatch(book,a,arg){
 admin(a);object(arg,'Parameter publikasi massal tidak valid.');
 check(Object.keys(arg).every(k=>['selected','confirmed','note'].includes(k)),'Parameter publikasi massal tidak dikenal.');
 check(arg.confirmed===true,'Konfirmasi pengesahan klinis semua metode terpilih diperlukan.');
 const note=str(own(arg,'note')?arg.note:'',400,'Catatan tambahan tidak valid (maksimal 400 karakter).',true);
 const selected=arr(arg.selected,MAX_PUBLICATION_BATCH,'Pilih 1–'+MAX_PUBLICATION_BATCH+' metode.',1);
 const {methods}=registry(book),seen=new Set(),plan=[];
 for(const row of selected){
  object(row,'Pilihan publikasi tidak valid.');
  check(Object.keys(row).length===3&&['methodId','version','active'].every(k=>own(row,k)),'Pilihan harus memuat ID, versi draf dan versi aktif dari pratinjau.');
  const key=id(row.methodId);
  check(!seen.has(key),'ID metode ganda dalam pilihan publikasi.');seen.add(key);
  check(Number.isSafeInteger(row.version)&&row.version>=1&&(row.active===null||Number.isSafeInteger(row.active)&&row.active>=1&&row.active<=row.version),'Versi pratinjau tidak valid.');
  const m=methods.get(key);
  check(m&&m.latest===row.version&&m.active===row.active,'Versi '+key+' berubah atau tidak ditemukan. Periksa kembali pratinjau.');
  const compiled=validateDefinition(m.versions.get(m.latest).definition),p=publicationChecks(m,compiled);
  check(p.eligible,key+': '+p.blockers[0]);
  plan.push({m,compiled,tests:p.tests});
 }
 // Validate the entire selection before staging any writes, then commit together via the existing lock and single spreadsheet batch.
 for(const {m,compiled,tests} of plan)appendEvent(book,a,m.id,m.latest,'PUBLISH','',approvalNote(compiled,tests,note,true));
 return {success:true,count:plan.length,methods:plan.map(({m})=>({methodId:m.id,version:m.latest})),message:plan.length+' metode dipublikasikan. Versi sebelumnya tetap tersimpan.'};
}
export function deactivateVersion(book,a,arg){admin(a);object(arg,'Parameter nonaktif tidak valid.');const {m}=methodAt(book,arg.methodId,arg.version);check(m.active===arg.version,'Versi aktif telah berubah. Muat ulang daftar.');
 const reason=str(arg.reason,400,'Alasan penonaktifan wajib diisi.');appendEvent(book,a,m.id,arg.version,'DEACTIVATE','',reason);return {success:true,message:'Metode dinonaktifkan. Seluruh versi tetap tersimpan.'};
}
export function catalog(book,a){
 clinical(a);const methods=[];let unavailableCount=0;
 for(const m of registry(book).methods.values()){
  if(m.active===null)continue;
  // One invalid stored definition must not hide other eligible versions.
  const {compiled,meta}=formulaMetadata(m,m.active);
  if(!meta.clinicalAvailable){unavailableCount++;continue;}
  const {d}=compiled;
  methods.push({id:m.id,version:m.active,name:d.name,group:d.group,category:methodCategory(d),sexOptions:meta.sexOptions,ageRange:meta.ageRange,ageInterval:meta.ageInterval,scope:d.scope,notes:d.notes,fields:d.fields,sources:d.sources,eligibility:d.eligibility,outputs:d.outputs.map(({id,label,unit,source})=>({id,label,unit,source})),publishedAt:m.versions.get(m.active).publishedAt});
 }
 return {success:true,methods,unavailableCount};
}
export function calculateActive(book,a,arg){clinical(a);object(arg,'Parameter perhitungan tidak valid.');check(Object.keys(arg).length===3&&['methodId','version','input'].every(k=>own(arg,k)),'Perhitungan hanya menerima metode, versi dan pengukuran.');const {m,v}=methodAt(book,arg.methodId,arg.version);
 check(m.active===arg.version,'Metode atau versi sudah berubah. Muat ulang daftar sebelum menghitung.');
 const compiled=validateDefinition(v.definition);
 check(eligibleClinical(compiled),'Versi ini tidak memenuhi syarat publikasi klinis. Hubungi administrator.');
 const results=calculateDefinition(compiled,arg.input);
 return {success:true,method:{id:m.id,version:m.active,name:compiled.d.name,group:compiled.d.group,category:methodCategory(compiled.d),scope:compiled.d.scope,sources:compiled.d.sources,publishedAt:v.publishedAt},results};
}
// Simulation is separate from clinical calculation; stored and manually entered synthetic cases use separate RPCs.
export function simulationCatalog(book,a){
 clinical(a);const methods=[];let unavailableCount=0;
 for(const m of registry(book).methods.values()){
  const {compiled,meta}=formulaMetadata(m,m.latest);
  if(!compiled){unavailableCount++;continue;}
  // A blocked publication is still a valid synthetic simulation if definition compiles.
  const {d}=compiled,active=m.active===null?null:(m.active===m.latest?meta:formulaMetadata(m,m.active).meta).clinicalAvailable?m.active:null;
  methods.push({id:m.id,version:m.latest,name:d.name,group:d.group,category:methodCategory(d),sexOptions:meta.sexOptions,ageRange:meta.ageRange,ageInterval:meta.ageInterval,scope:d.scope,notes:d.notes,fields:d.fields,sources:d.sources,status:meta.status,activeVersion:active,reviewRequired:reviewRequired(d),caseCount:d.tests.length});
 }
 return {success:true,mode:'simulation',methods,unavailableCount};
}
export function runSimulationCase(book,a,arg){
 clinical(a);object(arg,'Parameter simulasi tidak valid.');
 check(Object.keys(arg).length===3&&['methodId','version','caseIndex'].every(k=>own(arg,k)),'Simulasi hanya menerima metode, versi, dan nomor kasus uji tersimpan.');
 const {m,v}=methodAt(book,arg.methodId,arg.version);
 check(m.latest===arg.version,'Versi simulasi telah berubah. Muat ulang daftar metode.');
 const compiled=validateDefinition(v.definition),{d}=compiled;
 check(Number.isSafeInteger(arg.caseIndex)&&arg.caseIndex>=0&&arg.caseIndex<d.tests.length,'Kasus uji sintetis tidak ditemukan.');
 const t=d.tests[arg.caseIndex];
 const inputs=d.fields.map(f=>({label:f.label,unit:f.unit,value:t.input[f.id]}));
 let results;
 try{results=calculateDefinition(compiled,t.input).map(x=>({...x,expected:t.expected[x.id].value,tolerance:t.expected[x.id].tolerance,expectedCategory:t.expected[x.id].category,passed:Math.abs(x.value-t.expected[x.id].value)<=t.expected[x.id].tolerance&&(!compiled.classifiers.has(x.id)||x.category===t.expected[x.id].category)}));}
 catch{return {success:true,mode:'simulation',method:{id:m.id,version:m.latest,name:d.name},caseIndex:arg.caseIndex,inputs,results:[],passed:false,calculationFailed:true};}
 return {success:true,mode:'simulation',method:{id:m.id,version:m.latest,name:d.name},caseIndex:arg.caseIndex,inputs,results,passed:results.every(x=>x.passed),calculationFailed:false};
}

// Manually entered synthetic values are not a publication, validation, or clinical result.
// No patient identifiers, arbitrary formula, expected value, or clinical flags are accepted.
export function runSimulationInput(book,a,arg){
 clinical(a);object(arg,'Parameter simulasi tidak valid.');
 check(Object.keys(arg).length===4&&['methodId','version','input','syntheticConfirmed'].every(k=>own(arg,k)),'Simulasi manual hanya menerima metode, versi, pengukuran dan konfirmasi sintetis.');
 check(arg.syntheticConfirmed===true,'Konfirmasi bahwa seluruh nilai adalah data sintetis diperlukan.');
 const {m,v}=methodAt(book,arg.methodId,arg.version);
 check(m.latest===arg.version,'Versi simulasi telah berubah. Muat ulang daftar metode.');
 const compiled=validateDefinition(v.definition),{d}=compiled;
 const input=verifyInputs(arg.input,d.fields);
 const results=calculateDefinition(compiled,input);
 const inputs=d.fields.map(f=>({label:f.label,unit:f.unit,value:input[f.id]}));
 return {success:true,mode:'simulation',synthetic:true,method:{id:m.id,version:m.latest,name:d.name},inputs,results};
}

// Read-only reference catalog: current draft and currently active version only.
// The catalog exposes definitions, not patient inputs, admin identities, audit events or stored test inputs.
function formulaMetadata(m,version){
 const v=m.versions.get(version),base={id:m.id,version,latest:m.latest,active:m.active,
  isLatest:version===m.latest,isActive:version===m.active,name:v.definition.name,category:methodCategory(v.definition)};
 try{
  const compiled=validateDefinition(v.definition),{d}=compiled;
  const checks=testAll(compiled),passed=checks.filter(t=>t.passed).length,enough=enoughTests(d);
  const clinicalAvailable=version===m.active&&!reviewRequired(d)&&enough&&passed===checks.length;
  const status=clinicalAvailable?'active':trainingOnly(d)||demoSources(d)?'simulation_only':pendingSources(d)?'source_pending':
   version===m.active?'blocked':v.publishedAt?'inactive':!enough||passed!==checks.length?'blocked':'draft';
  return {compiled,meta:{...base,group:d.group,sexOptions:methodSexOptions(d),ageRange:methodAgeRange(d),ageInterval:methodAgeInterval(d),clinicalAvailable,
   status,testCount:checks.length,testsPassed:passed,enoughTests:enough,publishedAt:v.publishedAt??null,
   sourceNames:d.sources.map(s=>s.title+' — '+s.author)}};
 }catch(e){
  if(!(e instanceof AppError))throw e;
  return {compiled:null,meta:{...base,group:'',sexOptions:[],ageRange:null,ageInterval:null,clinicalAvailable:false,status:'invalid',
   testCount:0,testsPassed:0,enoughTests:false,publishedAt:v.publishedAt??null,sourceNames:[]}};
 }
}
export function formulaCatalog(book,a){
 clinical(a);
 const methods=[];
 for(const m of registry(book).methods.values()){
  methods.push(formulaMetadata(m,m.latest).meta);
  if(m.active!==null&&m.active!==m.latest)methods.push(formulaMetadata(m,m.active).meta);
 }
 return {success:true,methods,methodCount:new Set(methods.map(m=>m.id)).size};
}
export function formulaDetail(book,a,arg){
 clinical(a);object(arg,'Parameter katalog rumus tidak valid.');
 check(Object.keys(arg).length===2&&own(arg,'methodId')&&own(arg,'version'),'Katalog hanya menerima ID metode dan versi.');
 const {m}=methodAt(book,arg.methodId,arg.version);
 check(arg.version===m.latest||arg.version===m.active,'Versi katalog telah berubah. Muat ulang katalog rumus.');
 const {meta,compiled}=formulaMetadata(m,arg.version);
 check(compiled,'Definisi metode tidak valid. Hubungi administrator.');
 const {d}=compiled;
 // Full formulas and exact lookup tables are needed to interpret ref() and select encodings.
 return {success:true,method:meta,reference:{scope:d.scope,notes:d.notes,fields:d.fields,sources:d.sources,eligibility:d.eligibility,tables:d.tables,outputs:d.outputs,classifications:d.classifications}};
}
