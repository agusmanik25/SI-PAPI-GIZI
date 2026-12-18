import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {renderPage} from '../src/instalasi/ui.js';
import {navigationActor,navigationStyle} from '../src/navigation.js';
import {scheduleStatus} from '../src/instalasi/management.js';

const landing=readFileSync(new URL('../web/instalasi/Landing.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../web/instalasi/DashboardStyle.html',import.meta.url),'utf8');
const helpers=landing.slice(landing.indexOf('function groupDailySchedules('),landing.indexOf('let dashboardSeq=0;'));
function context(){
 class Node {
  constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.dataset={};this.textContent='';this.className='';const classes=new Set();this.classList={remove:(x)=>classes.delete(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x),contains:(x)=>classes.has(x)};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(k,v){this.attrs[k]=v;}
 }
 const ids={scheduleDate:new Node('span'),scheduleSummary:new Node('p'),scheduleHead:new Node('thead'),scheduleTable:new Node('table'),dailySchedules:new Node('tbody')};
 const ctx={$:id=>ids[id],document:{createElement:tag=>new Node(tag)}};
 runInNewContext(helpers,ctx);
 return {...ctx,ids};
}
const fixture=[
 {room:'Ruang_A',time:'06:00',status:'Sudah dicatat'},
 {room:'Ruang_A',time:'14:00',status:'Belum dicatat'},
 {room:'Ruang_A',time:'22:00',status:'Belum waktunya'},
 {room:'Ruang_B',time:'06:00',status:'Terlewat'},
 {room:'Ruang_B',time:'14:00',status:'Belum dicatat'},
 {room:'Ruang_B',time:'22:00',status:'Belum waktunya'}
];
const plain=x=>JSON.parse(JSON.stringify(x));

test('healthcare dashboard groups standard slots into one row per room, preserves exact status and count',()=>{
 const c=context(),m=plain(c.groupDailySchedules(fixture));
 assert.equal(m.rows.length,2);assert.equal(m.sameTimes,true);assert.deepEqual(m.headings,['06:00','14:00','22:00']);assert.equal(m.needsAttention,3);
 c.renderDailySchedules(fixture,'2026-12-17',0);
 const {ids}=c;
 assert.match(ids.scheduleDate.textContent,/17 Desember 2026.*WITA/);
 assert.match(ids.scheduleSummary.textContent,/3 jadwal perlu perhatian · 2 ruangan \/ alat · 0 pengukuran di luar batas/);
 assert.equal(ids.dailySchedules.children.length,2);
 for(const [i,row] of ids.dailySchedules.children.entries()){
  assert.equal(row.children.length,4);assert.equal(row.children[0].attrs.scope,'row');
  assert.deepEqual(row.children.slice(1).map(x=>x.children[1].textContent),fixture.slice(i*3,i*3+3).map(x=>x.status));
 }
 assert.equal(ids.dailySchedules.children[0].children[1].children[1].dataset.level,'done');
 assert.equal(ids.dailySchedules.children[1].children[1].children[1].dataset.level,'missed');
 assert.equal(ids.scheduleTable.classList.contains('schedule-standard'),true);
});

test('healthcare dashboard preserves different administrator schedules, sorting each room without losing slots',()=>{
 const c=context();
 const data=[{room:'A <img>',time:'23:00',status:'Belum waktunya'},{room:'__proto__',time:'09:30',status:'Sudah dicatat'},
 ...['01:00','04:00','07:00','11:00','15:00'].map(time=>({room:'A <img>',time,status:'Terlewat'}))];
 const m=plain(c.groupDailySchedules(data));assert.equal(m.sameTimes,false);assert.equal(m.rows.length,2);assert.equal(m.headings.length,6);
 assert.equal(m.rows[0].slots.length,6);assert.equal(m.rows[0].slots[0].time,'01:00');assert.equal(m.rows[0].slots[5].time,'23:00');
 assert.equal(m.rows[1].slots.length,1);
 c.renderDailySchedules(data,'2026-12-17',4);
 const {ids}=c;assert.equal(ids.scheduleTable.classList.contains('schedule-standard'),false);
 const [a,b]=ids.dailySchedules.children;assert.equal(a.children[0].textContent,'A <img>');assert.equal(b.children[0].textContent,'__proto__');
 assert.equal(a.children[6].children[0].textContent,'23:00 WITA');assert.equal(b.children[1].children[0].textContent,'09:30 WITA');
 assert.equal(b.children.filter(x=>x.className==='schedule-missing').length,5);
 assert.equal(a.children[1].children[1].dataset.level,'missed');
});

