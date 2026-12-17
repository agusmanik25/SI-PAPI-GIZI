# SI-PAPI GIZI v1.3.0 — Integrasi Instalasi Gizi RSMS

> **Catatan v1.3.1:** modul Instalasi kini hanya melayani asesmen dewasa dan suhu. Bagian anak/remaja dan WHO di panduan v1.3.0 ini adalah dokumentasi historis, bukan persyaratan aplikasi baru. Lihat [pembaruan v1.3.1](ASUHAN-DEWASA-V1.3.1.md).

Sumber SI-PAPI: arsip GitHub yang disediakan pemilik, commit 5554e467cad8080432a1754eb9d77e0c030becca (v1.2.1). Sumber modul baru: Sistem Informasi Instalasi Gizi RSMS Cloudflare v3.0.0. Integrasi ini menggunakan Worker SI-PAPI yang sama dan URL yang sama, bukan iframe atau redirect ke Worker pencatatansuhu. Belum di-deploy.

## Fungsi dan keputusan integrasi

- Login username/email + password, Firebase Authentication, cookie HttpOnly, verifikasi UID dan profil Firestore pada setiap permintaan, pengelolaan username, serta aplikasi NCP Care Pro dan Status Gizi Neonatus/Balita tetap seperti sumber.
- Dashboard setelah login mendapat dua kartu tambahan: Asuhan Gizi Anak dan Dewasa; Pencatatan dan Grafik Suhu. Halaman login tidak memperoleh daftar aplikasi.
- Hak akses baru `accessAsuhan` dan `accessSuhu` ditetapkan terpisah oleh administrator. Tidak ada pemberian otomatis, termasuk kepada admin, mengikuti kebijakan modul lama. Profil lama tanpa field baru tetap valid dan ditolak pada modul baru. Administrator yang juga memiliki hak modul dapat menjalankan diagnostik baca-saja untuk modul yang diizinkan.
- Modul asuhan dan suhu menggunakan 16 endpoint yang dibawa dari v3.0.0, dengan data dan rumus lama, termasuk grafik, riwayat, eNCPT, PES, pencarian RM dan dua format suhu. Tidak ada penggabungan spreadsheet, pengubahan kolom lama, atau migrasi riwayat.
- Worker SI-PAPI menyajikan halaman baru melalui `/apps/instalasi?page=home|asuhan|suhu_form|suhu_grafik`; API JSON `/api/instalasi/rpc/<fungsi>` memeriksa cookie dan profil server. Tidak ada akses anonim, CORS lintas-domain, Cloudflare Access JWT, atau token di browser selain sesi SI-PAPI yang sudah ada. Halaman menggunakan CSP nonce dan no-store; kembali ke portal untuk keluar. Sesi lama berakhir sesuai batas SI-PAPI.
- Username dan UID berasal dari registry yang diverifikasi server untuk semua penyimpanan baru. Nama nutrisionis/petugas yang dipilih dari master warisan tetap tersimpan di kolom lama. Username/UID tidak ditambahkan ke kolom spreadsheet modul baru; dicatat hanya sebagai event server sesudah commit (jika logging diaktifkan). Konfigurasi observability asli tetap false. Jika kebutuhan audit permanen diwajibkan, desain skema audit terpisah terlebih dahulu; jangan anggap event log sebagai bukti permanen.
- Binding `SHEETS_DB`, class SheetsDatabase, storage username, rate limiter, lock Status Gizi dan migration v1 dipertahankan. Migration v2 menambah class SQLite InstalasiWriteLock, dengan antrean append terpisah. Tidak menghapus atau mengganti namespace yang lama.
- Kredensial modul baru dipisahkan dari secret SI-PAPI lama, tidak pernah fallback. Database Status Gizi tidak boleh dijadikan database Instalasi. Penguncian hanya melindungi writer ini, bukan Apps Script, Worker terpisah, atau edit manual. Jangan jalankan writer paralel terhadap spreadsheet yang sama. Jika timeout/tidak terkonfirmasi, periksa riwayat sebelum mengulang.
- Tanggal/jam baru ditulis sebagai string ISO seperti versi v3.0.0, No RM teks eksplisit, angka tetap numerik. Validasi struktur aktual, formula dan laporan yang ada pada salinan sintetis. Rumus klinis dan tabel WHO diwariskan, belum diverifikasi menurut SOP klinis.

