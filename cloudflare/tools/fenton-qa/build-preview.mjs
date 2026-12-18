import {readFileSync,writeFileSync} from 'node:fs';
const dir=new URL('./',import.meta.url);
const out=process.argv[2];
if(!out)throw Error('Penggunaan: node tools/fenton-qa/build-preview.mjs /path/pratinjau.html');
const tpl=readFileSync(new URL('preview.template.html',dir),'utf8'),code=readFileSync(new URL('fenton-lms.mjs',dir),'utf8').replace(/^export /gm,'');
const marker=/\/\* BEGIN QA ENGINE \*\/[\s\S]*?\/\* END QA ENGINE \*\//;
if(!marker.test(tpl)||/<\/script/i.test(code))throw Error('Template atau kode tidak sah');
writeFileSync(out,tpl.replace(marker,()=> '/* BEGIN QA ENGINE */\n'+code+'/* END QA ENGINE */'));
console.log('Pratinjau independen dibuat; tidak berisi data LMS atau rekam pasien.');
