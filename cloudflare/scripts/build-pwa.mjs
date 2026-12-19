import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,relative} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files={
 '/pwa/manifest.webmanifest':'application/manifest+json',
 '/pwa/icon-192.png':'image/png',
 '/pwa/icon-512.png':'image/png',
 '/pwa/icon-maskable-512.png':'image/png',
 '/pwa/offline.html':'text/html',
};
const entries=Object.fromEntries(Object.entries(files).map(([path,type])=>[path,{type,sha256:sha(readFileSync(join(root,'assets',path)))}]));
const digest=createHash('sha256');
function add(path){digest.update(relative(root,path)+'\0');digest.update(sha(readFileSync(path))+'\0');}
function walk(dir){for(const f of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,f.name);if(f.isDirectory())walk(path);else if(f.isFile()&&relative(root,path)!=='assets/service-worker.js')add(path);}}
for(const dir of ['assets','src','web','pwa','scripts'])walk(join(root,dir));
for(const file of ['package.json','package-lock.json'])add(join(root,file));
const version='1.4.7-'+digest.digest('hex').slice(0,20);
const template=readFileSync(join(root,'pwa/service-worker.template.js'),'utf8');
writeFileSync(join(root,'assets/service-worker.js'),template.replace('__RELEASE__',JSON.stringify(version)).replace('__PUBLIC__',JSON.stringify(entries)));
console.log('Built PWA release '+version+'; '+Object.keys(entries).length+' verified public assets');
