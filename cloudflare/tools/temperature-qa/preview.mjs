// Generates a standalone UI preview; never connects to Firebase, Cloudflare, or Sheets.
import fs from 'node:fs';
import vm from 'node:vm';
import {renderPage} from '../../src/instalasi/ui.js';
import {summarizeTemperature,evaluateTemperature,scheduleStatus} from '../../src/instalasi/management.js';
import {temperatureOverview,temperatureHeatmap} from '../../src/instalasi/temperature-dashboard.js';
const out=process.argv[2];if(!out)throw new Error('Provide output HTML filename.');
const day='2026-12-18',now='13:00',rooms=['Chiller Demo 1','Chiller Demo 2','Freezer Demo','Ruang Persiapan Demo'];
// Fictional example bounds; intentionally NOT recommended operating limits.
const limits=[{room:rooms[0],min:2,max:6},{room:rooms[1],min:2,max:6},{room:rooms[2],min:-22,max:-16}];
const schedules=rooms.map((room,i)=>({room,times:i===3?['07:00','15:00']:['06:00','14:00','22:00']}));
const dates=Array.from({length:30},(_,i)=>new Date(Date.parse(day+'T00:00:00Z')+(i-29)*86400000).toISOString().slice(0,10));
const rows=[];
for(const [i,room] of rooms.entries())for(const [j,tanggal] of dates.entries())for(const [k,t] of schedules[i].times.entries()){
 const jam=t.slice(0,2)+':'+['10','05','12'][k];if(tanggal===day&&jam>now)continue;
 if((i===0&&j===12&&k===1)||(i===1&&j===18)||(i===2&&j===8&&k===2))continue;
 let suhu= i<2?3.5+i*.4+Math.sin((j+k+i)*.7)*.9+k*.45:i===2?-19+Math.cos(j*.6+k)*1.6:23+Math.sin(j*.5)*1.7+k*.8;
 if(i===0&&j===5&&k===1)suhu=7.1;if(i===0&&j===17&&k===0)suhu=1.4;if(i===0&&j===23&&k===2)suhu=6.8;
 suhu=Number(suhu.toFixed(1));const statusSuhu=evaluateTemperature(suhu,room,limits);
 rows.push({ruangan:room,tanggal,jam,timestamp:tanggal+' '+jam,suhu,petugas:k===1?'Petugas Demo B':'Petugas Demo A',keterangan:statusSuhu==='Di atas batas'||statusSuhu==='Di bawah batas'?'Catatan penyimpangan fiktif.':'',statusSuhu});
}
rows.sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
const mock=`
const demoRooms=${JSON.stringify(rooms)},demoLimits=${JSON.stringify(limits)},demoSchedules=${JSON.stringify(schedules)},demoRows=${JSON.stringify(rows)},demoToday='${day}',demoNow='${now}';
const norm=v=>String(v).trim().replace(/\\s+/g,' ').toLowerCase();
const valid=v=>typeof v==='number'&&Number.isFinite(v),clock=v=>typeof v==='string'&&/^([01]\\d|2[0-3]):[0-5]\\d$/.test(v),validClock=clock;
const key=(room,day)=>JSON.stringify([room,day]),isoAdd=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),mean=(sum,count)=>count?Number((sum/count).toFixed(3)):null;
const evaluateTemperature=${evaluateTemperature.toString()},summarizeTemperature=${summarizeTemperature.toString()},scheduleStatus=${scheduleStatus.toString()},temperatureOverview=${temperatureOverview.toString()},temperatureHeatmap=${temperatureHeatmap.toString()};
async function apiCall(name,args){
 if(name==='getSessionInfo')return {today:demoToday,now:demoNow,timezone:'Asia/Makassar'};
 if(name!=='getSuhuData')throw Error('Hanya pratinjau grafik dengan data fiktif.');
 const q=args[0]||{};if(q.from&&q.to&&q.from>q.to)throw Error('Rentang tanggal tidak valid.');
 const r=demoRows.filter(x=>(!q.ruangan||q.ruangan===x.ruangan)&&(!q.petugas||q.petugas===x.petugas)&&(!q.from||x.tanggal>=q.from)&&(!q.to||x.tanggal<=q.to)&&(!q.deviationOnly||['Di atas batas','Di bawah batas'].includes(x.statusSuhu)));
 const selected=q.ruangan?demoRooms.filter(x=>x===q.ruangan):demoRooms;
 const result={success:true,data:r.slice(0,3000),ruangan:demoRooms,petugas:['Petugas Demo A','Petugas Demo B'],limits:demoLimits,rekapHarian:summarizeTemperature(r,'day',demoLimits),rekapBulanan:summarizeTemperature(r,'month',demoLimits),total:r.length,truncated:r.length>3000,warnings:['PRATINJAU OFFLINE — Nilai dan batas suhu adalah ilustrasi, bukan standar atau data produksi.'],timezone:'Asia/Makassar'};
 if(q.dashboard)result.dashboard={today:demoToday,now:demoNow,overview:temperatureOverview(r,selected,demoLimits),heatmap:temperatureHeatmap(r,demoSchedules.filter(s=>selected.includes(s.room)),{from:q.from||'',to:q.to||'',today:demoToday,now:demoNow,staffFiltered:!!q.petugas}),partial:false};
 return result;
}`;
let html=renderPage('suhu_grafik',{uid:'offline-demo',name:'Petugas Demo',admin:true,suhu:true,asuhan:true,app2:true,ncp:true},'demo');
let edited=0;
html=html.replace(/<script[^>]*>([\s\S]*?)<\/script>/g,(all,body)=>{
 if(body.includes('window.sipapiRenewSession=')&&body.includes('/api/session')){edited++;return '';}
 if(body.includes('async function apiCall(name,args)')&&body.includes('/api/instalasi/rpc/')){edited++;return '<script>'+mock+'</script>';}
 if(body.includes("localStorage.getItem('sipapi.theme')"))return all.replace("localStorage.getItem('sipapi.theme')==='dark'","false").replace("localStorage.setItem('sipapi.theme',dark?'dark':'light')","void 0");
 return all;
});
if(edited!==2)throw Error('Expected two replaced network scripts.');
html=html.replace(/href="\/[^"]*"/g,'href="#preview" data-demo-nav="true"')
 .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\'">')
 .replace('<main class="wrap">','<main class="wrap"><div class="notice warn" id="preview" role="note"><strong>PRATINJAU OFFLINE — GRAFIK SUHU v1.4.7 REVISI TERPADU</strong> · 30 hari data fiktif. Seluruh batas adalah ilustrasi, bukan SOP. Filter, tren, pilihan alat, heatmap, detail, mode gelap, cetak dan ekspor dapat dicoba. Tidak ada akses ke produksi.</div>')
 .replace('</body>','<script>document.querySelectorAll("[data-demo-nav]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();document.querySelector("#preview").scrollIntoView({block:"nearest"});}));</script></body>');
for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
if(/\bfetch\s*\(|<iframe|src="https?:|href="\//.test(html))throw Error('Unexpected network reference');
const ctx=vm.createContext({});vm.runInContext(mock,ctx);
const sample=await ctx.apiCall('getSuhuData',[{from:dates[0],to:day,dashboard:true}]);
if(sample.dashboard.heatmap.dates.length!==30||sample.dashboard.overview.length!==4||sample.dashboard.overview[0].outside!==3)throw Error('Invalid fixture.');
fs.writeFileSync(out,html);console.log('Preview:',out,fs.statSync(out).size,'bytes;',rows.length,'fictional measurements; syntax and mock analytics checked');
