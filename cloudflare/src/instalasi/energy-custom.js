// Restricted decimal arithmetic for staff-entered total energy, never executable code.
// This does not validate clinical appropriateness or register any validated formula.
const ENERGY_VARIABLES=['BB','TB','USIA','BBI','A','B','C'];
const ENERGY_PARAMETERS=['A','B','C'];
const energyObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const energyExact=(v,keys)=>energyObject(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function energyError(message){throw Error('Data perhitungan energi: '+message);}
function energyDecimal(v,{positive=false,max=1000000}={}){
 if(!['number','string'].includes(typeof v)||(typeof v==='string'&&(v.length>40||!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))))energyError('angka desimal tidak valid.');
 const n=Number(v);
 if(!Number.isFinite(n)||n<0||n>max||(positive&&n<=0))energyError('angka di luar batas teknis.');
 return n;
}
function energyText(v,max,required=false){
 if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v.replace(/\n|\r|\t/g,'')))energyError('keterangan tidak valid.');
 const clean=v.trim();
 if(required&&!clean)energyError('dasar atau nama metode wajib diisi.');
 return clean;
}
export function isCustomEnergy(mode){return mode==='manual'||mode==='custom';}
export function normalizeEnergySource(raw,mode){
 if(!isCustomEnergy(mode)||!energyExact(raw,mode==='manual'?['mode','basis','note','confirmed','value']:['mode','basis','note','confirmed','expression','parameters'])||raw.mode!==mode)energyError('pengaturan tidak dikenali.');
 if(raw.confirmed!==true)energyError('konfirmasi pemeriksaan oleh nutrisionis diperlukan.');
 const config={mode,basis:energyText(raw.basis,200,true),note:energyText(raw.note,500),confirmed:true};
 if(mode==='manual')return {...config,value:energyDecimal(raw.value,{positive:true})};
 const expression=energyText(raw.expression,200);
 if(!expression)energyError('persamaan wajib diisi.');
 if(!energyObject(raw.parameters)||Object.keys(raw.parameters).some(k=>!ENERGY_PARAMETERS.includes(k)))energyError('parameter tidak dikenali.');
 const parameters={};
 for(const k of ENERGY_PARAMETERS)if(Object.hasOwn(raw.parameters,k))parameters[k]=energyDecimal(raw.parameters[k]);
 return {...config,expression,parameters};
}
// A recursive descent grammar, bounded input, tokens, nesting and intermediate values.
// The only supported syntax is decimal literals, named variables, + - * / and parentheses.
function evaluateRestricted(expression,variables){
 const tokens=[];let i=0;
 while(i<expression.length){
  const rest=expression.slice(i);
  const ws=/^\s+/.exec(rest);if(ws){i+=ws[0].length;continue;}
  const match=/^(?:\d+(?:\.\d*)?|\.\d+|[A-Za-z][A-Za-z0-9_]*|[+*/()-])/.exec(rest);
  if(!match)energyError('karakter persamaan tidak didukung.');
  tokens.push(match[0]);i+=match[0].length;if(tokens.length>100)energyError('persamaan terlalu kompleks.');
 }
 let cursor=0,depth=0;const used={};
 const checked=n=>{if(!Number.isFinite(n)||Math.abs(n)>1e12)energyError('hasil antara di luar batas teknis.');return n;};
 function atom(){
  const token=tokens[cursor++];
  if(!token)energyError('persamaan belum lengkap.');
  if(token==='('){
   if(++depth>16)energyError('tanda kurung terlalu dalam.');
   const n=sum();if(tokens[cursor++]!==')')energyError('tanda kurung tidak lengkap.');depth--;return n;
  }
  if(token==='+'||token==='-'){
   if(++depth>16)energyError('persamaan terlalu kompleks.');
   const n=atom();depth--;return checked(token==='-'?-n:n);
  }
  if(/^[A-Za-z]/.test(token)){
   const name=token.toUpperCase();
   if(!ENERGY_VARIABLES.includes(name))energyError('variabel tidak dikenali.');
   if(!Object.hasOwn(variables,name)||variables[name]===null||variables[name]===undefined)energyError('nilai '+name+' belum tersedia.');
   const n=energyDecimal(variables[name]);used[name]=n;return n;
  }
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token))energyError('persamaan tidak valid.');
  return energyDecimal(token);
 }
 function product(){
  let a=atom();while(tokens[cursor]==='*'||tokens[cursor]==='/'){
   const op=tokens[cursor++],b=atom();
   if(op==='/'&&b===0)energyError('pembagian dengan nol.');
   a=checked(op==='*'?a*b:a/b);
  }return a;
 }
 function sum(){
  let a=product();while(tokens[cursor]==='+'||tokens[cursor]==='-'){
   const op=tokens[cursor++],b=product();a=checked(op==='+'?a+b:a-b);
  }return a;
 }
 const total=sum();
 if(cursor!==tokens.length)energyError('gunakan operator aritmetis eksplisit.');
 return {total:energyDecimal(total,{positive:true}),inputs:used};
}
export function calculateEnergySource(raw,mode,context={}){
 const config=normalizeEnergySource(raw,mode);
 if(mode==='manual')return {config,inputs:{},total:config.value};
 const {total,inputs}=evaluateRestricted(config.expression,{BB:context.BB,TB:context.TB,USIA:context.USIA,BBI:context.BBI,...config.parameters});
 return {config,inputs,total};
}
// Historical record check uses stored inputs, never current patient measurements.
export function readStoredEnergySource(raw,mode){
 try{
  if(!energyExact(raw,['config','inputs','total'])||!energyObject(raw.inputs)||Object.keys(raw.inputs).some(k=>!ENERGY_VARIABLES.includes(k)))return null;
  const expected=calculateEnergySource(raw.config,mode,raw.inputs);
  if(typeof raw.total!=='number'||raw.total!==expected.total||!energyExact(raw.inputs,Object.keys(expected.inputs))||Object.keys(expected.inputs).some(k=>raw.inputs[k]!==expected.inputs[k]))return null;
  return raw;
 }catch{return null;}
}
export function describeEnergySource(source,reviewed=true){
 if(!source)return '';
 const {config,inputs,total}=source;
 const detail=config.mode==='custom'?'; persamaan '+config.expression+'; variabel '+(Object.entries(inputs).map(([k,v])=>k+'='+v).join(', ')||'konstanta'):'';
 return (config.mode==='manual'?'Perhitungan mandiri':'Rumus khusus')+'; dasar '+config.basis+detail+'; hasil total '+total+' kkal/hari; '+(reviewed?'diperiksa petugas, bukan metode tervalidasi otomatis':'pratinjau, belum merupakan konfirmasi klinis')+(config.note?'; catatan '+config.note:'');
}
