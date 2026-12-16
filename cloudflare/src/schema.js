'use strict';
const KEYS = ['rm', 'nm', 'sex', 'dob', 'gw', 'gd', 'dt', 'route', 'bw0', 'bw1',
              'l0', 'l1', 'h0', 'h1', 'pnw', 'gain', 'td'];
const HDR_PASIEN = ['No. RM', 'Nama', 'Jenis kelamin (M/F)', 'Tanggal lahir', 'GA lahir (minggu)',
  'GA lahir (+hari)', 'Tanggal pengukuran', 'Rute nutrisi (EN/PN)', 'BB lahir (g)', 'BB sekarang (g)',
  'PB lahir (cm)', 'PB sekarang (cm)', 'LK lahir (cm)', 'LK sekarang (cm)', 'PN dimulai (a=≤4 hari, b=>4 hari)',
  'Target kenaikan BB (g/kg/hari)', 'Hitung berat target (hari)', 'Terakhir diubah', 'Bayi ke- (kembar)'];
const HDR_UKUR = ['No. RM', 'Nama pasien', 'Tanggal', 'BB (g)', 'PB (cm)', 'LK (cm)', 'Bayi ke- (kembar)',
  'PMA (minggu)', 'Usia koreksi (hari)', 'z-score BB/U', 'z-score PB/U', 'z-score LK/U', 'z-score BB/PB', 'Acuan z-score'];

const AUDIT_HEADERS=['Username input','UID input','Username terakhir mengubah','UID terakhir mengubah'];
HDR_PASIEN.push(...AUDIT_HEADERS);
HDR_UKUR.push(...AUDIT_HEADERS);
export {KEYS,HDR_PASIEN,HDR_UKUR,AUDIT_HEADERS};
