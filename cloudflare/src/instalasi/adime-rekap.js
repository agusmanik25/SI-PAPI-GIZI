// Read-only projection of stored ADIME snapshots. Never re-evaluate nutrition or diagnosis.
export const ADIME_REKAP_NAMES=Object.freeze(['Rekap_ADIME','Rekap_Laboratorium']);
export function rekapDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
 const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:null;
}
export const rekapSerialDate=v=>rekapDate(v)?(Date.parse(v+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000:null;
export function rekapNum(v){
 if(v===null||v===undefined||v===''||typeof v==='boolean')return null;
 if(typeof v==='string'&&!/^-?\d+(?:\.\d+)?$/.test(v.trim()))return null;
 return typeof v==='number'||typeof v==='string'?Number.isFinite(Number(v))?Number(v):null:null;
}
const careLabels=[['dietDewasa',''],['pagtGoals','Tujuan dan target intervensi'],['pagtRoute','Bentuk, rute, jadwal dan frekuensi pemberian diet'],['pagtEducation','Edukasi / konseling dan koordinasi pelayanan'],['pagtMonitoring','Indikator, target, jadwal monitoring dan evaluasi'],['pagtFollow','Evaluasi asuhan sebelumnya / tindak lanjut']];
export function splitRekapCare(raw){
 if(typeof raw!=='string'||!raw||raw==='-'||raw.length>2000)return null;
 const labels=careLabels.slice(1),plan=Object.fromEntries(careLabels.map(([k])=>[k,'']));
 const parts=raw.split(' | ');let last=-1,seen=false;
 for(const [i,p] of parts.entries()){
  const index=labels.findIndex(([,l])=>p.startsWith(l+': '));
  if(index<0){if(i!==0||!p||labels.some(([,l])=>p.includes(l+': ')))return null;plan.dietDewasa=p;continue;}
  const [key,label]=labels[index],value=p.slice(label.length+2);
  if(index<=last||!value||value!==value.trim()||labels.some(([,l])=>value.includes(l+': ')))return null;
  last=index;seen=true;plan[key]=value;
 }
 if(!seen||plan.dietDewasa!==plan.dietDewasa.trim())return null;
 return [plan.dietDewasa,...labels.filter(([k])=>plan[k]).map(([k,l])=>l+': '+plan[k])].filter(Boolean).join(' | ')===raw?plan:null;
}
export function rekapLabs(raw){
 if(typeof raw!=='string'||!raw||raw==='-')return [];
 const parts=raw.split(' | '),revision=parts.find(v=>/^Versi referensi: [^|]+$/.test(v))?.slice(17)||'';
 return parts.filter(v=>!v.startsWith('Versi referensi: ')).map(part=>{
  // Recognize only exact serializer shape; unknown/free text remains intact and unclassified.
  const match=part.match(/^([^:]+): (-?\d+(?:\.\d+)?) ([^()]+) \((rujukan (?:belum diisi|(?:\d+(?:\.\d+)?|—)–(?:\d+(?:\.\d+)?|—)|[≥≤] \d+(?:\.\d+)?); ([^;()]+)(?:; sumber ([^()]+))?|tanpa klasifikasi rujukan)\)$/);
  if(!match)return {name:null,value:null,unit:null,min:null,max:null,status:'Catatan asli / tidak terstruktur',source:null,raw:part};
  const [,name,n,unit,ref,status,source]=match;const bounds=ref.match(/^rujukan (\d+(?:\.\d+)?|—)–(\d+(?:\.\d+)?|—);/);
  const min=bounds?rekapNum(bounds[1]):rekapNum(ref.match(/^rujukan ≥ (\d+(?:\.\d+)?);/)?.[1]);
  const max=bounds?rekapNum(bounds[2]):rekapNum(ref.match(/^rujukan ≤ (\d+(?:\.\d+)?);/)?.[1]);
  return {name,value:rekapNum(n),unit:unit.trim(),min,max,status:status||ref,source:source||revision||null,raw:part};
 });
}
const methodNames={'manual':'Manual / belum dinilai','schofield-w':'Schofield (BB)','schofield-wh':'Schofield (BB + TB)'};
const makeSheet=(name,head,rows,dates=[])=>({name,rows:[head,...rows],dates,headerRow:0});
const asText=v=>v==null||v==='-'?null:String(v);
const idHead=['ID asesmen','No. RM','Kelompok','Tanggal asesmen'];
const indexNames=['BB/U','PB/U','TB/U','BB/PB','BB/TB','IMT/U'];
const indexHeaders=indexNames.flatMap(k=>['Z '+k,'Kategori '+k,'Flag '+k]);
const measureHead=['BB (kg)','PB/TB (cm)','Jenis pengukuran','IMT dewasa (kg/m²)','BBI dewasa (kg)','Status gizi terdokumentasi','Acuan manual','Indeks/Z-score anak (snapshot)','Acuan otomatis','Catatan acuan','Biokimia asli','Fisik klinis asli'];
const intHead=['Diet','Tujuan intervensi','Bentuk/rute/jadwal','Edukasi/koordinasi','Metode energi','Usia estimasi dewasa (tahun)','Versi estimasi','Faktor aktivitas','Faktor stres','BMR/REE (kkal/hari)','Energi dasar (kkal/hari)','Target energi (kkal/hari)','Protein (g/hari)','Lemak (g/hari)','Karbohidrat (g/hari)','Cairan (mL/hari)','Total makro (kkal/hari)','Selisih (kkal/hari)','Protein (kkal)','Lemak (kkal)','Karbohidrat (kkal)','Protein (%)','Lemak (%)','Karbohidrat (%)','Total makro (%)','Mode target','Mode karbohidrat','Dasar protein','Faktor protein','Berat dasar protein (kg)','Sumber dasar protein','Dasar target manual anak','Catatan estimasi','Sumber energi petugas (mode)','Dasar metode','Persamaan khusus','Variabel digunakan','Parameter bebas','Catatan petugas','Konfirmasi petugas','Catatan DIET asli','Pemisahan catatan'];
export function rekapSheets(records,{database=false}={}){
 const items=records.map((r,i)=>{
  const child=r.kelompok==='anak',a=r.estimasi,e=r.pediatricEstimate,m=a?.macro,cm=e?.macro,c=a?.source?.config,an=e?.anthro;
  const id=r.assessmentId||('EKSPOR-'+(i+1)),key=[id,String(r.noRM??''),child?'Anak':'Dewasa',rekapDate(r.tglAssesment)],plan=splitRekapCare(r.diet);
  const identity=[r.nama,r.ruangan,r.jenisKelamin||r.jk,rekapDate(r.tglLahir),rekapDate(r.tglMasukRS),rekapNum(r.usia??a?.usia),rekapNum(r.usiaBulan),rekapNum(r.usiaHari),r.nutrisionis,child?(r.uat===true?'Ya':r.workflowMode==='clinical'&&r.uat===false?'Tidak':null):null,r.assessmentId?'Sumber':'ID sementara ekspor'];
  const indices=an?.indices?.map(q=>q.index+': '+(q.z===null?'Tidak tersedia':q.z.toFixed(2)+' SD'+(q.category?' — '+q.category:''))+(q.flag?' (ekstrem)':'')).join(' | ')||null;
  const measures=[rekapNum(r.bb),rekapNum(r.tb),child?r.measure:'TB',child?null:rekapNum(r.imt),child?null:rekapNum(r.bbi),asText(r.statusGizi),child?asText(r.statusSource):null,indices,an?.reference||null,an?.note||null,asText(r.biokimia),asText(r.fisikKlinis),...indexNames.flatMap(k=>{const q=an?.indices?.find(i=>i.index===k);return [q?.z??null,q?.category||null,q?.flag?'Ekstrem':null];})];
  const vals=[plan?.dietDewasa||null,plan?.pagtGoals||null,plan?.pagtRoute||null,plan?.pagtEducation||null,child?methodNames[e?.method]||null:a?.metodeBMR||null,child?null:a?.usia??null,child?e?.version??null:a?.version??null,child?null:a?.aktivitas??null,child?null:a?.faktorStres??null,child?e?.bmr??null:a?.bmr??null,child?null:m?.estimate??null,child?e?.target??null:m?.target??null,child?e?.protein??null:m?.protein?.gram??null,child?e?.fat??null:m?.fat?.gram??null,child?e?.carb??null:m?.carb?.gram??null,child?e?.fluid??null:a?.air??null,child?e?.total??null:m?.total?.kcal??null,child?e?.delta??null:m?.delta??null,child?cm?.protein?.kcal??null:m?.protein?.kcal??null,child?cm?.fat?.kcal??null:m?.fat?.kcal??null,child?cm?.carb?.kcal??null:m?.carb?.kcal??null,child?cm?.protein?.percent??null:m?.protein?.percent??null,child?cm?.fat?.percent??null:m?.fat?.percent??null,child?cm?.carb?.percent??null:m?.carb?.percent??null,child?cm?.total?.percent??null:m?.total?.percent??null,child?(e?.targetSource?.mode==='perkg'?'perkg':cm?'manual':null):m?.config?.energyMode??null,child?cm?.config?.balance??null:m?.config?.balance??null,child?cm?.proteinBasis?.mode??null:m?.proteinBasis?.mode??null,child?cm?.proteinBasis?cm.config.protein.value:null:m?.proteinBasis?m.config.protein.value:null,child?cm?.proteinBasis?.weight??null:m?.proteinBasis?.weight??null,child?cm?.proteinBasis?.source??null:m?.proteinBasis?.source??null,child?e?.basis||null:null,child?null:a?.notes??null,c?.mode??null,c?.basis??null,c?.expression??null,a?.source?.inputs?Object.entries(a.source.inputs).map(([k,v])=>k+'='+v).join('; '):null,c?.parameters?Object.entries(c.parameters).map(([k,v])=>k+'='+v).join('; '):null,c?.note??null,c?.confirmed===true?'Diperiksa petugas':null,asText(r.diet),plan?'Label asli dikenali':'Tidak dapat dipisahkan; lihat teks asli'];
  const monitoring=[plan?.pagtMonitoring||null,plan?.pagtFollow||null,plan?null:asText(r.diet)];
  return {key,identity,measures,vals,monitoring,diagnosis:asText(r.diagnosisGizi),status:child?e&&[e.bmr,e.target,e.fluid,e.protein,e.fat,e.carb].some(v=>v!=null)?'Estimasi pediatrik tersedia':'Belum diisi':a?'Tersedia':'Belum tersedia',labs:rekapLabs(r.biokimia)};
 });
 const identityHead=['Nama pasien','Ruangan','Jenis kelamin','Tanggal lahir','Tanggal masuk','Usia (tahun)','Usia (bulan)','Usia (hari)','Nutrisionis','Data UAT','Identitas'];
 const labHead=['ID hasil','ID asesmen','No. RM','Tanggal asesmen','Jenis pemeriksaan','Hasil','Satuan','Min rujukan','Maks rujukan','Sumber/versi','Status terdokumentasi','Teks asli'];
 const labs=makeSheet(database?'Rekap_Laboratorium':'Laboratorium',labHead,items.flatMap(x=>x.labs.map((l,i)=>[x.key[0]+'-L'+(i+1),x.key[0],x.key[1],x.key[3],l.name,l.value,l.unit,l.min,l.max,l.source,l.status,l.raw])),[3]);
 if(database)return [makeSheet('Rekap_ADIME',[...idHead,...identityHead,...measureHead,...indexHeaders,'Diagnosis PES','Estimasi tersimpan',...intHead,'Monitoring','Evaluasi/tindak lanjut','Catatan M-E asli'],items.map(x=>[...x.key,...x.identity,...x.measures,x.diagnosis,x.status,...x.vals,...x.monitoring]),[3,7,8]),labs];
 return [
  makeSheet('Rekap ADIME',[...idHead,...identityHead,...measureHead.slice(0,10),'Diagnosis PES','Estimasi tersimpan'],items.map(x=>[...x.key,...x.identity,...x.measures.slice(0,10),x.diagnosis,x.status]),[3,7,8]),
  makeSheet('Asesmen',[...idHead,...measureHead,...indexHeaders],items.map(x=>[...x.key,...x.measures]),[3]),
  makeSheet('Diagnosis',[...idHead,'Diagnosis PES asli'],items.map(x=>[...x.key,x.diagnosis]),[3]),
  makeSheet('Intervensi',[...idHead,'Estimasi tersimpan',...intHead],items.map(x=>[...x.key,x.status,...x.vals]),[3]),
  makeSheet('Monitoring & Evaluasi',[...idHead,'Monitoring','Evaluasi/tindak lanjut','Catatan asli (bila tidak terpisah)'],items.map(x=>[...x.key,...x.monitoring]),[3]),labs];
}