## File yang berubah

`cloudflare/assets/index.html` (dua kartu + admin permissions); `cloudflare/src/auth.js` (dua flag profil); `cloudflare/src/worker.js` (jalur baru dengan session yang sama); `cloudflare/wrangler.jsonc` (binding dan migration baru); `cloudflare/package.json` dan lockfile (1.3.0); `cloudflare/.dev.vars.example` (placeholder); `firestore.rules` (dua field boolean opsional). Semua file di `cloudflare/src/instalasi/`, `web/instalasi/`, build script dan dua test baru. File protected NCP dan Status Gizi, username.js, google.js, sheets.js, schema.js, legacy Firebase functions, serta Firebase app config tidak diganti. Versi protokol Status Gizi tetap sipapi-1.2.1.

## Tahap 1 — Cadangkan dan terapkan di branch uji

Gunakan repository **private** SI-PAPI-GIZI, bukan pencatatansuhu. Cadangkan commit main, database dan aturan Firestore aktual. Jaga secret serta data pasien di luar GitHub. Jika ada perubahan produksi terbaru setelah commit sumber, gunakan patch check. Lihat PANDUAN-UPDATE.md paket untuk perintah aman.

`cd cloudflare && npm ci && npm test && npm run dry-run`

Hasil uji Node lokal: **62/62 lulus**. Dependency Wrangler tidak tersedia dalam cache lokal saat penyusunan, sehingga dry-run Wrangler belum dapat dijalankan di lingkungan ini; jalankan di Codespaces sebelum push. Jangan lanjut jika gagal. Emulator Firestore dan UI browser aktual belum diuji.

## Tahap 2 — Firestore Rules yang kompatibel

1. Di Firebase Console proyek SI-PAPI, buka Firestore Database → Rules. Simpan salinan aturan live dan bandingkan dengan `firestore.rules` yang diterima. Jika aturan live sudah memiliki kustomisasi yang tidak ada pada sumber, jangan menimpanya; sesuaikan dua field secara sempit dan uji.
2. Periksa Rules Playground dengan akun/UID uji: admin aktif bisa mengubah permission akun lain, user biasa tidak bisa, admin tidak bisa mengubah profil sendiri, properti bukan boolean ditolak, field lama tetap bisa diedit.
3. Publikasikan aturan baru **sebelum** deployment portal (hanya Rules; tidak perlu deploy Hosting atau Functions legacy). Alternatif Firebase CLI dari root repo: `firebase deploy --only firestore:rules --project si-papigizi`, setelah yakin project/aturan sesuai.
4. Profil lama tidak perlu migrasi massal. Gunakan Manajemen Pengguna setelah portal baru berjalan. Untuk admin pertama, admin lain yang berwenang bisa mengedit hak aksesnya. Karena self-edit sengaja dilarang, apabila tidak ada admin kedua, pemilik Firebase dengan otorisasi dapat menambahkan field boolean sesuai peran melalui Firestore Console pada dokumen `users/<UID admin yang benar>`. Jangan mengubah role, password atau UID lainnya. Default false bagi petugas yang belum diberikan hak.

Referensi resmi: https://firebase.google.com/docs/rules/manage-deploy

## Tahap 3 — Siapkan database uji modul baru

- Buat dua spreadsheet uji berdasarkan format asli (tanpa data pasien asli); lihat `INSTALASI-DATA-SCHEMA.md`. Pertahankan nama tab, header dan tipe; atur zona waktu sesuai konfigurasi WITA jika memang sesuai SOP. Jangan menggunakan spreadsheet Status Gizi yang sudah berjalan.
- Google Cloud: aktifkan Sheets API, buat service account khusus instalasi, buat kunci JSON hanya jika diizinkan kebijakan organisasi. Beri izin Editor pada **dua spreadsheet uji yang berhak saja**, bukan semua file, tanpa domain-wide delegation atau akses publik. Jangan unggah JSON ke GitHub, chat, Firebase, atau frontend.
- Pada Cloudflare Worker **si-papi-gizi**, Settings → Variables and Secrets → Add Type Secret, tambah:
  - `INSTALASI_GOOGLE_CREDENTIALS`: seluruh isi file JSON service account modul baru.
  - `INSTALASI_ASUHAN_SHEET_ID`: ID spreadsheet asuhan uji (bagian URL di antara /d/ dan /edit).
  - `INSTALASI_SUHU_SHEET_ID`: ID spreadsheet suhu uji.
