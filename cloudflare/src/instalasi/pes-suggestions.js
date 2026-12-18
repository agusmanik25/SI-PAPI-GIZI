// Only canonical catalog terms and fixed indicator categories leave the server.
// Never echo free-text historical PES, patient identifiers, or clinical values.
const normalize=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const E=[
 ['Penurunan nafsu makan',/nafsu makan.*(turun|kurang|menurun)|penurunan nafsu makan|anoreksia/i],
 ['Mual dan/atau muntah',/\bmual\b|\bmuntah\b/i],
 ['Kesulitan menelan',/disfagia|kesulitan menelan|sulit menelan/i],
 ['Kesulitan mengunyah',/kesulitan mengunyah|sulit mengunyah/i],
 ['Peningkatan kebutuhan metabolik',/peningkatan kebutuhan metabolik|hipermetabol/i],
 ['Hambatan akses makanan',/akses makanan|ketersediaan makanan/i],
 ['Keterbatasan pengetahuan gizi',/pengetahuan.*(kurang|terbatas)|kurang.*pengetahuan/i],
 ['Gangguan fungsi gastrointestinal',/gangguan.*(gastrointestinal|pencernaan)|diare|konstipasi/i],
 ['Hambatan penerimaan makanan',/tidak suka makanan|penerimaan makanan/i]
];
const S=[
 ['Asupan makanan dibandingkan kebutuhan',/asupan|intake|food recall|sisa makanan/i],
 ['Perubahan berat badan',/berat badan|\bbb\b|weight/i],
 ['Indeks massa tubuh (IMT)',/\bimt\b|\bbmi\b/i],
 ['Temuan pemeriksaan fisik/klinis',/edema|atrofi|massa otot|fisik klinis|disfagia|mual|muntah/i],
 ['Hasil pemeriksaan biokimia',/albumin|hemoglobin|\bhb\b|glukosa|laboratorium|biokimia|kolesterol|trigliserida/i],
 ['Riwayat dan pola makan',/pola makan|frekuensi makan|riwayat makan/i],
 ['Pengukuran antropometri',/antropometri|lingkar lengan|\blila\b/i]
];
export const indicatorTypes=S.map(([v])=>v);
export const etiologyTypes=E.map(([v])=>v);
export function rankPES(catalog,rows){
 const aliases=new Map();
 for(const item of catalog){
  for(const key of [item.nama,`[${item.kode}] ${item.nama}`]){
   const k=normalize(key);aliases.set(k,aliases.has(k)?null:item);
  }
 }
 const ranked=new Map(),groups=new Map();
 const add=(map,key,recency)=>{const prev=map.get(key)||{n:0,recency:-1};map.set(key,{n:prev.n+1,recency:Math.max(prev.recency,recency)});};
 const sort=map=>[...map].sort((a,b)=>b[1].n-a[1].n||b[1].recency-a[1].recency||a[0].localeCompare(b[0])).map(([k])=>k);
 rows.forEach((raw,index)=>{
  for(const d of String(raw??'').split(' | ')){
   const pes=d.replace(/ \[Evaluasi: (?:Diagnosis baru|Belum teratasi|Membaik|Teratasi|Tidak dapat dinilai)\]$/,'');
   const parsed=pes.match(/^(.+?)\s+(?:berkaitan dengan|disebabkan oleh)\s+(.+?)(?:\s+(?:ditandai dengan|yang dibuktikan dengan)\s+(.+))?$/i);
   const term=aliases.get(normalize(parsed?parsed[1]:pes));if(!term)continue;
   add(ranked,term.kode,index);
   if(!groups.has(term.kode))groups.set(term.kode,{e:new Map(),s:new Map()});
   const group=groups.get(term.kode);
   for(const [label,pattern] of E)if(parsed&&pattern.test(parsed[2]))add(group.e,label,index);
   for(const [label,pattern] of S)if(parsed?.[3]&&pattern.test(parsed[3]))add(group.s,label,index);
  }
 });
 const byProblem=Object.fromEntries([...groups].map(([code,g])=>[code,{etiologies:sort(g.e),indicators:sort(g.s)}]));
 return {problems:sort(ranked).map(code=>{const t=catalog.find(x=>x.kode===code);return {kode:t.kode,nama:t.nama};}),byProblem,etiologies:etiologyTypes,signs:indicatorTypes};
}
