import fs from 'node:fs';
import path from 'node:path';
const [uuid,origin,name='si-papi-gizi-mealplan-staging']=process.argv.slice(2);
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(uuid||''))throw Error('Berikan UUID D1 staging yang nyata.');
const url=new URL(origin);if(url.origin!==origin||url.protocol!=='https:'||!name.endsWith('-staging')||!/^[a-z0-9-]+$/.test(name))throw Error('Gunakan origin HTTPS dan nama worker terpisah berakhiran -staging.');
const original=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));if(name===original.name||origin===original.vars.APP_ORIGIN)throw Error('Nama/origin produksi tidak diizinkan.');
const config={...original,name,preview_urls:false,vars:{...original.vars,APP_ORIGIN:origin,MEALPLAN_BETA:'true'},d1_databases:[...(original.d1_databases||[]).filter(x=>x.binding!=='MEALPLAN_DB'),{binding:'MEALPLAN_DB',database_name:'si-papi-mealplan-staging',database_id:uuid}]};
const dest=path.resolve('wrangler.mealplan-staging.json');fs.writeFileSync(dest,JSON.stringify(config,null,2)+'\n',{flag:'wx'});console.log('Konfigurasi staging dibuat. Tidak ada deployment. Periksa konfigurasi dan gunakan kredensial/sheet uji yang terpisah.');
