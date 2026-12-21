import pages from './generated/pages.js';
import {navigationStyle,renderNavigation,accessStamp} from '../navigation.js';
export const routes=Object.freeze({home:null,katalog:'catalog',rumus:'asuhan',kebutuhan:'asuhan',kebutuhan_admin:'adminAsuhan',asuhan:'asuhan',suhu_form:'suhu',suhu_grafik:'suhu',admin:'admin',antropometri:'asuhan',antropometri_admin:'adminAsuhan'});
const escapeHtml=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function renderPage(page,actor,nonce){
  let html=Object.hasOwn(pages,page)?pages[page]:pages.denied;
  const roles={...actor,instalasi:actor?.asuhan===true||actor?.suhu===true,instalasiAdmin:actor?.admin===true&&(actor?.asuhan===true||actor?.suhu===true)};
  html=html.replace(/<!--ROLE:(asuhan|suhu|admin|app2|ncp|instalasi|instalasiAdmin)-->([\s\S]*?)<!--\/ROLE-->/g,(_,role,body)=>roles[role]===true?body:'');
  if(/<!--(?:ROLE:|\/ROLE|INCLUDE:)/.test(html))throw Error('Unexpanded template');
  const readonly='<meta name="sipapi-view" content="'+(Object.hasOwn(routes,page)?page:'denied')+'"><meta name="sipapi-access" content="'+accessStamp(actor)+'"><meta name="sipapi-readonly-asuhan" content="'+(actor?.readOnlyAsuhan===true)+'"><meta name="sipapi-readonly-suhu" content="'+(actor?.readOnlySuhu===true)+'">';
  if(html.includes('<!--SIPAPI_NAV-->'))html=html.replace('<!--SIPAPI_NAV-->',()=>renderNavigation(actor,page)).replace('</head>',navigationStyle+'</head>');
  return html.replace('</head>',readonly+'</head>').replaceAll('<!--SESSION_UID-->',escapeHtml(actor?.uid||'')).replaceAll('<!--USER_NAME-->',escapeHtml(actor?.name||'')).replace(/<script(?=[\s>])/gi,'<script nonce="'+nonce+'"');
}
export function simplePage(title,msg){
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(title)+'</title><style>body{font:16px system-ui;background:#f2f7f8;color:#16383f;display:grid;min-height:100vh;place-items:center;margin:0}main{background:white;padding:24px;border-radius:16px;border:1px solid #d9e5e8;max-width:480px;margin:16px}h1{font-size:22px}p{line-height:1.6}</style></head><body><main><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(msg)+'</p><a href="/">Kembali ke Portal SI-PAPI</a></main></body></html>';
}
