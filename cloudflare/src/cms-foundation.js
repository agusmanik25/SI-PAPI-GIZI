import {Problem} from './errors.js';
import {canInspectDatabase} from './database-inspection.js';
import {releaseFeature} from './release-identity.js';
export function cmsEnabled(env){
 return releaseFeature(env,'CMS_FOUNDATION_ENABLED');
}
export function requireCms(env,p){
 if(!cmsEnabled(env))throw new Problem(404,'CMS Foundation belum aktif.');
 if(p?.active!==true||p.role!=='admin')throw new Problem(403,'Akses administrator diperlukan.');
}
// Navigation only. Each destination continues to enforce its existing server authorization.
export function cmsLinks(a){
 if(a?.admin!==true||a?.cmsFoundation!==true)return [];
 const result=[['Pengguna & Hak Akses','/#manajemen-pengguna']];
 if(a.asuhan||a.suhu)result.push(['Master Data & Audit','/apps/instalasi?page=admin']);
 if(a.asuhan){
  result.push(['Manajemen Antropometri','/apps/instalasi?page=antropometri_admin'],['Manajemen Pemeriksaan Laboratorium','/apps/instalasi?page=lab_admin']);
  if(!a.readOnlyAsuhan)result.push(['Manajemen Rumus Kebutuhan Gizi','/apps/instalasi?page=kebutuhan_admin'],['Manajemen eNCPT','/apps/clinical-references']);
 }
 if(a.mealplanAdmin)result.push(['Hak Akses Meal Plan','/apps/mealplan-access']);
 if(a.mealplan)result.push(['Meal Plan (master sesuai izin)','/apps/mealplan']);
 if(canInspectDatabase(a))result.push(['Database & Arsip','/apps/instalasi?page=database_admin']);
 return result;
}