test('healthcare dashboard resets stale room statuses on loading, failures, empty and malformed data',()=>{
 const c=context();c.renderDailySchedules(fixture,'2026-12-17',0);
 c.showDailyScheduleState('Memuat jadwal…');
 assert.equal(c.ids.dailySchedules.children.length,1);assert.equal(c.ids.dailySchedules.children[0].children[0].textContent,'Memuat jadwal…');
 assert.equal(c.ids.scheduleTable.classList.contains('schedule-standard'),false);
 c.renderDailySchedules(undefined,'2026-12-18',undefined);
 assert.equal(c.ids.scheduleSummary.textContent,'Jadwal tidak tersedia.');
 assert.match(c.ids.scheduleDate.textContent,/18 Desember 2026/);
 c.renderDailySchedules([],'2026-12-18',0);assert.match(c.ids.scheduleSummary.textContent,/Belum ada jadwal/);
 c.renderDailySchedules([{room:'A',time:'25:00',status:'Sudah dicatat'}],'2026-12-18',0);
 assert.equal(c.ids.scheduleSummary.textContent,'Jadwal tidak tersedia.');
 c.renderDailySchedules([{room:'A',time:'06:00',status:'<script>uji</script>'}],'nonsense',undefined);
 assert.equal(c.ids.dailySchedules.children[0].children[1].children[1].dataset.level,'unknown');
 assert.equal(c.ids.dailySchedules.children[0].children[1].children[1].textContent,'<script>uji</script>');
 assert.equal(c.ids.scheduleDate.textContent,'WITA');
 assert.doesNotMatch(helpers,/innerHTML|insertAdjacentHTML|fetch\(|run\(/);
});

test('healthcare dashboard existing WITA backend returns only today schedule independently of previous day records',()=>{
 const times=['06:00','14:00','22:00'],rooms=[{room:'A',times}];
 const records=[{ruangan:'A',tanggal:'2026-12-16',jam:'06:30',suhu:4},{ruangan:'A',tanggal:'2026-12-17',jam:'06:30',suhu:0},{ruangan:'A',tanggal:'2026-12-18',jam:'14:30',suhu:5}];
 const c=context();
 c.renderDailySchedules(scheduleStatus(rooms,records,'2026-12-17','15:00'),'2026-12-17',0);
 assert.deepEqual(c.ids.dailySchedules.children[0].children.slice(1).map(x=>x.children[1].textContent),['Sudah dicatat','Belum dicatat','Belum waktunya']);
 c.renderDailySchedules(scheduleStatus(rooms,records,'2026-12-18','01:00'),'2026-12-18',0);
 assert.deepEqual(c.ids.dailySchedules.children[0].children.slice(1).map(x=>x.children[1].textContent),['Belum waktunya','Belum waktunya','Belum waktunya']);
 assert.match(c.ids.scheduleDate.textContent,/18 Desember 2026/);
});

test('healthcare dashboard scoped role controls, original links, nonce, and mobile card stylesheet',()=>{
 const p={active:true,role:'user',name:'U'};
 const s=renderPage('home',navigationActor({...p,accessSuhu:true}),'nonce-test');
 const other=renderPage('home',navigationActor({...p,accessApp2:true}),'nonce-test');
 assert.match(s,/id="scheduleTable"/);assert.match(s,/id="dailySchedules"/);assert.match(s,/href="\/apps\/instalasi\?page=suhu_form"/);
 assert.doesNotMatch(s,/id="monAll"|href="\/apps\/instalasi\?page=asuhan"/);
 assert.doesNotMatch(other,/id="scheduleTable"|id="dailySchedules"|id="totalSuhu"/);assert.match(other,/id="monAll"/);assert.match(other,/href="\/apps\/status-gizi"/);
 for(const html of [s,other])for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce="nonce-test"/);new Script(m[2]);}
 assert.match(s,/renderDailySchedules\(r.schedule,r.today,r.outside\)/);
 assert.match(s,/setInterval\(\(\)=>\{if\(!document.hidden/);
 assert.match(css,/@media\(max-width:760px\)/);assert.match(css,/\.schedule-room,\.dashboard-modern \.schedule-table \.schedule-empty\{grid-column:1\/-1/);
 assert.match(css,/html\[data-sipapi-theme="dark"\].*data-level="missed"/);
 assert.match(css,/\.dashboard-modern \.schedule-table \.schedule-missing\{display:none\}/);
 assert.match(navigationStyle,/#sipapi-main-nav #sipapi-menu-toggle\{display:none/);
});

test('v147 audit 5 unavailable temperature data remains a distinct attention state, not a missed or completed reading',()=>{
 const c=context();
 c.renderDailySchedules([{room:'A',time:'06:00',status:'Data tidak tersedia'},{room:'B',time:'06:00',status:'Sudah dicatat'}],'2026-12-18',null);
 assert.match(c.ids.scheduleSummary.textContent,/1 jadwal perlu perhatian/);
 assert.match(c.ids.scheduleSummary.textContent,/jumlah di luar batas belum dapat dipastikan/);
 assert.equal(c.ids.dailySchedules.children[0].children[1].children[1].textContent,'Data tidak tersedia');
 assert.equal(c.ids.dailySchedules.children[0].children[1].children[1].dataset.level,'pending');
});
