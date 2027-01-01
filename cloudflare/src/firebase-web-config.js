import {Problem} from './errors.js';
import {productionIdentity,stagingIdentity} from './release-identity.js';

const unavailable=()=>new Problem(503,'Konfigurasi Firebase belum siap.');
const KEYS=Object.freeze(['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId']);
const BEGIN='/*SIPAPI_FIREBASE_CONFIG_BEGIN*/',END='/*SIPAPI_FIREBASE_CONFIG_END*/';

// Server-owned identity, not a request/header/query-selected environment.
// null means canonical production with the existing static SDK configuration.
// Stage requires a separate public configuration; no production fallback.
export function firebaseWebConfig(env){
 const prod=productionIdentity(env),stage=stagingIdentity(env);
 const key=env?.FIREBASE_WEB_API_KEY;
 if((!prod&&!stage)||typeof key!=='string'||!key.startsWith('AIza'))throw unavailable();
 if(prod)return null;
 const raw=env.FIREBASE_WEB_CONFIG_JSON;
 if(typeof raw!=='string'||raw.length>2048)throw unavailable();
 let config;
 try{config=JSON.parse(raw);}catch{throw unavailable();}
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).length!==KEYS.length||
    !KEYS.every(k=>Object.hasOwn(config,k)&&typeof config[k]==='string'&&config[k].length>0))throw unavailable();
 const project=env.FIREBASE_PROJECT_ID,sender=config.messagingSenderId;
 if(!/^AIza[A-Za-z0-9_-]{35}$/.test(key)||config.apiKey!==key||
    config.projectId!==project||config.authDomain!==project+'.firebaseapp.com'||
    ![project+'.firebasestorage.app',project+'.appspot.com'].includes(config.storageBucket)||
    !/^[0-9]{1,20}$/.test(sender)||!new RegExp('^1:'+sender+':web:[a-f0-9]{8,64}$').test(config.appId))throw unavailable();
 // Syntax and exact identity checks do not establish ownership of the Firebase
 // app/key or resource bindings. Live staging still requires separate preflight.
 return Object.freeze(Object.fromEntries(KEYS.map(k=>[k,config[k]])));
}

export function projectFirebaseWebConfig(html,config){
 const start=html.indexOf(BEGIN),end=html.indexOf(END);
 if(start<0||end<start+BEGIN.length||html.lastIndexOf(BEGIN)!==start||html.lastIndexOf(END)!==end)throw unavailable();
 const literal=html.slice(start+BEGIN.length,end);
 if(!literal.startsWith('{')||!literal.endsWith('}'))throw unavailable();
 // Explicit projection only, with HTML/script-safe JSON even if format checks
 // are tightened or extended in the future. No raw input object is emitted.
 const value=JSON.stringify(Object.fromEntries(KEYS.map(k=>[k,config[k]]))).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return html.slice(0,start)+value+html.slice(end+END.length);
}
