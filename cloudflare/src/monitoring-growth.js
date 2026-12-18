import { WHO } from './monitoring-who.js';

// Numerical limits are technical guards, not clinical eligibility or normal ranges.
// WHO expanded tables include completed month 60 (day 1856). The WHO Anthro
// survey package uses age <60 months; do not conflate survey eligibility with this table.
export const WHO_MAX_DAY=1856;
export const WHO_HEIGHT_DAY=731;
export function growthNumber(value) {
  if (typeof value==='string' && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return null;
  if (typeof value!=='number' && typeof value!=='string') return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>=0?n:null;
}
export function growthDate(s) {
  return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}
export function growthToday(now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(p=>[p.type,p.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
}
export function growthDays(a,b) {
  return growthDate(a)&&growthDate(b)?(Date.parse(b)-Date.parse(a))/86400000:NaN;
}
export function growthContext(f,d) {
  const gw=growthNumber(f.gw),gd=f.gd===''||f.gd==null?0:growthNumber(f.gd);
  if(!['M','F'].includes(f.sex)||!Number.isInteger(gw)||gw<22||gw>44||!Number.isInteger(gd)||gd>6)return null;
  const age=growthDays(f.dob,d);
  if(!Number.isSafeInteger(age)||age<0)return null;
  const ga=gw*7+gd,pma=ga+age,pre=ga<259,corr=pre?pma-280:age;
  // Provisional local policy: 24 months for moderate/late preterm, 36 for <32 wk.
  // No correction for term births; chronological age after the correction window.
  const correctionThrough=ga<224?1095:730;
  const corrected=pre&&corr<=correctionThrough;
  const xc=corrected?corr:age;
  return {ga,age,pma,pre,corr,xc,corrected,correctionThrough,sex:f.sex,
    source:pre&&pma<280?'Fenton':xc>=0&&xc<=WHO_MAX_DAY?'WHO':'',
    height:xc>=WHO_HEIGHT_DAY};
}
export function growthMeasures(e) {
  const result={};
  for(const [k,max] of [['w',100000],['l',250],['h',100]]) {
    const raw=e[k];
    if(raw===''||raw==null){result[k]=null;continue;}
    const n=growthNumber(raw);
    // Historic blank/zero convention: zero means not recorded, never an actual measurement.
    if(n===null||n>max)return null;
    result[k]=n===0?null:n;
  }
  return result;
}
export function growthLms(key,x) {
  const t=WHO[key];
  if(!t||!Number.isFinite(x)||x<0||x>t.length-1)return null;
  const i=Math.floor(x),f=x-i,a=t[i],b=t[Math.min(i+1,t.length-1)];
  if(!a||!b)return null;
  const [L,M,S]=a.map((v,j)=>v+(b[j]-v)*f);
  return [L,M,S].every(Number.isFinite)&&M>0&&S>0?{L,M,S}:null;
}
export function growthCentile(r,z){
  if(!r||!Number.isFinite(z))return null;
  const {L,M,S}=r,b=1+L*S*z;
  const v=Math.abs(L)<1e-8?M*Math.exp(S*z):b>0?M*Math.pow(b,1/L):NaN;
  return Number.isFinite(v)&&v>0?v:null;
}
function growthErf(x){
  const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);
  return x>=0?y:-y;
}
export function growthZ(r,v,k){
  if(!r||!Number.isFinite(v)||v<=0)return null;
  const {L,M,S}=r;
  if(![L,M,S].every(Number.isFinite)||M<=0||S<=0)return null;
  let z=Math.abs(L)<1e-8?Math.log(v/M)/S:Math.expm1(L*Math.log(v/M))/(L*S);
  // WHO weight-based indicators use fixed SD spacing outside +/-3.
  if(['w','wl','bm'].includes(k)){
    const lo=growthCentile(r,-3),hi=growthCentile(r,3);
    if(lo===null||hi===null)return null;
    if(v<lo)z=-3+(v-lo)/(growthCentile(r,-2)-lo);
    else if(v>hi)z=3+(v-hi)/(hi-growthCentile(r,2));
  }
  if(!Number.isFinite(z))return null;
  // Absorb floating-point error at exact integer SD boundaries, never round display values for classification.
  if(Math.abs(z-Math.round(z))<1e-12)z=Math.round(z);
  const [min,max]={w:[-6,5],l:[-6,6],h:[-5,5],wl:[-5,5],bm:[-5,5]}[k]||[-5,5];
  return {z,M,p:Math.abs(z)<=3?50*(1+growthErf(z/Math.SQRT2)):null,flag:z<min||z>max};
}
export function growthClass(k,o){
  if(!o||o.flag||!Number.isFinite(o.z))return '';
  const z=o.z;
  if(k==='w')return z< -3?'BB sangat kurang':z< -2?'BB kurang':z<=1?'BB normal':'Risiko BB lebih';
  if(k==='l')return z< -3?'Sangat pendek':z< -2?'Pendek':z<=3?'Normal':'Tinggi';
  if(k==='wl'||k==='bm')return z< -3?'Gizi buruk':z< -2?'Gizi kurang':z<=1?'Gizi baik':z<=2?'Berisiko gizi lebih':z<=3?'Gizi lebih':'Obesitas';
  return ''; // LK/U has no nutrition category in Permenkes 2/2020.
}
export function growthWeightLengthLms(sex,l,height){
  // Direct WHO expanded LMS tables for length and height, both at 0.1 cm.
  // Fractional measurements interpolate only between adjacent official rows.
  if(!['M','F'].includes(sex)||!Number.isFinite(l)||
    (height?(l<65||l>120):(l<45||l>110)))return null;
  const x=(l-(height?65:45))*10;
  return growthLms((height?'BBTB':'BBPB')+sex,Math.round(x*1e8)/1e8);
}
export function growthEvaluate(f,e){
  const c=growthContext(f,e.d),m=growthMeasures(e);
  if(!c||!m)return null;
  const r={...c,m,w:null,l:null,h:null,wl:null,bm:null};
  if(c.source!=='WHO')return r; // Fenton image only; no verified sex-specific numerical LMS.
  const k=c.sex,d=c.xc,kg=m.w===null?null:m.w/1000;
  for(const [metric,key,value] of [['w','BBU',kg],['l','TBU',m.l],['h','LKU',m.h]]){
    if(value!==null)r[metric]=growthZ(growthLms(key+k,d),value,metric);
  }
  if(kg!==null&&m.l!==null){
    r.wl=growthZ(growthWeightLengthLms(k,m.l,c.height),kg,'wl');
    r.bm=growthZ(growthLms('IMTU'+k,d),kg/((m.l/100)**2),'bm');
  }
  return r;
}
export function growthColumns(f,e){
  const c=growthEvaluate(f,e);
  if(!c)return {pma:'',xc:'',zw:'',zl:'',zh:'',zwl:'',zs:''};
  const nz=o=>o&&!o.flag?+o.z.toFixed(2):'';
  // Keep existing PB/U and BB/PB column semantics: no TB/U or BB/TB persisted under a wrong heading.
  const cols={pma:+(c.pma/7).toFixed(1),xc:c.xc>=0?c.xc:'',
    zw:nz(c.w),zl:c.height?'':nz(c.l),zh:nz(c.h),zwl:c.height?'':nz(c.wl),zs:''};
  if([cols.zw,cols.zl,cols.zh,cols.zwl].some(v=>v!==''))cols.zs='WHO';
  return cols;
}

// Fenton 2025 official Boys/Girls chart, rendered at 1224 × 1584.
// Axis anchors measured on the two original downloadable PDFs, NOT LMS data.
// Keep this visual mapping separate from all numerical clinical scores.
export const FENTON_VISUAL=Object.freeze({
  width:1224,height:1584,x22:162.5,x50:1092,
  cm60:73.5,cm15:746.5,kg0:1419.5,kg65:447,
  minDay:{w:158,l:165,h:158},maxDay:350,
  // Preserve the source and logo in the lower chart; no overlays over attribution.
  protectedRegions:[[759,1254,1093,1421],[996,1196,1093,1254],[449,1389,696,1421]]
});
export function growthFentonPlot(p,k){
  const g=FENTON_VISUAL;
  if(!p||!p.pre||!['M','F'].includes(p.sex)||!Object.hasOwn(g.minDay,k)||!Number.isInteger(p.pma))return {reason:'Bukan pemantauan prematur'};
  const v=p.m?.[k];
  if(v===null||v===undefined)return {reason:'Belum diukur'};
  if(p.pma<g.minDay[k]||p.pma>g.maxDay)return {reason:'PMA di luar cakupan kurva'};
  if(!Number.isFinite(v)||(k==='w'?(v<=0||v>6500):(v<15||v>60)))return {reason:'Ukuran di luar sumbu gambar'};
  const x=g.x22+(g.x50-g.x22)*(p.pma-154)/196;
  const y=k==='w'?g.kg0-(g.kg0-g.kg65)*v/6500:g.cm60+(g.cm15-g.cm60)*(60-v)/45;
  if(g.protectedRegions.some(([a,b,c,d])=>x>=a&&x<=c&&y>=b&&y<=d))return {reason:'Area keterangan sumber pada gambar'};
  return {x,y};
}
export function growthFentonSegmentClear(a,b){
  // Liang-Barsky intersection test: do not cover official chart attribution.
  for(const [xmin,ymin,xmax,ymax] of FENTON_VISUAL.protectedRegions){
    const dx=b.x-a.x,dy=b.y-a.y;
    let lo=0,hi=1;
    for(const [p,q] of [[-dx,a.x-xmin],[dx,xmax-a.x],[-dy,a.y-ymin],[dy,ymax-a.y]]){
      if(p===0){if(q<0){lo=1;hi=0;break;}continue;}
      const t=q/p;
      if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
    }
    if(lo<=hi)return false;
  }
  return true;
}
