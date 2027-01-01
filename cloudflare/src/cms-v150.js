import {cmsEnabled,cmsLinks} from './cms-foundation.js';
import {stagingIdentity} from './release-identity.js';

// Independent opt-in for the staging shell only. Do not change Foundation's
// existing production defaults or use this flag as an authorization decision.
export function cmsV150Enabled(env){
 return stagingIdentity(env)&&cmsEnabled(env)&&env.CMS_V150_ENABLED==='true';
}

// Presentation registry only: intersect fixed destinations with the existing
// server-derived cmsLinks. Never infer permissions from labels or group IDs.
const GROUPS=Object.freeze([
 {id:'pengguna',title:'Pengguna & Hak Akses',paths:['/#manajemen-pengguna','/apps/mealplan-access']},
 {id:'master',title:'Master Data',paths:['/apps/instalasi?page=admin']},
 {id:'antropometri',title:'Antropometri',paths:['/apps/instalasi?page=antropometri_admin']},
 {id:'referensi',title:'Katalog & Referensi',paths:['/apps/instalasi?page=lab_admin','/apps/instalasi?page=kebutuhan_admin','/apps/clinical-references']},
 {id:'mealplan',title:'Meal Plan',paths:['/apps/mealplan']},
 {id:'sistem',title:'Sistem & Audit',paths:['/apps/instalasi?page=database_admin']}
]);

export function cmsV150Groups(actor){
 const allowed=new Map(cmsLinks(actor).map(([label,href])=>[href,label]));
 return GROUPS.map(({id,title,paths})=>({
  id,title,links:paths.filter(href=>allowed.has(href)).map(href=>[allowed.get(href),href])
 })).filter(group=>group.links.length>0);
}
