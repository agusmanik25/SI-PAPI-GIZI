# SI-PAPI GIZI — Cloudflare Workers (uji)
Satu repositori GitHub Private, Firebase Spark, Cloudflare Workers Free,
Google Sheets. Versi alternatif terpisah dari paket Firebase Cloud Functions
yang sudah diunggah. Tidak perlu mengaktifkan Blaze jika seluruh backend
benar-benar berjalan di Workers. **Jangan gunakan data pasien asli sebelum
uji integrasi dan persetujuan instansi.** Tidak ada deployment cloud atau
perubahan akun/izin/database yang dilakukan saat membuat paket ini.

## 1. Arsitektur dan perubahan penting
- Portal yang sudah Anda buat tetap sama, termasuk login email/password,
  manajemen pengguna admin dan profil Firestore `users/{uid}` (name, role,
  active, accessNcp, accessApp2, unit). Tidak perlu registrasi ulang.
- Worker mengizinkan hanya domain APP_ORIGIN, melayani portal di / dan
  /index.html. Kedua aplikasi dibuka melalui /apps/ncp dan /apps/status-gizi.
  Assets memiliki run_worker_first=true, html_handling=none dan tidak ada
  fallback asset untuk URL lain. **Jangan mengubah aturan ini**, jangan
  deploy folder assets dengan Cloudflare Pages/direct upload/public hosting.
  URL langsung /private/ncp.html atau /private/status-gizi.html ditolak.
- Firebase Auth REST accounts:lookup memvalidasi ID token pengguna pada
  project si-papigizi; backend memeriksa localId, expiry, project, disabled
  dan validSince. Firestore REST memakai ID token pengguna, sehingga Rules
  yang sudah disiapkan berlaku. Profil dibaca dari server pada tiap permintaan.
  Tidak menggunakan Firebase Admin SDK atau Cloud Functions.
- Cookie host-only __Host-sipapi, HttpOnly Secure SameSite=Lax, ditandatangani
  HMAC-SHA256, maksimum 30 menit dan tidak melampaui masa ID token. Login
  baru max 5 menit untuk membuat sesi. Logout menghapus cookie dan SDK
  session; token/cookie yang tercuri tetap berisiko sampai expiry/revokasi.
  Akun nonaktif/hak dicabut ditolak pada request berikutnya, halaman app
  mengecek ulang tiap 30 detik ketika aktif. API POST mewajibkan origin dan JSON.
- Cloudflare Durable Object SQLite (tersedia di Workers Free) membatasi
  penyimpanan bersamaan dengan lock persisten, versi record dan atomic
  Sheets batchUpdate. Tidak menyimpan data pasien di DO, hanya lock.
  Simpan manual, bukan autosave. Kode kalkulasi/grafik asli tetap dipertahankan.
  Jika status tulis tidak pasti, lock tetap ada dan harus dipulihkan manual.
- **Perubahan kredensial:** Cloudflare di luar Google Cloud tidak memakai
  identitas runtime Cloud Functions. Versi uji ini membutuhkan private key
  service account khusus Sheets sebagai secret Cloudflare yang terenkripsi.
  Ini berbeda dari paket Firebase tanpa key. Kunci jangka panjang menambah
  risiko; jangan membuatnya jika kebijakan instansi melarang. Pertimbangkan
  Firebase/Google Cloud atau solusi keyless yang ditinjau keamanan sebagai
  alternatif. Tidak ada private key sungguhan di dalam ZIP atau GitHub.
- Hak akses masih tingkat aplikasi: setiap pemegang accessApp2 dapat
  membaca semua data di spreadsheet yang dikonfigurasi. Belum ada pembatasan
  per pasien/unit atau audit medis menyeluruh. Pilot maksimal 2.000 baris
  berisi data per tab, daftar 500, hasil pencarian 20, 200 pengukuran per save.
  Spreadsheet bukan database transaksional; jangan ada penulis lain,
  misalnya Apps Script lama atau edit manual selama operasi tulis.
- Perhitungan klinis tidak divalidasi ulang, kode medis sumber dipertahankan.
  Perangkat bersama: logout, hapus data situs lama; cetak atau salinan
  oleh pengguna yang berizin di luar kontrol aplikasi.
- URL lama tetap dapat diakses sampai Anda membatasi/menonaktifkannya.
  Jika URL Apps Script lama terbuka dan menggunakan data asli, koordinasikan
  pembatasan segera. Jangan mengandalkan portal untuk mengamankan URL lama.

