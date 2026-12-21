// Return only fixed, non-patient-specific topics recognized in authorised DIET history.
// These are editing aids, never prescribed targets, clinical findings or recommendations.
const fields={
  pagtGoals:['Tujuan dan target intervensi',[
    ['Pemenuhan kebutuhan energi dan zat gizi',/pemenuhan kebutuhan|memenuhi kebutuhan|kebutuhan energi|kebutuhan zat gizi/i],
    ['Pemantauan berat badan',/berat badan|\bbb\b/i],
    ['Pemantauan asupan makanan',/asupan makanan|asupan gizi|intake/i],
    ['Pemantauan toleransi diet',/toleransi diet|toleransi makanan/i]
  ]],
  pagtRoute:['Bentuk, rute, jadwal dan frekuensi pemberian diet',[
    ['Makanan Biasa',/\bmakanan biasa\b/i],['Makanan Lunak',/\bmakanan lunak\b/i],
    ['Makanan Saring',/\bmakanan saring\b/i],['Makanan Cair',/\bmakanan cair\b/i],['Nutrisi Enteral Komersial',/\bnutrisi enteral komersial\b/i],['Nutrisi Parenteral',/\bnutrisi parenteral\b/i],
    ['Oral',/\boral\b/i],['Enteral (NGT/OGT)',/\b(?:ngt|ogt)\b/i],['Enteral (PEG)',/\bpeg\b/i],
    ['Parenteral / Intravena',/\b(?:parenteral|intravena)\b/i]
  ]],
  pagtEducation:['Edukasi / konseling dan koordinasi pelayanan',[
    ['Edukasi pengaturan pola makan',/pola makan|jadwal makan|frekuensi makan/i],
    ['Edukasi pemilihan makanan',/pemilihan makanan|jenis makanan|bahan makanan/i],
    ['Edukasi kepatuhan diet',/kepatuhan diet|penerapan diet/i],
    ['Koordinasi dengan tim pelayanan',/koordinasi|kolaborasi/i],
    ['Edukasi terkait asupan cairan',/asupan cairan|kebutuhan cairan/i]
  ]],
  pagtMonitoring:['Indikator, target, jadwal monitoring dan evaluasi',[
    ['Antropometri – berat badan',/berat badan|\bbb\b/i],['Antropometri – IMT',/\bimt\b/i],
    ['Biokimia – hasil laboratorium',/biokimia|laboratorium/i],
    ['Biokimia – hemoglobin',/hemoglobin|\bhb\b/i],['Biokimia – gula darah',/gula darah|glukosa|\bgds\b/i],
    ['Fisik/Klinis – toleransi diet',/toleransi diet|toleransi makanan/i],
    ['Fisik/Klinis – keluhan gastrointestinal',/mual|muntah|diare|konstipasi|gastrointestinal/i],
    ['Asupan Gizi – asupan makanan',/asupan makanan|asupan gizi|intake|sisa makanan/i],
    ['Asupan Gizi – asupan energi dan zat gizi',/asupan energi|asupan protein|asupan zat gizi/i]
  ]],
  pagtFollow:['Evaluasi asuhan sebelumnya / tindak lanjut',[
    ['Evaluasi ulang asupan',/evaluasi.*asupan|asesmen ulang.*asupan/i],
    ['Evaluasi ulang toleransi diet',/evaluasi.*toleransi|pantau.*toleransi/i],
    ['Peninjauan kembali rencana diet',/tinjau.*diet|evaluasi.*diet|penyesuaian.*diet/i],
    ['Koordinasi tindak lanjut',/koordinasi|kolaborasi/i],
    ['Asesmen lanjutan',/asesmen lanjutan|asesmen ulang/i]
  ]]
};
export function rankIntervention(rows){
 const ranks=Object.fromEntries(Object.keys(fields).map(k=>[k,new Map()]));
 rows.forEach((raw,index)=>{
   if(typeof raw!=='string')return;
   const pieces=raw.split(' | ');
   for(const [id,[prefix,options]] of Object.entries(fields)){
     const section=pieces.filter(x=>x.startsWith(prefix+': ')).map(x=>x.slice(prefix.length+2)).join(' ');
     if(!section)continue;
     for(const [label,pattern] of options){if(pattern.test(section)){
       const previous=ranks[id].get(label)||{n:0,index:-1};
       ranks[id].set(label,{n:previous.n+1,index});
     }}
   }
 });
 return Object.fromEntries(Object.entries(ranks).map(([id,list])=>[id,[...list].sort((a,b)=>b[1].n-a[1].n||b[1].index-a[1].index||a[0].localeCompare(b[0])).map(([label])=>label)]));
}
