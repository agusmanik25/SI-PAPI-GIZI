import {releaseFeature,productionIdentity} from './release-identity.js';
// Separate clinical and synthetic UAT pathways for exact configured identities.
// This module never changes adult validation, reference databases, or growth curves.
export const CHILD_SHEET='Input_Anak_ADIME_v1';
export const PEDIATRIC_RPC=Object.freeze(['previewAsuhanPediatrik','saveAsuhanPediatrik','getRiwayatTerpadu','cariPasienTerpaduByRM','syncRekapADIME']);
export const CHILD_HEADER=Object.freeze(['NO','RUANGAN','NAMA','No RM','TGL LAHIR','Jenis Kelamin','Tanggal Masuk RS','Tanggal Assesment','Berat Badan (Kg)','PB/TB (cm)','Jenis Pengukuran','Usia Bulan','Usia Hari','Status Gizi Terdokumentasi','Sumber Status Gizi','BIOKIMIA','FISIK KLINIS','DIAGNOSIS GIZI','DIET','NUTRISIONIS','ESTIMASI PEDIATRIK JSON v1','ID PERMINTAAN','VERSI']);
export function pediatricAdimeEnabled(env){
 return releaseFeature(env,'PEDIATRIC_ADIME_ENABLED');
}
export const pediatricMode=env=>pediatricAdimeEnabled(env)?(productionIdentity(env)?'clinical':'uat'):'disabled';
export const pediatricRpcEnabled=(env,method)=>pediatricAdimeEnabled(env)&&(method!=='syncRekapADIME'||pediatricMode(env)==='uat');
export const isPediatricRpc=method=>PEDIATRIC_RPC.includes(method);
