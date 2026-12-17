# SI-PAPI GIZI — paket integrasi uji

Portal responsif + NCP Care Pro Team gizIdes + Status Gizi Neonatus dan Balita,
dalam satu repositori. Proyek Firebase yang sudah ada: `si-papigizi`.
Database pasien tetap Google Sheets. Source asli: NCP commit b2a51d2 dan
Status Gizi commit 1286181. Rumus klinis dan materi grafik asal dipertahankan,
bukan divalidasi ulang. Paket ini untuk UJI dengan data fiktif, belum layak
mengolah rekam medis asli tanpa pengujian end-to-end dan persetujuan instansi.

## 1. Cara kerja dan batas keamanan
- Hanya portal di `public/`. HTML kedua aplikasi dikirim oleh Cloud Functions
  setelah cookie sesi Firebase yang sah, status aktif, dan izin Firestore
  (`users/{uid}`, `accessNcp`, `accessApp2`) diperiksa.
- Cookie `__session` HttpOnly, Secure, SameSite=Lax, 30 menit. Untuk menerbitkan
  sesi baru dibutuhkan autentikasi Firebase baru (maks. 5 menit sejak login).
  Jika sesi habis, keluar dan login kembali. Tombol keluar menghapus cookie
  dan mengakhiri SDK session. Token yang telah dicuri tetap berisiko hingga
  kedaluwarsa atau revokasi. Akun nonaktif/izin dicabut ditolak pada permintaan
  berikutnya; halaman terbuka mengecek ulang tiap 30 detik ketika terlihat.
- Semua API pasien mewajibkan sesi, active===true, accessApp2===true, operasi
  yang diizinkan, JSON, dan origin portal yang tepat untuk POST. Tidak ada
  CORS publik. Cloud Functions invoker public menerima HTTP dari Hosting,
  tetapi menolak permintaan yang tidak lolos pemeriksaan aplikasi.
- Data pasien tidak disimpan di localStorage. Data LMS khusus yang ditempel
  juga hanya tersedia selama halaman dibuka. NCP tetap kalkulator/formulir
  lokal (tidak menyimpan ke Sheets). Cetakan/clipboard/download oleh pengguna
  sah tetap di luar kontrol portal. Tidak ada larangan menyalin kode yang
  telah diunduh oleh pengguna yang sah.
- Spreadsheet Pasien/Pengukuran tetap, tanpa migrasi data. Simpan manual
  (bukan autosave), konflik versi wajib muat ulang. Operasi tulis dibungkus
  batch atomik Sheets API dan lock Firestore; input teks ditulis string
  literal (bukan formula). Jangan edit spreadsheet langsung selama backend
  berjalan, dan matikan semua penulis Apps Script lama sebelum penggunaan
  produksi. Lock fail-closed jika hasil tulis tidak pasti.
- Hak akses hanya tingkat aplikasi. Semua pemegang izin accessApp2 dapat
  mencari dan membaca pasien pada spreadsheet terkonfigurasi. Belum ada
  pembatasan per unit/pasien, audit klinis lengkap, atau validasi klinis.
  Batas awal: 20.000 baris per sheet, list 1.000, hasil pencarian 20, maksimal
  500 pengukuran per penyimpanan.
- Rules yang disertakan adalah SALINAN rules portal sebelumnya, bukan
  perintah menimpa rules aktif. Admin menambah akun melalui SDK browser
  seperti portal lama: pembuatan akun Auth saja tidak memberi profil/hak
  akses. Jika perlu larangan registrasi publik, rancang provisioning admin
  server-side dan evaluasi pengaturan Auth/Identity Platform.
- Kunci service account tidak disimpan di GitHub atau di perangkat.
  Source aplikasi yang dulu publik tidak bisa dibuat kembali rahasia dari
  salinan pihak lain. Old GitHub Pages/Apps Script harus ditutup; portal
  ini tidak secara otomatis memblokir URL deployment lama.

## 2. Siapkan IAM (Google Cloud project si-papigizi)
Lakukan sebagai pemilik/administrator proyek yang sah. Jangan beri Owner,
Editor, Firebase Admin, atau Service Account Token Creator tingkat proyek
kepada Service Account runtime.

### 2A. Runtime yang telah dibuat
https://console.cloud.google.com/iam-admin/iam?project=si-papigizi

Pastikan `sipapi-gizi-backend@si-papigizi.iam.gserviceaccount.com` ada.
- Role Cloud Datastore Viewer (`roles/datastore.viewer`).
- Custom role SI-PAPI GIZI Session Manager, ID `sipapiSessionManager`:
  - firebaseauth.users.get
  - firebaseauth.users.createSession