## 2. Biaya minimum
Workers Free, Durable Objects SQLite Free, Firebase Spark untuk Auth dan
Firestore, Sheets API. Tidak perlu menyalakan Firebase Blaze atau Cloud
Functions. Free bukan jaminan uptime: batas Workers Free termasuk CPU
10 ms per request, kuota request harian, subrequest, dan DO; Firestore
serta Google Sheets juga memiliki kuota. Saat kuota habis, aplikasi dapat
menolak request atau error. Cek dashboard usage setiap tahap. Jangan
mengaktifkan paket Paid secara otomatis untuk mengatasi error limit.
Sesi 30 menit, polling dan pembacaan profil server dapat memakai kuota.
Subdomain workers.dev disediakan Cloudflare; domain sendiri opsional.

## 3. Upload dari Codespaces ke repositori GitHub yang sudah ada
Gunakan repo PRIVATE `agusmanik25/SI-PAPI-GIZI`. Jangan mengganti paket
Firebase di root. ZIP ini hanya menambah folder cloudflare/.
1. Buka Codespaces repo yang sama. Di Explorer, Upload file ZIP ini.
2. Dari Terminal, jalankan:

    cd /workspaces/SI-PAPI-GIZI
    unzip -t SI-PAPI-GIZI-Cloudflare.zip
    unzip SI-PAPI-GIZI-Cloudflare.zip
    cp -R SI-PAPI-GIZI-Cloudflare/cloudflare .
    git status --short

   Jika folder cloudflare sudah ada, backup dan periksa isinya sebelum
   melakukan cp agar tidak menimpa pekerjaan. Jangan commit ZIP atau
   folder ekstraksi ganda.
3. Jalankan pengujian (Node 22 LTS atau yang kompatibel):

    cd cloudflare
    npm ci
    npm test
    npm run dry-run
    cd ..

   npm test memakai mock; dry-run tidak membuat deployment.
4. Commit hanya folder cloudflare yang baru:

    git add cloudflare
    git diff --cached --stat
    git commit -m "Add SI-PAPI GIZI Cloudflare Workers"
    git push origin main

   Pastikan tidak ada .dev.vars, .env, key JSON, node_modules, data pasien
   atau ZIP pada daftar file commit. Jika repo bukan main, sesuaikan
   branch atau merge perubahan setelah review. Jangan force-push.
5. (Opsional) pindahkan ZIP dan folder ekstraksi ganda ke luar repo setelah
   push sukses. Jangan menghapus package Firebase lama.

## 4. Setup spreadsheet dan identitas Google (khusus uji)
- Sheets API sebelumnya sudah aktif.
- Gunakan Service Account yang sudah dibuat:
  `sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com`.
  Jika belum dibuat, buat di Google Cloud Service Accounts tanpa role
  project dan tanpa domain-wide delegation. Jangan gunakan service
  account runtime sipapi-gizi-backend, akun Firebase Admin, atau akun Owner.
- Spreadsheet UJI tetap Restricted, share hanya kepada pihak berwenang
  dan sipapi-gizi-sheets sebagai Editor. Tab tepat Pasien dan Pengukuran,
  header dari docs/header-Pasien.tsv dan docs/header-Pengukuran.tsv.
  Gunakan A1, split text to columns by tab jika perlu, No RM plain text.
  Tidak ada formula atau data asli. Ambil ID sendiri di URL antara /d/ dan /edit.
- Pastikan akun Sheets tidak memiliki izin ke file produksi atau project
  role tambahan. Konfigurasi IAM lama untuk Firebase tidak dibutuhkan
  Worker, tetapi tidak dihapus otomatis.
- **Pembuatan credential (hanya bila Anda menyetujui risiko dan diizinkan):**
  https://console.cloud.google.com/iam-admin/serviceaccounts?project=si-papigizi
  Pilih akun SHEETS, Keys > Add key > Create new key > JSON.
  Simpan sementara di perangkat yang dipercayai, jangan upload file ini
  ke Codespaces, GitHub, chat, spreadsheet, atau folder assets.
  Anda akan menyalin isi JSON langsung ke secret Cloudflare di tahap 6.
  Setelah terpasang, hapus salinan lokal yang tidak diperlukan, dan
  catat key ID di catatan admin tanpa material private key. Rotasi/revoke
  key pada Service Accounts > Keys bila tidak digunakan atau diduga bocor.
  Jika pembuatan key ditolak kebijakan organisasi, JANGAN menonaktifkan
  kebijakan atau mencari bypass; gunakan paket Firebase tanpa key / diskusikan
  desain keyless dengan administrator instansi.

