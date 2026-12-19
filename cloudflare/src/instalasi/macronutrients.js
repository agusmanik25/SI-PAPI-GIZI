import {isCustomEnergy,readStoredEnergySource} from './energy-custom.js';
// Arithmetic simulation only. No clinical targets or treatment rules are added.
export const MACRO_HEADER='SI_PAPI_ESTIMASI_DEWASA_V1';
export const MACRO_KEYS=['protein','fat','carb'];
const factor={protein:4,fat:9,carb:4};
const modes=['gram','kkal','persen'];
const proteinWeightModes=['gkg_bb','gkg_bbi'];
export function proteinWeightBasis(mode,weights={}){
 if(!proteinWeightModes.includes(mode))return null;
 const actual=mode==='gkg_bb',weight=actual?weights.bb:weights.bbi;
 if(typeof weight!=='number'||!Number.isFinite(weight)||weight<=0||weight>(actual?1000:200))throw Error(actual?'BB aktual yang valid diperlukan untuk g/kg BB.':'BBI estimasi Broca yang positif diperlukan untuk g/kg BBI.');
 return {mode,weight,source:actual?'BB aktual (asesmen)':'BBI estimasi Broca (asesmen)'};
}
export function convertMacroUnit(gram,kcal,percent,mode,weights={}){
 if(mode==='gram')return gram;
 if(mode==='kkal')return kcal;
 if(mode==='persen')return percent;
 return gram/proteinWeightBasis(mode,weights).weight;
}
export function describeProteinBasis(m){
 const b=m?.proteinBasis;
 return b?b.source+': '+b.weight.toFixed(2)+' kg × '+m.config.protein.value+' g/kg = '+m.protein.gram.toFixed(2)+' g/hari':'';
}
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function number(v,max,positive=false){
 if(!['number','string'].includes(typeof v)||(typeof v==='string'&&!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim())))throw Error('Data simulasi makronutrien harus berupa angka desimal.');
 const n=Number(v);
 if(!Number.isFinite(n)||n<0||n>max||(positive&&n<=0))throw Error('Data simulasi makronutrien di luar rentang numerik.');
 return n;
}
export function defaultMacro(){return {energyMode:'estimate',balance:'carb',protein:{mode:'persen',value:15},fat:{mode:'persen',value:25}};}
export function normalizeMacro(raw){
 if(raw===undefined)return defaultMacro();
 if(!obj(raw)||!['estimate','manual'].includes(raw.energyMode)||!['carb','manual'].includes(raw.balance))throw Error('Data pengaturan makronutrien tidak valid.');
 const keys=['energyMode','balance','protein','fat',...(raw.energyMode==='manual'?['energy']:[]),...(raw.balance==='manual'?['carb']:[])];
 if(!exact(raw,keys))throw Error('Data pengaturan makronutrien tidak dikenali.');
 const out={energyMode:raw.energyMode,balance:raw.balance};
 if(raw.energyMode==='manual')out.energy=number(raw.energy,1000000,true);
 for(const k of MACRO_KEYS.filter(k=>k!=='carb'||raw.balance==='manual')){
  const v=raw[k];
  if(!exact(v,['mode','value'])||!(k==='protein'?[...modes,...proteinWeightModes]:modes).includes(v.mode))throw Error('Data satuan makronutrien tidak valid.');
  out[k]={mode:v.mode,value:number(v.value,v.mode==='persen'?100:1000000)};
 }
 return out;
}
export function calculateMacro(estimate,raw,weights={}){
 estimate=number(estimate,1000000,true);
 const config=normalizeMacro(raw),target=config.energyMode==='estimate'?estimate:config.energy;
 const proteinBasis=proteinWeightBasis(config.protein.mode,weights),result={};
 for(const k of MACRO_KEYS){
  const v=config[k];
  const kcal=k==='carb'&&config.balance==='carb'?Math.max(0,target-result.protein.kcal-result.fat.kcal):v.mode==='persen'?target*(v.value/100):v.mode==='gram'?v.value*factor[k]:k==='protein'&&proteinBasis?v.value*proteinBasis.weight*factor[k]:v.value;
  result[k]={gram:kcal/factor[k],kcal,percent:kcal/target*100};
 }
 const kcal=MACRO_KEYS.reduce((s,k)=>s+result[k].kcal,0),delta=target-kcal;
 // Numerical tolerance only; both absolute and relative deviations must be small.
 const balanced=Math.abs(delta)<=0.05&&Math.abs(delta/target*100)<=0.01;
 if(![kcal,delta,...MACRO_KEYS.flatMap(k=>Object.values(result[k]))].every(Number.isFinite))throw Error('Data simulasi makronutrien tidak menghasilkan angka valid.');
 return {config,estimate,target,...(proteinBasis?{proteinBasis}:{}),...result,total:{kcal,percent:kcal/target*100},delta,balanced};
}
export function createEstimate(nutrition,context,raw){
 const macro=calculateMacro(nutrition.tdee,raw,{bb:context.bb,bbi:nutrition.bbi});
 if(!macro.balanced)throw Error('Data distribusi makronutrien belum seimbang dengan target energi. Sesuaikan jumlah sebelum menyimpan.');
 return {version:macro.proteinBasis?3:nutrition.source?2:1,...(nutrition.source?{source:nutrition.source}:{}),usia:context.usia,metodeBMR:context.metodeBMR,aktivitas:context.aktivitas,faktorStres:context.faktorStres,bmr:nutrition.bmr,air:nutrition.air,notes:nutrition.notes.join(' '),macro};
}
// Validate stored snapshots without recalculating old or missing historical entries.
export function readEstimate(value){
 if(typeof value!=='string'||value.length>10000)return null;
 try{
  const x=JSON.parse(value);
  if(!obj(x)||![1,2,3].includes(x.version)||!exact(x,['version','usia','metodeBMR','aktivitas','faktorStres','bmr','air','notes','macro',...((x.version===2||x.version===3&&Object.hasOwn(x,'source'))?['source']:[])])||
   !Number.isInteger(x.usia)||x.usia<18||x.usia>130||typeof x.air!=='number'||!Number.isFinite(x.air)||x.air<=0||typeof x.notes!=='string'||x.notes.length>2000)return null;
  const custom=x.version===2||x.version===3&&Object.hasOwn(x,'source');
  if(custom){
   if(!isCustomEnergy(x.metodeBMR)||x.bmr!==null||x.aktivitas!==null||x.faktorStres!==null||!readStoredEnergySource(x.source,x.metodeBMR))return null;
  }else if(!['mifflin','harris'].includes(x.metodeBMR)||![1.2,1.375,1.55,1.725].includes(x.aktivitas)||![1,1.1,1.2,1.3].includes(x.faktorStres)||typeof x.bmr!=='number'||!Number.isFinite(x.bmr)||x.bmr<=0)return null;
  const m=x.macro;
  if(!exact(m,['config','estimate','target','protein','fat','carb','total','delta','balanced',...(x.version===3?['proteinBasis']:[])])||m.balanced!==true||
   ![m.estimate,m.target].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)||typeof m.delta!=='number'||!Number.isFinite(m.delta))return null;
  const numeric=(v,keys)=>exact(v,keys)&&keys.every(k=>typeof v[k]==='number'&&Number.isFinite(v[k])&&v[k]>=0);
  if(!MACRO_KEYS.every(k=>numeric(m[k],['gram','kcal','percent']))||!numeric(m.total,['kcal','percent']))return null;
  // Validate internal consistency only; never replace the stored snapshot.
  const weighted=proteinWeightModes.includes(m.config?.protein?.mode);
  if(weighted!==(x.version===3))return null;
  const b=m.proteinBasis;
  if(weighted&&(!exact(b,['mode','weight','source'])||b.mode!==m.config.protein.mode))return null;
  const c=calculateMacro(m.estimate,m.config,weighted?{bb:b.weight,bbi:b.weight}:{}),near=(a,b)=>Math.abs(a-b)<=Math.max(1e-9,Math.abs(b)*1e-12);
  if(weighted&&b.source!==c.proteinBasis.source)return null;
  if(!c.balanced||!near(m.target,c.target)||!near(m.delta,c.delta)||!near(m.estimate,custom?x.source.total:x.bmr*x.aktivitas*x.faktorStres)||
    !MACRO_KEYS.every(k=>Object.keys(c[k]).every(j=>near(m[k][j],c[k][j])))||!Object.keys(c.total).every(j=>near(m.total[j],c.total[j])))return null;
  return x;
 }catch{return null;}
}