- Buat custom role baru SI-PAPI GIZI Write Lock, ID `sipapiWriteLock`,
  stage General Availability, permissions:
  - datastore.entities.create
  - datastore.entities.delete
  Berikan kepada runtime yang sama. Izin ini bekerja pada tingkat database/
  project; jangan beri Cloud Datastore User bila tidak diperlukan. Backend
  hanya memakai izin tulis tersebut untuk membuat/menghapus lock internal.
  Firestore client rules TIDAK membatasi Admin SDK, sehingga perlindungan
  aplikasi bergantung pada IAM dan kode server.
- Jika deployer tidak punya iam.serviceAccounts.actAs, buka Service Accounts
  > akun runtime > Permissions > Grant access: tambahkan akun Google
  deployer sebagai Service Account User pada akun runtime itu saja.
  Jangan berikan role ini kepada semua pengguna aplikasi.
- Jangan mengubah akun bawaan Firebase Admin SDK atau Google service agent.

### 2B. Identitas Sheets terpisah (tambahan penting)
Google Sheets memerlukan scope OAuth Workspace. Agar Cloud Functions bisa
meminta token scope Sheets tanpa file private key, gunakan impersonasi
antar dua service account (bukan self-impersonation).

1. Buka Service Accounts:
   https://console.cloud.google.com/iam-admin/serviceaccounts?project=si-papigizi
2. Create service account: nama SI-PAPI GIZI Sheets, ID `sipapi-gizi-sheets`.
   Alamat: `sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com`.
   Jangan beri role project dan jangan create key.
3. Buka akun baru tersebut > Permissions > Grant access. New principal:
   `sipapi-gizi-backend@si-papigizi.iam.gserviceaccount.com`
   role: Service Account Token Creator (`roles/iam.serviceAccountTokenCreator`).
   **Berikan pada resource akun Sheets saja, bukan project IAM.**
   Akun Sheets hanya memiliki akses ke spreadsheet yang dibagikan.
4. Aktifkan IAM Service Account Credentials API:
   https://console.cloud.google.com/apis/library/iamcredentials.googleapis.com?project=si-papigizi
5. Pastikan Sheets API juga aktif:
   https://console.cloud.google.com/apis/library/sheets.googleapis.com?project=si-papigizi
6. Share spreadsheet UJI ke alamat akun Sheets baru sebagai Editor; General
   access Restricted. Setelah terkonfirmasi, hapus akses Editor langsung
   runtime lama dari spreadsheet uji jika tidak diperlukan. Jangan sentuh
   daftar izin produksi saat masih uji. Jika kebijakan Workspace melarang
   sharing ke service account, hubungi admin instansi; jangan buka akses publik.

## 3. Spreadsheet uji
1. Buat Google Sheet baru tanpa data asli, bernama SI-PAPI GIZI - Database Uji.
2. Buat tab dengan nama persis Pasien dan Pengukuran.
3. Paste baris header (A1) dari `docs/header-Pasien.tsv` dan
   `docs/header-Pengukuran.tsv`. Jika header tidak terpisah otomatis,
   Data > Split text to columns > Tab. Pasien 19 kolom A:S; Pengukuran 14
   kolom A:N. Gunakan kolom identitas/No RM sebagai plain text agar nol
   di depan tidak hilang. Jangan gunakan formula pada area database.
4. Share hanya dengan pihak berwenang dan Service Account Sheets di atas.
5. Ambil Spreadsheet ID sendiri dari URL, antara /d/ dan /edit.
   Jangan kirim ID atau isi spreadsheet ke chat. Simpan secara lokal
   pada tahap berikutnya. Tidak ada ID spreadsheet produksi dalam ZIP.

## 4. Persiapan laptop (Windows/macOS/Linux)
- Ekstrak ZIP ke folder baru; buka terminal di folder SI-PAPI-GIZI-Secure.
- Instal Node.js 22 LTS: https://nodejs.org/en/download
- Jalankan perintah:

    node -v
    npm -v
    npm install -g firebase-tools
    firebase --version
    firebase login
    firebase projects:list

Pastikan akun Anda benar dan project si-papigizi muncul. Jangan jalankan
firebase init di folder ini: konfigurasi proyek sudah ada.

    cd functions
    npm ci
    npm test
    cd ..

Tes ini menggunakan data fiktif dan mock, tidak menyentuh Firebase atau
Sheets asli. Seluruh tes harus PASS. Node 22 adalah runtime deployment.
Buat file `functions/.env.si-papigizi` sesuai contoh `.env.example`.

    SIPAPI_SHEET_ID=ID_SPREADSHEET_UJI_ANDA
    SIPAPI_SHEETS_ACCOUNT=sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com

Jangan masukkan tanda kutip/URL lengkap; hanya ID. Pastikan file tidak
berakhiran .txt (Windows Notepad: Save as type All files). File .env
diabaikan Git. Tidak perlu membuat atau mendownload service-account JSON.

## 5. Upload repository PRIVATE (opsional sebelum deploy)
Repositori GitHub baru diasumsikan kosong. Jalankan dari root ekstraksi:

    git init
    git add .
    git status --short
    git commit -m "Integrate SI-PAPI GIZI protected portal"
    git branch -M main
    git remote add origin https://github.com/agusmanik25/SI-PAPI-GIZI.git
    git push -u origin main