## 5. Deployment dari GitHub melalui Cloudflare
1. Buka https://dash.cloudflare.com dan login akun Anda.
2. Pilih Workers & Pages (atau Compute / Workers), Create application,
   pilih Worker, Import a repository / Connect GitHub. Izinkan GitHub app
   Cloudflare mengakses **hanya** repositori SI-PAPI-GIZI (private).
3. Pilih repo tersebut, production branch main. Nama Worker `si-papi-gizi`.
   Pastikan belum ada Worker dengan nama itu yang menjalankan layanan lain.
   Atur root directory **cloudflare**, bukan root repo, dan bukan assets.
   Build command: `npm ci && npm test`
   Deploy command: `npx wrangler deploy`
   Pilih Workers Free. Jangan gunakan Pages, direct upload aset, atau
   template GitHub Pages. Bila menu tidak menyediakan root directory,
   gunakan pengaturan Builds/Settings dan isi root directory sebelum deploy.
   Jika Git integration tidak tersedia, gunakan opsi Codespaces pada §8.
4. Deploy pertama menghasilkan Worker domain:
   https://si-papi-gizi.SUBDOMAIN_ANDA.workers.dev
   Placeholder APP_ORIGIN sengaja membuat layanan fail closed (503) sampai
   konfigurasi benar. Catat domain yang ditampilkan, bukan contoh di atas.
   Jangan mengubah ke "allow all".
5. Di Codespaces, edit cloudflare/wrangler.jsonc, hanya APP_ORIGIN menjadi
   URL HTTPS yang persis sesuai domain sebenarnya tanpa slash akhir.
   Contoh (ganti nama akun): https://si-papi-gizi.agusmanik25.workers.dev
   Commit dan push perubahan konfigurasi ini. Cloudflare Builds deploy ulang
   secara otomatis. Jika domain/mode Preview muncul, preview sengaja
   dinonaktifkan, jangan diaktifkan tanpa review.

## 6. Set secret di Cloudflare Dashboard (bukan di GitHub)
Worker > Settings > Variables and Secrets > Add. Pilih tipe **Secret**
untuk nilai berikut; simpan/deploy perubahan sesuai petunjuk UI.

- SESSION_SECRET: acak 64 karakter hex (32 byte). Buat dari terminal
  lokal/Codespaces dengan `openssl rand -hex 32`. Salin langsung ke
  secret dashboard, jangan tampilkan ke chat/log/commit.
- SESSION_SECRET_V2: kunci cookie sesi terpisah, 64 karakter hex. Pada instalasi yang sudah berjalan pertahankan nilai yang benar; tidak perlu rotasi untuk audit v1.4.7. SESSION_SECRET tetap diperlukan untuk pembatasan login username.
- SIPAPI_SHEET_ID: ID spreadsheet UJI saja.
- GOOGLE_SHEETS_CREDENTIALS_V2: seluruh isi file JSON service account Sheets
  yang telah dibuat (teks JSON, jangan diapit kutip tambahan, jangan tempel
  ke wrangler.jsonc atau environment variable plaintext). Dashboard tidak
  menampilkan kembali nilai secret setelah disimpan.

Nilai Firebase Web API key dan Project ID sudah sesuai portal. API key
web adalah konfigurasi publik, bukan private key. Jika API key dibatasi
dan lookup dari Worker gagal, review pembatasan Identity Toolkit API
di Google Cloud dengan admin; jangan menanggalkan semua pembatasan.
Setelah secret tersedia, buka domain asli. Ketika tidak ada secret,
kode menolak login atau aksi terkait, bukan menyediakan aplikasi tanpa izin.

