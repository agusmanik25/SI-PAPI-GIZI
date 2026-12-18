// Read-only temperature analytics. No limits or schedules are invented.
import {evaluateTemperature,scheduleStatus} from './management.js';
const clock=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const valid=v=>typeof v==='number'&&Number.isFinite(v);
const key=(room,day)=>JSON.stringify([room,day]);
const isoAdd=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const mean=(sum,count)=>count?Number((sum/count).toFixed(3)):null;

export function temperatureOverview(rows,rooms,limits,unavailable=[]){
 const unavailableSet=new Set(unavailable),stats=new Map(),days=new Map(),norm=s=>String(s).trim().replace(/\s+/g,' ').toLowerCase();
 for(const room of rooms)stats.set(room,{room,available:!unavailableSet.has(room),records:0,valid:0,min:null,max:null,mean:null,sum:0,outside:0,noLimit:0,latest:null,withinDays:0,outsideDays:0,unknownDays:0,recordedDays:0,limit:limits.find(x=>norm(x.room)===norm(room))||null});
 for(const row of rows){
  const r=stats.get(row.ruangan);if(!r||!r.available)continue;
  r.records++;
  const k=key(row.ruangan,row.tanggal);let day=days.get(k);
  if(!day){day={room:row.ruangan,valid:0,missing:0,outside:0,unclassified:0};days.set(k,day);}
  if(!valid(row.suhu)){day.missing++;continue;}
  day.valid++;r.valid++;r.sum+=row.suhu;r.min=r.min===null?row.suhu:Math.min(r.min,row.suhu);r.max=r.max===null?row.suhu:Math.max(r.max,row.suhu);
  const status=evaluateTemperature(row.suhu,row.ruangan,limits);
  if(status==='Di bawah batas'||status==='Di atas batas'){r.outside++;day.outside++;}
  if(status==='Batas belum diatur'){r.noLimit++;day.unclassified++;}
  if(!r.latest||row.timestamp>r.latest.timestamp)r.latest={timestamp:row.timestamp,suhu:row.suhu,status,petugas:row.petugas};
 }
 for(const day of days.values()){
  const r=stats.get(day.room);r.recordedDays++;
  if(day.outside)r.outsideDays++;
  else if(day.missing||day.unclassified||!day.valid)r.unknownDays++;
  else r.withinDays++;
 }
 return [...stats.values()].map(({sum,...r})=>({...r,mean:mean(sum,r.valid)}));
}

// Retrospective coverage against the CURRENT configuration, not proof of historic SOP compliance.
// No credit for future/invalid/missing readings; multiple records in one slot count only once.
export function temperatureHeatmap(rows,schedules,{from='',to='',today,now,unavailable=[],invalid=0,staffFiltered=false}={}){
 if(staffFiltered)return {available:false,reason:'Pilih Semua petugas untuk menghitung kelengkapan pencatatan ruangan.'};
 const end=to&&to<today?to:today;
 const earliest=isoAdd(end,-29),start=from&&from>earliest?from:earliest;
 if(start>end)return {available:false,reason:'Tidak ada tanggal yang telah berlangsung dalam rentang ini.'};
 const dates=[];for(let d=start;d<=end;d=isoAdd(d,1))dates.push(d);
 const filtered=new Map();
 for(const r of rows){
  if(r.tanggal<start||r.tanggal>end||!valid(r.suhu)||!clock(r.jam))continue;
  const k=key(r.ruangan,r.tanggal);if(!filtered.has(k))filtered.set(k,[]);
  filtered.get(k).push(r);
 }
 const selected=schedules.slice(0,100),unknown=new Set(unavailable);
 return {available:true,basis:'current',dates,from:start,to:end,truncatedRooms:schedules.length>selected.length,invalidRows:invalid,
  rows:selected.map(s=>{
   const cells=dates.map(date=>{
    const cutoff=date===today?now:'23:59',planned=s.times.length,due=s.times.filter(t=>t<=cutoff).length;
    if(unknown.has(s.room))return {date,filled:null,due,planned,state:'unavailable'};
    const statuses=scheduleStatus([s],filtered.get(key(s.room,date))||[],date,cutoff);
    const filled=statuses.filter(x=>x.status==='Sudah dicatat').length;
    return {date,filled,due,planned,state:due===0?'upcoming':filled===due?'complete':filled===0?'missing':'partial'};
   });
   return {room:s.room,times:[...s.times],cells};
  })};
}
