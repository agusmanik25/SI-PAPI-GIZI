// Offline engineering QA ONLY. Never import this module in Worker or clinical UI.
// A strictly shaped CSV is not evidence of clinical validity or license.
export const FENTON_PUBLIC_SHA256='eb319fed8bbd4137c9249904d4e4aef579f7a074b605e5217dac0c5d347c7d26';
export const FENTON_MAX_DAY=350;
export const FENTON_METRICS=Object.freeze({
  w:Object.freeze({measure:'weight',unit:'g',minDay:158,label:'Berat badan'}),
  l:Object.freeze({measure:'length',unit:'cm',minDay:165,label:'Panjang badan'}),
  h:Object.freeze({measure:'head_circ',unit:'cm',minDay:158,label:'Lingkar kepala'})
});
const numPattern=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const fail=(msg)=>{throw new Error(msg)};
function number(s){if(!numPattern.test(s)||!Number.isFinite(Number(s)))fail('Nilai numerik CSV tidak sah');return Number(s);}
function fields(line){
  // This format has only simple tokens, optionally double-quoted; no embedded commas/newlines.
  const c=line.split(','); if(c.length!==9)fail('CSV harus mempunyai 9 kolom');
  return c.map(v=>{if(/^"[^"]*"$/.test(v))return v.slice(1,-1);if(v.includes('"'))fail('Kutipan CSV tidak sah');return v});
}
export function parseFentonPublicCSV(csv){
  if(typeof csv!=='string'||csv.length<1||csv.length>250000)fail('Ukuran CSV tidak valid');
  const lines=csv.replace(/^\uFEFF/,'').split(/\r?\n/);if(lines.at(-1)==='')lines.pop();
  if(fields(lines.shift()||'').join(',')!=='chart,age,age_units,gender,measure,measure_units,L,M,S')fail('Header CSV tidak sesuai');
  if(lines.length!==1150)fail('Jumlah baris data harus 1.150');
  const index=Object.fromEntries(['M','F'].map(s=>[s,Object.fromEntries(['w','l','h'].map(k=>[k,Object.create(null)]))]));
  for(const line of lines){
    const [chart,age,ageUnit,gender,measure,unit,l,m,s]=fields(line);
    const key=Object.keys(FENTON_METRICS).find(k=>FENTON_METRICS[k].measure===measure);
    if(chart!=='fenton_2025'||ageUnit!=='weeks'||!['f','m'].includes(gender)||!key||unit!==FENTON_METRICS[key].unit)fail('Edisi, jenis kelamin, indikator atau satuan tidak cocok');
    const metric=FENTON_METRICS[key],rawDay=number(age)*7,day=Math.round(rawDay*2)/2;
    if(Math.abs(day-rawDay)>1e-8||day<metric.minDay-.5||day>FENTON_MAX_DAY||(!Number.isInteger(day)&&day!==metric.minDay-.5))fail('Usia tabel tidak sesuai kisi');
    const row=Object.freeze({L:number(l),M:number(m),S:number(s)});
    if(row.M<=0||row.S<=0)fail('M dan S wajib positif');
    const series=index[gender.toUpperCase()][key];if(Object.hasOwn(series,day))fail('Duplikasi usia dalam seri');
    series[day]=row;
  }
  for(const sex of ['M','F'])for(const [k,{minDay}] of Object.entries(FENTON_METRICS)){
    const t=index[sex][k];if(!t[minDay-.5])fail('Titik awal setengah hari tidak lengkap');
    let prev=t[minDay-.5].M;
    for(let d=minDay;d<=FENTON_MAX_DAY;d++){if(!t[d])fail('Hari LMS tidak lengkap');if(t[d].M<prev)fail('Median seri menurun');prev=t[d].M;}
    Object.freeze(t);
  }
  Object.values(index).forEach(Object.freeze);return Object.freeze(index);
}
export function fentonLms(index,sex,k,day){
  const metric=Object.hasOwn(FENTON_METRICS,k)?FENTON_METRICS[k]:null;
  if(!metric||!['M','F'].includes(sex)||!Number.isInteger(day)||day<metric.minDay||day>FENTON_MAX_DAY)return null;
  return index?.[sex]?.[k]?.[day]??null;
}
function validLms(r){return !!r&&[r.L,r.M,r.S].every(Number.isFinite)&&r.M>0&&r.S>0;}
export function fentonValue(r,z){
  if(!validLms(r)||!Number.isFinite(z))return null;
  const {L,M,S}=r;if(L!==0&&1+L*S*z<=0)return null;
  const v=M*Math.exp(L===0?S*z:Math.log1p(L*S*z)/L);
  return Number.isFinite(v)&&v>0?v:null;
}
export function fentonZ(r,value,k){
  if(!validLms(r)||!Number.isFinite(value)||value<=0||!Object.hasOwn(FENTON_METRICS,k))return null;
  const {L,M,S}=r,q=Math.log(value/M);
  let z=L===0?q/S:Math.expm1(L*q)/(L*S);
  // Fenton growth: restricted LMS for weight beyond ±3 SD; plain LMS PB/LK.
  if(k==='w'){
    const lo=fentonValue(r,-3),lo2=fentonValue(r,-2),hi=fentonValue(r,3),hi2=fentonValue(r,2);
    if([lo,lo2,hi,hi2].some(v=>v===null)||lo2<=lo||hi<=hi2)return null;
    if(value<lo)z=-3+(value-lo)/(lo2-lo);
    else if(value>hi)z=3+(value-hi)/(hi-hi2);
  }
  if(!Number.isFinite(z))return null;
  if(Math.abs(z-Math.round(z))<1e-12)z=Math.round(z);
  return z;
}
// Normal CDF approximation; absolute error about 7.5e-8 in probability.
export function fentonPercentile(z){
  if(!Number.isFinite(z))return null;
  if(z===0)return 50;
  const a=Math.abs(z),t=1/(1+.2316419*a);
  const tail=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return 100*(z<0?tail:1-tail);
}
export function fentonTestPoint(index,sex,k,gaDays,ageDays,value,unit){
  if(!Object.hasOwn(FENTON_METRICS,k)||!['M','F'].includes(sex))return {reason:'Jenis kelamin atau indikator tidak valid'};
  if(!Number.isInteger(gaDays)||gaDays<154||gaDays>=259||!Number.isSafeInteger(ageDays)||ageDays<=0)return {reason:'Hanya simulasi pertumbuhan setelah lahir pada prematur; bukan ukuran saat lahir'};
  if(unit!==FENTON_METRICS[k].unit)return {reason:'Satuan salah'};
  if(!Number.isFinite(value)||value<=0)return {reason:'Ukuran tidak valid atau belum diukur'};
  const day=gaDays+ageDays,r=fentonLms(index,sex,k,day);
  if(!r)return {reason:'PMA di luar cakupan LMS'};
  const z=fentonZ(r,value,k);
  if(z===null)return {reason:'Hasil numerik tidak tersedia'};
  return {day,z,p:fentonPercentile(z),M:r.M,status:'SIMULASI_PUBLIK_BELUM_TERVERIFIKASI'};
}
export function auditFenton(index){
  let rows=0,checks=0,maxError=0;
  const confirm=(actual,expected)=>{if(!Number.isFinite(actual)||Math.abs(actual-expected)>1e-8)fail('Uji matematika tidak cocok');checks++;maxError=Math.max(maxError,Math.abs(actual-expected));};
  for(const sex of ['M','F'])for(const [k,{minDay}] of Object.entries(FENTON_METRICS)){
    for(let d=minDay-.5;d<=FENTON_MAX_DAY;d=d===minDay-.5?minDay:d+1){
      const r=index[sex][k][d];rows++;
      for(let z=-3;z<=3;z++)confirm(fentonZ(r,fentonValue(r,z),k),z);
      if(k==='w'){
        const lo=fentonValue(r,-3),hi=fentonValue(r,3),dxLo=fentonValue(r,-2)-lo,dxHi=hi-fentonValue(r,2);
        confirm(fentonZ(r,hi+dxHi,k),4);
        // Keep the inverse test positive, including the smallest infants.
        const delta=Math.min(1,lo/(2*dxLo));
        confirm(fentonZ(r,lo-delta*dxLo,k),-3-delta);
      }
    }
  }
  return {rows,checks,maxError};
}