## 7. Firebase dan tes langsung
- Firebase Authentication > Settings > Authorized domains: tambahkan
  hanya host Worker yang benar (tanpa https:// atau path) bila diperlukan.
  Email/Password sudah aktif. Firestore Rules lama tidak di-deploy ulang.
- Buka domain Worker, login admin. Pastikan users/{uid} aktif dan
  accessNcp/accessApp2 true bagi akun uji. Akun biasa tidak boleh melihat
  menu Manajemen Pengguna. Uji tanpa login, akun nonaktif, salah hak,
  logout, akses URL /private/* dan API; ikuti docs/PENGUJIAN.md lengkap.
- Buat dan simpan pasien FIKTIF, muat kembali, uji konflik dari dua browser.
  Jangan gunakan data asli sampai integrasi dan review independen lulus.
- Jika error 1102, 429, atau kuota terlampaui, jangan naikkan plan tanpa
  persetujuan. Kurangi ukuran sheet/pengujian, diagnosis log generik,
  tinjau kembali batas Free. Tidak ada jaminan kinerja produksi.
- Setelah uji lulus dan persetujuan instansi, audit privacy, backup,
  legal, akses unit/pasien, logging, validasi klinis; lakukan cutover saja
  setelah penghentian penulis lama dan pengaturan credential disetujui.
  Private repository tidak dengan sendirinya menutup GitHub Pages lama.
  Lakukan Unpublish Pages dan Archive Apps Script deployment lama sesuai
  kebutuhan. Jangan menonaktifkan akses sistem produksi tanpa koordinasi.

## 8. Opsi deploy dari terminal Codespaces (alternatif Git integration)
Repo tetap sumber kode. Gunakan Wrangler dengan OAuth akun Cloudflare Anda,
bukan token dari orang lain. Dari folder cloudflare:

    npm ci
    npm test
    npx wrangler login

Jika login OAuth localhost tidak dapat dibuka di Codespaces, gunakan
deployment Git dashboard di tahap 5, atau buat Cloudflare API token terbatas
pada akun/izin Workers sesuai panduan resmi dan masukkan lewat Codespaces
Secret (bukan git, bukan chat). Jangan menggunakan Global API Key.
Setelah APP_ORIGIN benar:

    npx wrangler deploy

Atur secret melalui dashboard tahap 6. Jangan menggunakan keduanya
(Git auto deploy dan manual deploy) secara bersamaan tanpa koordinasi.
Staging no-live-data; deployment pertama hanya untuk uji.

## 9. Referensi resmi
- https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/
- https://developers.cloudflare.com/workers/static-assets/routing/worker-script/
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://firebase.google.com/docs/reference/rest/auth
- https://firebase.google.com/docs/firestore/use-rest-api
- https://developers.google.com/identity/protocols/oauth2/service-account

## Integrasi Instalasi Gizi RSMS v1.3.0
Lihat [INTEGRASI-INSTALASI-V1.3.0.md](docs/INTEGRASI-INSTALASI-V1.3.0.md) untuk hak akses tambahan, konfigurasi database, deployment dan langkah uji penerimaan. Protokol aplikasi Status Gizi tetap sipapi-1.2.1.

## Audit keamanan v1.4.7 (revisi terpadu, belum deployment)
Lihat docs/AUDIT-KEAMANAN-V1.4.7.md untuk kebijakan 7 hari/8 jam, revokasi Worker, pengujian, batasan, dan prosedur sebelum rilis. Aturan firestore.rules yang diperbarui harus diuji dan dipasang secara terpisah melalui Firebase Console. Sesi lama mungkin memerlukan login ulang setelah patch.

### Audit performa v1.4.7 revisi terpadu
Baca [audit performa](docs/AUDIT-PERFORMA-V1.4.7.md) untuk penghematan request, kebijakan retry baca, antrean tulis, pembatasan respons, kuota, backup dan kriteria penerimaan. Tes lokal 281 lulus, 0 gagal. Tidak ada perubahan konfigurasi atau data produksi, belum deployment.

### Audit integrasi akhir v1.4.7
Baca [audit integrasi akhir](docs/AUDIT-INTEGRASI-V1.4.7.md). 287 tes otomatis lulus, termasuk enam integrasi melalui Worker dan simulasi penyimpanan; build template deterministik. Kompatibilitas pemasangan diuji terhadap empat basis lokal. Status: kandidat untuk ZIP, belum deployment. Uji browser, npm ci/dry-run Wrangler, aturan Firebase dan penerimaan klinis tetap diperlukan.

### v1.4.7 Revisi Terpadu — paket akhir
Lihat [catatan kandidat rilis](docs/UPDATE-V1.4.7-REVISI-TERPADU.md). Audit 1–8 dan patch PES disatukan; revisi kompatibilitas 302 tes lulus. Verifikasi tambahan Fenton LMS 2025 ditunda, dataset belum diaktifkan klinis. Periksa flag riwayat PES, aturan Firebase dan uji penerimaan lokal sebelum deployment.

### Koreksi kompatibilitas commit 3b93fdc
Berdasarkan lima file asli terverifikasi dari repository, transport pemantauan Status Gizi menggunakan `GOOGLE_SHEETS_CREDENTIALS_V2` secara eksklusif (tanpa fallback ke nama lama atau kredensial Instalasi). Pertahankan secret tersebut dan `SESSION_SECRET_V2` untuk cookie, serta `SESSION_SECRET` yang sudah digunakan pembatasan login username. Dokumentasi historis yang menyebut GOOGLE_SHEETS_CREDENTIALS mengacu pada salinan lama; ikuti konfigurasi V2 ini. Tidak perlu rotasi atau mengungkap nilai secret.