Pastikan git status tidak menampilkan node_modules/ atau .env.si-papigizi.
Jika repo sudah punya commit README, jangan force-push; clone repo ke
folder lain lalu salin file paket (selain .git) dan commit di sana.
Login GitHub sesuai prosedur resmi. Jangan kirim personal access token
ke chat. Tidak perlu menyalakan GitHub Pages.

## 6. Deployment (setelah menyetujui biaya)
Functions gen 2 perlu Blaze; tidak ada jaminan Rp 0. Minimum instances 0,
maksimum 2, concurrency 4. Ini bukan batas tagihan. Periksa kuota Firebase,
Cloud Run, Cloud Build, Artifact Registry, log, egress dan biaya terkait.
Pasang notifikasi anggaran (bukan hard cap) sebelum deployment.
https://firebase.google.com/docs/projects/billing/budget-alerts

1. Buka Firebase Console > project si-papigizi. Pastikan default Hosting
   site si-papigizi.web.app belum dipakai untuk layanan lain. Backup bila ada.
2. Setelah menyetujui potensi biaya, upgrade ke Blaze. Jangan pilih proyek lain.
3. Pastikan IAM, file env, npm ci dan tests sudah selesai. Jalankan:
   
       firebase deploy --only functions:gateway,hosting --project si-papigizi

   Jangan menambahkan firestore ke perintah: rules produksi yang berfungsi
   dipertahankan. CLI mungkin meminta enable API Cloud Functions, Cloud Run,
   Cloud Build, Artifact Registry; review dan ikuti jika disetujui. Jika ada
   error izin, jangan grant Owner secara serampangan; cek docs/PENGUJIAN.md.
4. Buka https://si-papigizi.web.app. Jika login gagal karena domain, periksa
   Authentication > Settings > Authorized domains, tambahkan nama host
   yang sesuai. Backend saat ini menerima origin host web.app dan
   firebaseapp.com saja. Hosting custom domain perlu update allowlist
   di functions/index.js lalu deploy ulang.
5. Ikuti seluruh uji di docs/PENGUJIAN.md; jangan gunakan pasien asli.

## 7. Setelah lulus uji dan persetujuan instansi
- Backup database asli di lokasi yang disahkan instansi. Pastikan header
  konsisten, format tanggal ISO/Sheets date valid, kunci No RM + bayi ke-
  unik. Backend tidak melakukan migrasi header secara otomatis.
- Tinjau keamanan, privasi, kebijakan rekam medis, pelaporan insiden,
  perhitungan klinis, audit akses, pembatasan unit dan retensi data.
- Hentikan penulis Apps Script lama dan edit langsung spreadsheet.
  Jika web app lama publik dan data asli ada, segera koordinasikan
  pembatasan akses; jangan menunggu migrasi bila ada paparan.
- Share spreadsheet asli hanya ke identitas Sheets yang tepat dan pihak
  berwenang. Ubah ID production secara lokal di .env lalu deploy Functions.
  Ulangi uji dengan lingkungan yang telah disetujui (hindari data nyata
  dalam tes).
- GitHub Settings > Pages > Unpublish site di repositori lama (jika ada).
  Ubah kedua repo lama menjadi Private setelah backup; GitHub repo private
  saja tidak otomatis membuat Pages private. Apps Script:
  Deploy > Manage deployments > Archive semua web app lama yang terkait;
  audit juga URL versi/test serta deployment lain yang punya akses data.
- Portal ChatGPT lama masih menunjuk ke URL lama; gantikan tautan/arsipkan
  jika disetujui. Uji dari jendela private: URL lama harus tidak menyajikan
  aplikasi/database, dan URL baru menolak akses tanpa login.

## Rujukan resmi
- https://firebase.google.com/docs/auth/admin/manage-cookies
- https://firebase.google.com/docs/hosting/manage-cache
- https://firebase.google.com/docs/functions/get-started
- https://firebase.google.com/docs/functions/manage-functions
- https://cloud.google.com/iam/docs/service-account-impersonation
- https://cloud.google.com/iam/docs/service-account-creds
- https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate
- https://developers.google.com/workspace/sheets/api/scopes
- https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site

## Integrasi Instalasi Gizi RSMS v1.3.0
Dua modul tambahan (asuhan gizi dewasa dan pencatatan/grafik suhu) memakai autentikasi SI-PAPI pada Cloudflare Worker. Lihat [panduan integrasi v1.3.0](cloudflare/docs/INTEGRASI-INSTALASI-V1.3.0.md) dan [schema database warisan](cloudflare/docs/INSTALASI-DATA-SCHEMA.md). Paket kandidat uji, bukan deployment otomatis.

- [Pembaruan v1.3.1: Asuhan Gizi Dewasa](cloudflare/docs/ASUHAN-DEWASA-V1.3.1.md).
