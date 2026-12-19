import {PWA_CLIENT} from './client.js';
export const PWA_ASSETS=Object.freeze({
 '/service-worker.js':'application/javascript; charset=utf-8',
 '/pwa/manifest.webmanifest':'application/manifest+json; charset=utf-8',
 '/pwa/icon-192.png':'image/png',
 '/pwa/icon-512.png':'image/png',
 '/pwa/icon-maskable-512.png':'image/png',
 '/pwa/offline.html':'text/html; charset=utf-8',
});
export const pwaEnabled=env=>env.PWA_ENABLED!=='false';
// Emergency opt-out is delivered at the existing SW URL, so clients can retire their worker.
export const RETIRE_SCRIPT=`'use strict';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('sipapi-pwa-public-v1-'))await caches.delete(key);await self.clients.claim();await self.registration.unregister();})()));
`;
export function pwaCsp(csp){return csp+"; worker-src 'self'; manifest-src 'self'";}
export function decoratePwaHtml(html,csp){
 const nonce=csp.match(/script-src 'nonce-([A-Za-z0-9_+\/=\-]+)'/)?.[1];
 if(csp.includes("script-src 'nonce-")&&!nonce)return html;
 const attrs=nonce?' nonce="'+nonce+'"':'';
 // Functions used for replacement preserve dollar signs and the original app scripts exactly.
 return html.replace(/<\/head>/i,()=>'<link rel="manifest" href="/pwa/manifest.webmanifest"><link rel="apple-touch-icon" href="/pwa/icon-192.png"></head>')
  .replace(/<\/body>/i,()=>'<script'+attrs+'>'+PWA_CLIENT+'</script></body>');
}
