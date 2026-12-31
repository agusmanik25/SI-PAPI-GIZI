import {cmsLinks} from '../cms-foundation.js';
import {cmsV150Groups} from '../cms-v150.js';
import pages from './generated/pages.js';
import {navigationStyle,renderNavigation,accessStamp} from '../navigation.js';
export const routes=Object.freeze({home:null,katalog:'catalog',rumus:'asuhan',kebutuhan:'asuhan',kebutuhan_admin:'adminAsuhan',asuhan:'asuhan',suhu_form:'suhu',suhu_grafik:'suhu',admin:'admin',lab_admin:'adminAsuhan',database_admin:'databaseInspection',antropometri:'asuhan',antropometri_admin:'adminAsuhan'});
const escapeHtml=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function renderPage(page,actor,nonce,cmsV150=false){
  // The variant is chosen only by the protected /cms route, never by a page query.
  const useCmsV150=page==='cms'&&cmsV150===true;
  const template=useCmsV150?'cmsV150':page==='cmsV150'?'denied':page;
  if(useCmsV150&&!Object.hasOwn(pages,template))throw Error('CMS v1.5 template belum dibangun.');
  let html=Object.hasOwn(pages,template)?pages[template]:pages.denied;
  if(useCmsV150){
   const groups=cmsV150Groups(actor);
   html=html.replace('<!--CMS_V150_NAV-->',()=>groups.map(({id,title})=>'<li><a href="#cms-'+escapeHtml(id)+'">'+escapeHtml(title)+'</a></li>').join(''));
   html=html.replace('<!--CMS_V150_GROUPS-->',()=>groups.map(({id,title,links})=>'<section class="cms-group" aria-labelledby="cms-'+escapeHtml(id)+'"><h2 id="cms-'+escapeHtml(id)+'" tabindex="-1">'+escapeHtml(title)+'</h2><ul class="cms-links">'+links.map(([label,href])=>'<li><a href="'+escapeHtml(href)+'">'+escapeHtml(label)+'<span aria-hidden="true">›</span></a></li>').join('')+'</ul></section>').join(''));
  }else if(page==='cms')html=html.replace('<!--CMS_LINKS-->',()=>cmsLinks(actor).map(([label,href])=>'<a href="'+escapeHtml(href)+'">'+escapeHtml(label)+'<span aria-hidden="true">›</span></a>').join(''));
  const roles={...actor,instalasi:actor?.asuhan===true||actor?.suhu===true,instalasiAdmin:actor?.admin===true&&(actor?.asuhan===true||actor?.suhu===true)};
  html=html.replace(/<!--ROLE:(asuhan|suhu|admin|app2|ncp|instalasi|instalasiAdmin)-->([\s\S]*?)<!--\/ROLE-->/g,(_,role,body)=>roles[role]===true?body:'');
  if(/<!--(?:ROLE:|\/ROLE|INCLUDE:)/.test(html))throw Error('Unexpanded template');
  if(actor?.pediatricAdime===true&&(page==='asuhan'||page==='home')){
   html=html.replace('Asuhan Gizi Dewasa – SI-PAPI GIZI','Asuhan Gizi – SI-PAPI GIZI').replace('>Asuhan Gizi Dewasa</h1>','>Asuhan Gizi</h1>').replace('>Asuhan Gizi Dewasa</a>','>Asuhan Gizi</a>').replace('>Form Assesment & Status Gizi Dewasa<','>Form Asesmen Gizi<');
  }
  if(page==='home'&&actor?.app2===true&&actor?.anakRemaja===true&&actor?.menus?.app2!==false){
   html=html.replace('<a class="btn" href="/apps/status-gizi">Neonatus &amp; Balita</a>','<a class="btn" href="/apps/status-gizi">Neonatus, Bayi &amp; Balita</a><a class="btn" href="/apps/status-gizi-anak-remaja">Anak &amp; Remaja</a>');
  }
  const clinical=actor?.pediatricMode==='clinical';
  if(clinical&&page==='asuhan'){
   html=html.replace('Perhitungan kebutuhan gizi anak — staging','Perhitungan kebutuhan gizi anak — klinis').replace('Khusus data fiktif staging. BMR','Penilaian oleh nutrisionis berwenang. BMR').replace('Saya menggunakan data fiktif untuk pengujian staging.','Saya mengonfirmasi cakupan klinis, menilai kondisi pasien dan bertanggung jawab atas dokumentasi ini.').replace('Skenario fiktif sesuai acuan','Kondisi pasien sesuai acuan');
  }
  if(page==='cms')html=html.replace('Foundation staging','CMS Foundation');
  if(page==='database_admin'&&actor?.databaseInspection===true){
   html=html.replace('Staging · pemeriksaan link database hanya-baca; pengalihan database dan akses arsip belum tersedia. Rekap Asuhan Gizi terpisah dapat dibentuk di bawah ini tanpa menimpa sumber.','Inspeksi metadata hanya-baca. Pengalihan database dan akses arsip belum tersedia.').replace('Service account staging','Service account').replace('Asuhan Gizi Dewasa','Asuhan Gizi');
  }
  const readonly='<meta name="sipapi-pediatric-mode" content="'+(clinical?'clinical':actor?.pediatricAdime===true?'uat':'disabled')+'"><meta name="sipapi-pediatric-adime" content="'+(actor?.pediatricAdime===true)+'"><meta name="sipapi-view" content="'+(page==='cms'?'cms':Object.hasOwn(routes,page)?page:'denied')+'"><meta name="sipapi-access" content="'+accessStamp(actor)+'"><meta name="sipapi-readonly-asuhan" content="'+(actor?.readOnlyAsuhan===true)+'"><meta name="sipapi-readonly-suhu" content="'+(actor?.readOnlySuhu===true)+'">';
  if(html.includes('<!--SIPAPI_NAV-->'))html=html.replace('<!--SIPAPI_NAV-->',()=>renderNavigation(actor,page)).replace('</head>',navigationStyle+'</head>');
  return html.replace('</head>',readonly+'</head>').replaceAll('<!--SESSION_UID-->',escapeHtml(actor?.uid||'')).replaceAll('<!--USER_NAME-->',escapeHtml(actor?.name||'')).replace(/<script(?=[\s>])/gi,'<script nonce="'+nonce+'"');
}
export function simplePage(title,msg){
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(title)+'</title><style>body{font:16px system-ui;background:#f2f7f8;color:#16383f;display:grid;min-height:100vh;place-items:center;margin:0}main{background:white;padding:24px;border-radius:16px;border:1px solid #d9e5e8;max-width:480px;margin:16px}h1{font-size:22px}p{line-height:1.6}</style></head><body><main><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(msg)+'</p><a href="/">Kembali ke Portal SI-PAPI</a></main></body></html>';
}