- **Jangan menghapus/mengganti** `SESSION_SECRET_V2`, `SIPAPI_SHEET_ID`, `GOOGLE_SHEETS_CREDENTIALS_V2`, Firebase app config, APP_ORIGIN atau binding lama. Semua tetap digunakan oleh aplikasi lama. Tidak perlu ACCESS_TEAM_DOMAIN, ACCESS_AUDIENCE, ADMIN_EMAILS, ASUHAN_EMAILS, SUHU_EMAILS atau APP_ORIGIN kedua.
- Opsi baru pada wrangler.jsonc: INSTALASI_TIMEZONE Asia/Makassar; INSTALASI_TEMP_MODE PER_ROOM atau CENTRAL; INSTALASI_TEMP_MASTER_HEADER false (true bila master memiliki header); INSTALASI_PES_FROM_HISTORY false (aktifkan hanya setelah persetujuan privasi). Perbarui config ini dalam GitHub bila format berbeda.
- Jangan menyiapkan database produksi sampai uji selesai dan persetujuan keamanan IT serta penanggung jawab klinis didapat. Private key tetap harus dirotasi sesuai kebijakan organisasi.

## Tahap 4 — Deployment SI-PAPI

Setelah tes dan dry-run lulus serta Rules terpublikasi, commit/push perubahan terverifikasi ke production branch repository SI-PAPI-GIZI. Worker si-papi-gizi dari root directory `cloudflare`; build command `npm test`, deploy `npm run deploy` (atau `npx wrangler deploy` jika build sebelumnya sudah membentuk template). Jangan mengubah nama, origin, migration v1, keep_vars, konfigurasi assets dan preview lama. Pantau build 62 test, binding INSTALASI_WRITE_LOCK, migration v2 dan URL SI-PAPI yang tetap sama. Jangan membuat Worker baru atau menghapus Worker lama.
Referensi: https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/

## Tahap 5 — Uji penerimaan dengan akun dan data fiktif

- Login admin, login user biasa, logout, password reset, username registry, Manajemen Pengguna dan dua modul sebelumnya: uji tanpa perubahan.
- Pengguna lama tanpa hak baru: dua modul baru ditolak pada URL langsung dan API. Petugas suhu saja tidak dapat mengakses asuhan. Nutrisionis asuhan saja tidak dapat mengakses suhu. Role admin tanpa hak terkait juga ditolak. Cabut izin saat sesi aktif, coba API lagi. Akun nonaktif ditolak. Uji sesi habis dan logout pada tab yang sama.
- Administrator memberi hak uji melalui Manajemen Pengguna. Buka kartu baru dari portal tanpa login tambahan. Buka Dashboard modul Instalasi, jalankan diagnostik untuk hak yang dimiliki.
- Asuhan: lookup No RM, zero awal, balita/remaja dan dewasa, diagnosis eNCPT/PES, hitung, grafik WHO dan riwayat. Cocokkan nilai klinis dengan sumber/protokol yang disetujui.
- Suhu: master petugas, ruangan, simpan positif/negatif/nol, tanggal/jam, catatan, filter dan grafik; lihat baris spreadsheet. Uji per mode yang benar. Uji dua pengguna menulis bersamaan.
- Uji browser desktop/ponsel, navigasi, error jaringan/kuota, halaman cetak aplikasi lama. Periksa izin Drive dan log, jangan ada data medis/Kunci JSON di repository, cache, preview atau log. Gunakan prosedur institusi sebelum memakai data nyata.

## Rollback
Bila integrasi belum memenuhi uji, tetap gunakan deployment lama/versi yang telah disetujui. Cabut dua izin akses baru dari akun uji; jangan menghapus database, registry atau binding lama. Jika perlu revert commit integrasi, pertahankan deklarasi class dan migration v2 yang sudah diterapkan agar namespace tidak dihapus melalui rollback konfigurasi. Minta penyesuaian rollback bila Wrangler menolak, jangan membuat migration delete. Jangan cabut/mengganti Secrets modul lama. Aturan Firestore baru secara desain kompatibel dengan field lama; rollback Rules hanya setelah membandingkan perubahan live. Rekonsiliasi setiap penulisan uji atau produksi; jangan hapus data otomatis.
