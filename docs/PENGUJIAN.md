# Uji keamanan dan fungsi — hanya data fiktif

## Checklist pra-deployment
- [ ] Firebase Email/Password aktif; profil users/{uid} sesuai skema.
- [ ] Field active, role, accessNcp dan accessApp2 benar (boolean).
- [ ] Spreadsheet uji kosong, restricted, kedua header tepat.
- [ ] Sheets-only SA memiliki Editor pada file uji saja.
- [ ] Runtime SA punya Datastore Viewer, custom Session Manager dan Write Lock.
- [ ] Runtime punya Token Creator pada akun Sheets saja.
- [ ] Sheets API dan IAM Credentials API aktif. Tidak ada file kunci.
- [ ] Repo PRIVATE, .env dan node_modules tidak di-commit.
- [ ] npm test lulus; baca batasan README sebelum deployment.

## Uji browser setelah deployment
1. Buka tab incognito (tanpa login):
   - https://si-papigizi.web.app/apps/ncp → kembali ke portal.
   - https://si-papigizi.web.app/apps/status-gizi → kembali ke portal.
   - https://si-papigizi.web.app/api/check/status-gizi → HTTP 401.
2. Login sebagai admin aktif dengan kedua izin true. Kedua aplikasi harus
   dapat dibuka. Kembali ke portal menggunakan link atas. Uji tampilan
   desktop/mobile, grafik, kalkulator, pencetakan, kembali.
3. Login akun uji hanya NCP. Menu manajemen tidak tampil, tombol status gizi
   nonaktif. Coba URL /apps/status-gizi langsung: kembali ke portal.
4. Login akun uji hanya Status Gizi. URL /apps/ncp harus ditolak.
5. Nonaktifkan akun uji dari admin di browser berbeda. Tab aplikasi uji
   harus ditolak pada permintaan berikutnya atau polling sekitar 30 detik.
   Logout dari portal, uji URL langsung dan tombol Back, termasuk tab lain.
6. Admin tanpa accessApp2: API pasien harus ditolak walau role admin.
7. Dalam browser aktif dengan izin status gizi, pada DevTools console:
   
       fetch('/api/pasien',{method:'POST',headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'ping',args:[]})}).then(r=>r.json()).then(console.log)

   Hanya nama spreadsheet uji dan versi backend yang dikembalikan.
   Lakukan juga di tab tanpa login: HTTP 401. Tanpa izin app2: 403.
   Jangan paste token atau data pasien ke console/chat.
8. Buat pasien fiktif, RM TEST-001, bayi A, nama Bayi Fiktif 1, dengan
   tanggal uji yang valid. Isi data pengukuran fiktif; klik Simpan ke
   spreadsheet. Pastikan satu baris Pasien dan baris Pengukuran sesuai,
   data lain tidak berubah. Muat kembali dan cek grafik.
9. Buat TEST-001, bayi B. Pastikan rekam A tetap ada. Coba membuat ulang A
   tanpa memuat: harus ditolak, tidak menimpa data.
10. Buka pasien A pada dua sesi yang sah. Simpan perubahan di sesi pertama,
    lalu simpan dari sesi kedua: konflik versi, diminta memuat ulang.
11. Uji hapus satu pengukuran fiktif, simpan manual dan lihat hanya baris
    yang sesuai dihapus isinya (baris milik pasien lain tetap).
12. Coba isi nama fiktif yang diawali '=': spreadsheet menyimpan teks,
    tidak mengeksekusi formula. Jangan membuka ekspor CSV di luar prosedur.
13. Uji akses spreadsheet dari akun yang tidak diberi share. Harus ditolak.
14. Pastikan tidak ada glog atau data fenton di localStorage portal baru.
    Hapus data situs deployment lama dari perangkat yang telah digunakan.
15. Tinjau Cloud Functions logs (jangan log data klinis, token, request body).
    Periksa billing/kuota; bila ada anomali nonaktifkan deployment uji.

## Troubleshooting
- PERMISSION_DENIED / 403 saat backend akses Auth atau Firestore:
  pastikan serviceAccount fungsi adalah sipapi-gizi-backend, custom
  permission tepat dan propagasi IAM selesai. Periksa profil serta rules.
- Gagal membuat token Sheets: cek IAM Credentials API, Token Creator pada
  resource sipapi-gizi-sheets untuk runtime, bukan self-impersonation.
- Google Sheets 403/404: periksa ID spreadsheet uji, share dengan identitas
  Sheets (bukan hanya runtime), Sheets API, aturan Workspace.
- Header tidak sesuai: bandingkan file TSV. Jangan otomatis menambah
  kolom pada spreadsheet asli. Tinjau dan backup sebelum perubahan.
- Sesi berakhir: Keluar dan login ulang. Cookie 30 menit. Login saat
  komputer lain: sesi browser lama belum otomatis dicabut; nonaktifkan
  akun atau gunakan revocation dari proses admin resmi jika diperlukan.
- Tidak bisa deploy: periksa paket Blaze, role deployer, Cloud Functions
  deploy permissions dan actAs. Jangan gunakan akun pribadi sembarangan.
- Jika lock tetap ada setelah error jaringan: operasi tulis mungkin
  sudah terjadi. JANGAN hapus lock atau mengulang save secara buta.
  Administrator harus menghentikan/menunggu semua request tulis, memeriksa
  log dan data uji/backup, memastikan tidak ada operasi Sheets aktif,
  baru hapus dokumen _sipapi_internal/sheetsWriteLock via Firebase Console.
  Lock tidak berisi data pasien. Jangan memberikan akses lock ke klien.
- Jika npm test lulus tapi layanan gagal: mocks tidak membuktikan konfigurasi
  cloud. Uji langsung dengan data fiktif dan review konfigurasi.

## Hasil validasi paket yang dilakukan saat dibuat
- 12 unit test Node.js (mock Firebase/Sheets) untuk autentikasi, izin,
  CSRF, cookie, schema, konflik versi, write lock dan penulisan sel.
- Pemeriksaan sintaks JavaScript file backend serta seluruh script HTML.
- Dependency runtime diinstal, module Firebase dan Google Auth berhasil dimuat. npm audit --omit=dev pada versi terkunci melaporkan 0 advisory saat diperiksa (bukan jaminan bebas celah).
- Tes Node lokal dilakukan menggunakan Node 24; deployment ditargetkan Node 22.
- Tidak dilakukan deployment atau tes integrasi cloud, karena akun/
  IAM/Sheets/billing pengguna tidak diubah. Browser UI live belum diverifikasi.
