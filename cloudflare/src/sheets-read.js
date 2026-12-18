// Transport reliability only. Never replay mutation requests, or cache clinical data.
const TRANSIENT=new Set([429,502,503,504]);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function readWithBackoff(send,{sleep=pause,random=Math.random,now=Date.now}={}){
  const first=await send();
  if(!TRANSIENT.has(first.status))return first;
  const header=first.headers.get('retry-after');
  let minimum=0;
  if(header!==null){
    const value=/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-now();
    if(!Number.isFinite(value)||value>2000)return first;
    minimum=Math.max(0,value);
  }
  const delay=Math.max(minimum,1000+Math.floor(random()*500));
  if(first.body)await first.body.cancel().catch(()=>{});
  await sleep(delay);
  return send(); // exactly one retry; caller handles the final status.
}
export const MAX_SHEETS_BYTES=24*1024*1024;
export async function boundedSheetsJson(response,tooLarge,invalid,onBytes=()=>{}){
  if(Number(response.headers.get('content-length'))>MAX_SHEETS_BYTES){
    if(response.body)await response.body.cancel().catch(()=>{});
    throw tooLarge();
  }
  if(!response.body)throw invalid();
  const reader=response.body.getReader(),parts=[];let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>MAX_SHEETS_BYTES){await reader.cancel().catch(()=>{});throw tooLarge();}
      parts.push(value);
    }
  }finally{reader.releaseLock();}
  onBytes(size);
  const buf=new Uint8Array(size);let offset=0;
  for(const part of parts){buf.set(part,offset);offset+=part.byteLength;}
  try{return JSON.parse(new TextDecoder().decode(buf));}catch{throw invalid();}
}
