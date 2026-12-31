# SI-PAPI GIZI — Dokumentasi Induk Proyek

> Sistem Informasi Pelayanan Asuhan dan Produksi Instalasi Gizi  
> Versi sistem: v1.4.7 | Rencana pengembangan: CMS v1.5.0  
> Pembaruan dokumen: 30 Desember 2026 (WITA / Asia/Makassar)  
> Status: **produksi dipertahankan; pengembangan lanjutan dijeda atas permintaan pemilik proyek**.

Dokumen ini merupakan referensi utama untuk melanjutkan proyek pada percakapan, komputer, atau lingkungan pengembangan lain. Dokumen merangkum keputusan, konfigurasi, riwayat rilis, bukti pengujian yang dilaporkan, batas perlindungan sistem, pekerjaan tertunda, dan roadmap. Dokumen ini bukan source code, backup database, bukti bahwa data tidak berubah secara atomik, ataupun perintah untuk melakukan deployment.

**Dasar informasi:** riwayat pengembangan SI-PAPI GIZI, keluaran terminal dan hasil UAT yang dikirim pemilik proyek hingga 30 Desember 2026, serta Blueprint Teknis CMS v1.5.0 Revisi 2 tertanggal 20 Desember 2026. Status layanan cloud dalam dokumen adalah status terakhir yang diketahui dari bukti tersebut, bukan hasil pemeriksaan langsung pada waktu dokumen ini dibuat. Informasi rahasia dan data pasien sengaja tidak dicantumkan.

## Daftar isi

1. [Identitas dan tujuan](#1-identitas-dan-tujuan)
2. [Status terkini dan keputusan penting](#2-status-terkini-dan-keputusan-penting)
3. [Arsitektur dan lingkungan](#3-arsitektur-dan-lingkungan)
4. [Inventaris modul](#4-inventaris-modul)
5. [Data, otorisasi, dan keamanan](#5-data-otorisasi-dan-keamanan)
6. [Riwayat pengembangan](#6-riwayat-pengembangan)
7. [Hide Menu dan Audit Log](#7-hide-menu-dan-audit-log)
8. [Read-Only UI Settings Inspection](#8-read-only-ui-settings-inspection)
9. [Pengujian dan validasi rilis](#9-pengujian-dan-validasi-rilis)
10. [Pemulihan pekerjaan dan bukti](#10-pemulihan-pekerjaan-dan-bukti)
11. [Backup dan rollback](#11-backup-dan-rollback)
12. [Roadmap CMS v1.5.0](#12-roadmap-cms-v150)
13. [Aturan kerja pengembangan](#13-aturan-kerja-pengembangan)
14. [Rencana kelanjutan dan acceptance gate](#14-rencana-kelanjutan-dan-acceptance-gate)
15. [Referensi dan catatan handoff](#15-referensi-dan-catatan-handoff)

---

## 1. Identitas dan tujuan

| Atribut | Keterangan |
|---|---|
| Nama | SI-PAPI GIZI |
| Kepanjangan | Sistem Informasi Pelayanan Asuhan dan Produksi Instalasi Gizi |
| Jenis | Portal pelayanan instalasi gizi berbasis web dan Progressive Web App (PWA) |
| Repository | [agusmanik25/SI-PAPI-GIZI](https://github.com/agusmanik25/SI-PAPI-GIZI) — privat |
| Produksi | [si-papigizi.web.id](https://si-papigizi.web.id) |
| Staging | [si-papi-gizi-staging.agusmanik25.workers.dev](https://si-papi-gizi-staging.agusmanik25.workers.dev) |
| Zona waktu layanan | WITA (`Asia/Makassar`, UTC+08:00) |
| Pengguna | Administrator dan pengguna pelayanan sesuai izin masing-masing |
| Strategi biaya | Memanfaatkan layanan existing dan kuota gratis selama mencukupi; layanan berbayar hanya dengan persetujuan pemilik |

### Tujuan sistem

- Mendukung pelayanan asuhan gizi, pemantauan pertumbuhan dan status gizi, antropometri, kebutuhan gizi, pencatatan suhu, serta perencanaan makanan.
- Mengintegrasikan modul dalam satu portal dengan login terpusat, navigasi konsisten, dan otorisasi di sisi server.
- Mempertahankan kontinuitas data pelayanan, akun, izin, perhitungan, referensi klinis, dan riwayat pelayanan.
- Memusatkan administrasi secara bertahap melalui CMS v1.5.0 tanpa menduplikasi akun, kontrol akses, atau database pelayanan.
- Menjaga biaya, keamanan, keandalan, kemampuan audit, dan pemulihan sistem.

## 2. Status terkini dan keputusan penting

### Ringkasan eksekutif

| Komponen | Status terakhir yang diketahui |
|---|---|
| Rilis v1.4.7 produksi | Aktif 100% menurut metadata terakhir yang dilaporkan |
| PR #16 Production UI Settings & Audit Logging | Sudah merge ke `main` dan kode hasil merge sudah dideploy |
| Hide Menu produksi | **Nonaktif** — `PRODUCTION_UI_SETTINGS` tidak aktif |
| NCP Care Pro | Tetap tersembunyi pada dashboard utama; kode dan izin existing dilindungi |
| Audit Log Viewer | Sudah lulus UAT staging; dibatasi untuk staging, bukan fitur produksi aktif |
| Read-Only Inspection produksi | **Nonaktif / belum diterapkan**; kandidat lokal terpisah belum di-commit atau di-merge |
| Read-Only Inspection staging | Versi pemeriksaan sebelumnya aktif; Hide Menu dan Audit Log Viewer staging dinonaktifkan sementara |
| Koreksi minimal SheetsDatabase | Sudah dibuat pada kandidat lokal dan lulus pengujian; belum dideploy ke staging maupun produksi |
| Kandidat staging terkoreksi | Regresi lintas konteks dan dry-run telah dilaporkan lulus; sumber lokal belum terpulihkan dari branch ekspor |
| Validation 7D.2 | Belum selesai; verifikasi nilai penuh `APP_ORIGIN` staging tertunda |
| CMS v1.5.0 | Blueprint Revisi 2 dan patch Foundation F1 tersedia; perlu rebaseline dan review implementasi aktual |
| GitHub Codespaces | Kuota gratis habis; branch penyelamatan dibuat, tetapi file uji inspeksi tidak ditemukan di branch tersebut |
| Keputusan terakhir | **Biarkan pekerjaan pemulihan tertunda. Jangan melanjutkan deployment, aktivasi fitur, ataupun perubahan repository tanpa instruksi baru.** |

### Prinsip yang wajib dipertahankan

- NCP Care Pro tidak diubah, termasuk source, rumus, validasi, dan perilaku aksesnya. Status tersembunyi pada dashboard tidak sama dengan pencabutan izin API.
- Tidak membuat ulang akun, mengganti UID, mereset password, menurunkan keamanan, mengubah data existing, atau menghitung ulang riwayat klinis secara otomatis.
- Tidak mengubah rumus, klasifikasi, ambang klinis, atau standar suhu tanpa persetujuan penanggung jawab yang sesuai.
- Staging dan produksi terpisah; jangan mengarahkan aplikasi staging ke database, Firebase, spreadsheet, atau kredensial produksi.
- Tidak melakukan migrasi database, aktivasi fitur, commit, push, merge, upload Worker, rollback, atau deployment tanpa persetujuan terpisah yang menyebutkan tindakan dan targetnya.
- Pekerjaan yang pernah lulus pengujian tidak otomatis boleh dirilis. Kandidat aktual harus dapat diverifikasi kembali.

### Identitas rilis dan baseline

| Lingkungan / bukti | Referensi terakhir |
|---|---|
| `main` setelah PR #16 | `613a6f9f887ec19611bf881bc64740e7426287ea` |
| Branch PR #16 | `update-v147-production-ui-settings` |
| Commit PR #16 | `c9337d793dd62977d6f5c5c1b54aa209f8a907e3` |
| Production Worker aktif | `bbd828db-2520-4b9e-a2a3-d1d886987a02` (100%) |
| Waktu upload versi produksi | 23 Desember 2026, 00:32:16 UTC, yaitu 08:32:16 WITA |
| Production Worker sebelum rilis tersebut | `72fe5d14-119e-4fa6-b2e0-8847edd354c4` |
| Staging Worker aktif (inspection) | `54afbb9c-df29-4688-8f93-19d5ed67e706` (100%) |
| Waktu upload versi staging | 23 Desember 2026, 01:09:50 UTC, yaitu 09:09:50 WITA |
| Staging Worker sebelum inspection | `7c45364b-a90e-4d47-8fcd-cecc83e64674` |
| Branch lokal patch inspeksi | `update-v147-ui-settings-readonly-inspection` |
| Branch penyelamatan Codespaces | `codespace-zany-fortnight-4q9q4jv9pr79cq97q` |

ID versi merupakan referensi historis. Selalu baca ulang metadata aktif dan riwayat versi sebelum merencanakan rilis atau rollback.

## 3. Arsitektur dan lingkungan

### 3.1 Komponen

| Lapisan | Teknologi | Peran |
|---|---|---|
| Antarmuka | HTML, CSS, JavaScript | Portal, dashboard, form klinis, manajemen, navigasi responsif |
| Aplikasi web | Cloudflare Workers + Assets | Routing, API, validasi, otorisasi, sesi, halaman privat |
| Identitas | Firebase Authentication (Spark) | Login dan pengaturan ulang password sesuai mekanisme existing |
| Profil dan izin | Cloud Firestore | Dokumen `users/{uid}`, role, status akun, izin modul/read-only |
| Penyimpanan pelayanan | Google Sheets | Data Status Gizi, Asuhan Gizi, Pencatatan Suhu dan master existing |
| Penyimpanan relasional | Cloudflare D1 | Meal Plan dan Riwayat Diagnosis |
| Penyimpanan dan koordinasi | Cloudflare Durable Objects | Lock tulis, metadata session, username, draf, audit/menu/konfigurasi sesuai implementasi |
| PWA | Service Worker, manifest, aset publik | Instalasi aplikasi dan cache aset publik |
| Lokal | Hybrid IndexedDB | Cache/referensi dan fungsi lokal sesuai modul; antrean offline eksperimental terpisah |
| Kode dan CI | GitHub Private, GitHub Actions | Version control, review PR, build dan tes otomatis tanpa deployment melalui workflow CI yang diperiksa |
| Pengujian | Node test runner, Python, fixture/mocks | Regresi, guard keamanan, pemeriksaan konfigurasi |

### 3.2 Aliran data

```mermaid
flowchart TD
    B[Browser / PWA] --> W[Cloudflare Worker]
    B --> F[Firebase Authentication]
    W --> F
    W --> P[Firestore: profil dan hak akses]
    W --> S[Google Sheets: pelayanan]
    W --> D[D1: Meal Plan dan Riwayat Diagnosis]
    W --> O[Durable Objects: koordinasi dan konfigurasi]
    B --> I[Hybrid IndexedDB: fungsi lokal sesuai kebijakan]
    G[GitHub Private] --> C[CI: build dan regression test]
```

Browser tidak diberi kredensial service account. Worker menjalankan validasi dan otorisasi server sebelum operasi terlindungi. Tidak melakukan fallback lintas lingkungan jika otorisasi, konfigurasi, atau database tidak siap.

### 3.3 Pemisahan lingkungan

| Parameter | Produksi | Staging |
|---|---|---|
| Worker | `si-papi-gizi` | `si-papi-gizi-staging` |
| APP_ORIGIN yang diharapkan | `https://si-papigizi.web.id` | `https://si-papi-gizi-staging.agusmanik25.workers.dev` |
| FIREBASE_PROJECT_ID | `si-papigizi` | `si-papi-gizi-staging` |
| Domain Firebase | `si-papigizi.firebaseapp.com` | `si-papi-gizi-staging.firebaseapp.com` |
| MEALPLAN_DB | `si-papi-mealplan-prod` | `si-papi-mealplan-staging` |
| DIAGNOSIS_DB | `si-papi-diagnosis-prod` | `si-papi-diagnosis-staging` |
| Durable Objects | Namespace Worker produksi | Namespace Worker staging; tanpa binding lintas Worker |
| Google Sheets / akun layanan | Akses produksi yang sudah dikonfigurasi | Akses staging yang terpisah |
| Konfigurasi lokal | `cloudflare/wrangler.jsonc` | `wrangler.uat.jsonc` untuk kandidat lama; `wrangler.inspection-staging.jsonc` untuk kandidat inspeksi; default config kandidat staging disalin sebagai staging |

**Catatan verifikasi:** output Wrangler pernah memotong panjang nilai `APP_ORIGIN` staging, sehingga kemiripan prefiks tidak dianggap sebagai verifikasi penuh. Identitas lengkap perlu dikonfirmasi melalui metadata versi yang menampilkan nilai utuh. Jangan mengubah variabel untuk sekadar membuat pemeriksaan lulus.

### 3.4 Feature flag terakhir yang diketahui

| Variabel | Produksi aktif | Staging inspection aktif |
|---|---|---|
| `MEALPLAN_BETA` | `true` | `true` |
| `PWA_ENABLED` | `true` | `true` |
| `DIAGNOSIS_HISTORY_ENABLED` | `true` | `true` |
| `DIAGNOSIS_HISTORY_PRODUCTION_ENABLED` | `true` | `false` |
| `ANAK_REMAJA_PRODUCTION_ENABLED` | `true` | Tidak ditujukan untuk staging |
| `ANAK_REMAJA_STAGING_ENABLED` | Tidak ditujukan untuk produksi | `true` |
| `UAT_UI_SETTINGS` | Nonaktif | `false` (sementara) |
| `PRODUCTION_UI_SETTINGS` | Nonaktif (tidak ada / bukan string `true`) | `false` |
| `UI_SETTINGS_INSPECTION_ENABLED` | Nonaktif (belum dirilis) | `true` |
| `UAT_OFFLINE_ENABLED` | Nonaktif | `false` |
| `CMS_FOUNDATION_ENABLED` | Status operasional perlu audit terpisah | `true` pada konfigurasi staging terakhir |
| `PEDIATRIC_ADIME_ENABLED` | Status operasional perlu audit terpisah | `true` pada konfigurasi staging terakhir |

Flag bukan satu-satunya penentu akses: implementasi memeriksa identitas lingkungan dan otorisasi yang relevan. Nilai variabel tidak ada berbeda dari adanya nilai `false`, namun pada fitur opt-in keduanya harus tidak mengaktifkan fitur jika guard memang mensyaratkan string `true`. Status UI CMS/pediatrik tidak disimpulkan hanya dari flag yang tidak tercetak.

### 3.5 Struktur source code (ringkasan)

```text
SI-PAPI-GIZI/
├── .github/
│   ├── workflows/sipapi-ci.yml
│   └── scripts/verify-main-boundary.py
├── firestore.rules
├── firebase.json
├── .firebaserc
└── cloudflare/
    ├── assets/
    │   ├── index.html
    │   ├── service-worker.js           # hasil build PWA
    │   ├── pwa/
    │   └── private/
    ├── src/
    │   ├── worker.js
    │   ├── auth.js
    │   ├── session-policy.js
    │   ├── username.js
    │   ├── google.js
    │   ├── navigation.js
    │   ├── release-identity.js
    │   ├── uat-settings.js
    │   ├── uat-offline.js
    │   ├── errors.js
    │   ├── instalasi/
    │   ├── mealplan/
    │   └── cms/                      # Foundation; audit isi aktual
    ├── web/instalasi/
    ├── mealplan-data/
    ├── scripts/build-instalasi.mjs
    ├── scripts/build-pwa.mjs
    ├── tests/
    ├── package.json
    ├── package-lock.json
    └── wrangler.jsonc
```

Struktur di atas adalah inventaris jalur penting, bukan daftar file lengkap. Source dan manifest aktual tetap menjadi acuan ketika bekerja di repository.

## 4. Inventaris modul

| Modul | Cakupan dan keputusan |
|---|---|
| Dashboard / Beranda | Identitas aplikasi, navigasi modul, status akses, profil, logout, pengelolaan akun |
| NCP Care Pro Team gizIdes | Modul existing yang wajib dipertahankan tanpa perubahan; tersembunyi dari dashboard utama menurut konfirmasi terakhir |
| Asuhan Gizi Dewasa | ADIME/PAGT, asesmen, diagnosis PES, eNCPT sebagai referensi, perhitungan kebutuhan, monitoring, riwayat, preview dan cetak sesuai implementasi |
| Pemantauan Status Gizi Neonatus dan Balita | Pemantauan pertumbuhan dan status gizi usia di bawah 5 tahun, dengan alur dan pelaporan tersendiri |
| Status Gizi Anak dan Remaja | Pemantauan kelompok usia di atas cakupan balita sesuai domain referensi; integrasi pemisahan data dan tab `AnakRemaja_v1` pada spreadsheet existing pernah diminta. Verifikasi ketersediaan dan isi aktual sebelum perubahan |
| Antropometri dan Status Gizi | BB, TB, LK, estimasi antropometri, referensi WHO/Fenton sesuai domain; manajemen metode, referensi/rumus, simulasi dan mode klinis berdasarkan validasi |
| Perhitungan Kebutuhan Gizi | Kebutuhan energi, makronutrien, pilihan BB/BBI dan rumus existing; tidak mengubah hasil klinis historis |
| Pencatatan dan Grafik Suhu | Pencatatan per ruangan/peralatan, standar suhu yang diatur admin, peringatan, grafik, rekap, filter, export/cetak, master dan audit sesuai fungsi existing |
| Meal Plan Beta | D1 existing, data pangan/URT, faktor, perhitungan menu, resep, diet, standar dan review; izin granular, cache referensi; harga opsional tidak otomatis diaktifkan |
| Katalog & Referensi | Akses lihat berdasarkan kebijakan, referensi klinis, eNCPT/PES, metode antropometri, laboratorium sesuai ruang lingkup |
| Riwayat Diagnosis | Penyimpanan D1 khusus, saran diagnosis yang sering digunakan tanpa menampilkan hitungan pada pengguna; izin, filter dan peninjauan sesuai implementasi |
| Manajemen Pengguna | Akun, username, aktif/nonaktif, admin/user, hak akses modul dan mode baca-saja/tulis, sesuai guard existing |
| Pengaturan Tampilan Menu | Konfigurasi global visibilitas dan pembatasan katalog per pengguna; kode ada, feature gate produksi masih nonaktif |
| Audit Log Viewer | Tampilan read-only untuk administrator staging, waktu WITA, filter dan pagination audit menu/referensi |
| Read-Only Settings Inspection | Endpoint independen untuk memeriksa status konfigurasi Durable Object tanpa menyimpan perubahan; UAT staging lulus sebelum koreksi minimal, revalidasi staging terkoreksi belum dideploy |
| PWA / Hybrid IndexedDB | Dipertahankan; cache publik dan referensi sesuai batas; antrean offline eksperimental tetap nonaktif |
| CMS Foundation | Dasar administrasi terpusat; F1 pernah dibuat dalam patch terpisah, cakupan implementasi terkini perlu audit ulang |

### Perlindungan klinis

- Jangan mengaktifkan kembali modul Asuhan Gizi Anak lama yang diputuskan untuk tidak dilanjutkan. Bedakan dengan pemantauan Neonatus/Balita, Anak/Remaja, dan keputusan ADIME Pediatrik terintegrasi; cakupan aktifnya mengikuti guard dan persetujuan sebelumnya.
- eNCPT berfungsi sebagai referensi, bukan diagnosis otomatis yang mengikat. Saran riwayat diagnosis membantu pemilihan, bukan menggantikan penilaian profesional.
- Metode antropometri dari paket referensi AZURA yang pernah diimpor tidak otomatis berarti semua metode telah disahkan untuk penggunaan klinis. Pertahankan mode simulasi/klinis dan proses validasi/publikasi yang berlaku.
- Pertahankan referensi, batas usia, satuan, rumus, interpolasi, validasi input, label klinis, penanganan kondisi khusus, dan snapshot hasil. Perubahan suatu metode memerlukan review klinis tersendiri.
- UAT dengan data fiktif tidak identik dengan validasi klinis penuh. Data asli pasien tidak dipakai sebagai fixture pengujian atau dikirim ke repository.

## 5. Data, otorisasi, dan keamanan

### 5.1 Sumber data existing

| Sumber | Tanggung jawab |
|---|---|
| Firebase Auth | Identitas akun dan autentikasi |
| Firestore `users/{uid}` | Profil, status aktif, role, hak akses utama |
| Google Sheets | Data pelayanan dan master existing melalui adapter Worker/Google API |
| D1 `MEALPLAN_DB` | Tabel `mp147_*`, termasuk ACL Meal Plan dan objek lain sesuai schema existing |
| D1 `DIAGNOSIS_DB` | Tabel `diagnosis_history_v1`, `diagnosis_history_meta_v1` pada backup yang diverifikasi |
| DO `SHEETS_DB` / `SheetsDatabase` | Koordinasi dan operasi data Sheets sesuai implementation |
| DO `INSTALASI_WRITE_LOCK` / `InstalasiWriteLock` | Lock, konfigurasi UI, state fitur dan metadata modul sesuai implementation |
| IndexedDB | Penyimpanan lokal sesuai kebijakan PWA/Hybrid; bukan pengganti server authorization |

Jangan reseed D1, drop tabel, menghapus/menulis ulang histori, menambah migrasi DO, atau mengubah namespace/binding existing dalam pekerjaan inspeksi. Data pelayanan dan metadata konfigurasi tidak boleh berpindah hanya karena perubahan UI.

### 5.2 Hak akses existing

| Field / kebijakan | Makna |
|---|---|
| `active` | Akun harus aktif dan profil harus valid |
| `role` | `admin` atau `user` |
| `accessNcp` | Izin existing NCP; tidak menambah mekanisme `readOnlyNcp` baru |
| `accessApp2`, `readOnlyApp2` | Izin dan baca-saja/tulis pemantauan status gizi sesuai server guard |
| `accessAsuhan`, `readOnlyAsuhan` | Izin dan baca-saja/tulis Asuhan Dewasa; antropometri mengikuti scope existing |
| `accessSuhu`, `readOnlySuhu` | Izin dan baca-saja/tulis pencatatan suhu |
| ACL Meal Plan (`mp147_acl`) | Akses modul dan izin per tindakan; admin tidak otomatis memperoleh semua izin klinis/Meal Plan |
| Katalog | Izin underlying modul ditambah pembatasan katalog; konfigurasi tampilan tidak menambah izin underlying |
| Menu global | Preferensi presentasi, bukan otorisasi atau status operasional |

### 5.3 Keamanan wajib

- Firebase ID token dan profil Firestore aktif harus diverifikasi sesuai auth existing.
- Sesi server, cookie `__Host-sipapi`, verifikasi/revokasi, dan kebijakan sesi existing tidak boleh dilemahkan. Lindungi cookie HttpOnly, Secure, same-origin checks, dan logout.
- Tolak akses langsung yang tidak berizin sekalipun seseorang mengetahui URL atau endpoint API.
- Verifikasi identitas pengguna dari server, jangan percaya `actor`, UID, atau peran yang dikirim client.
- Baca-saja harus ditolak saat mencoba menulis. Admin harus memakai hak yang benar untuk tindakan klinis, bukan sekadar role global.
- Terapkan validasi origin, metode, payload, parameter, revisi dan scope; kegagalan harus fail closed.
- Respons sensitif tidak boleh di-cache. Header inspeksi yang diuji adalah `Cache-Control: private, no-store, max-age=0`.
- Jangan kirim token, password, credential JSON, file `.env`, private key, data pasien, atau isi backup Auth/Firestore/Sheets ke GitHub, chat, CI artifact, atau log publik.
- Simpan hanya template environment yang aman dan placeholder dalam repository. Pastikan contoh konfigurasi tidak membawa rahasia sebelum dibagikan.
- Jangan mengubah Firebase Rules, IAM, API key settings, secrets atau akun selama validasi inspeksi. Pengujian harus memakai fixture/mocks, akun uji yang berizin, dan lingkungan yang benar.

### 5.4 Secret names yang pernah diverifikasi

Nama saja, bukan nilai, dari metadata staging dan produksi: `GOOGLE_SHEETS_CREDENTIALS_V2`, `INSTALASI_ASUHAN_SHEET_ID`, `INSTALASI_GOOGLE_CREDENTIALS`, `INSTALASI_SUHU_SHEET_ID`, `SESSION_SECRET`, `SESSION_SECRET_V2`, `SIPAPI_SHEET_ID`.

Nama variabel publik SDK Firebase bukan private key, tetapi tidak perlu menyalin nilai API key ke dokumen ini. Cocokkan konfigurasi frontend/backend dengan project yang benar secara privat.

## 6. Riwayat pengembangan

### 6.1 Tonggak sebelum rilis terakhir

| Tahap | Ringkasan |
|---|---|
| Versi awal dan integrasi portal | Pengembangan SI-PAPI GIZI, integrasi autentikasi dan modul pelayanan, termasuk Pencatatan Suhu |
| v1.3.x | Pengamanan kredensial dan penyempurnaan aplikasi existing disebut dalam riwayat proyek |
| v1.4.0 | Penambahan/penguatan antropometri, master referensi dan standar suhu per ruangan/peralatan |
| v1.4.1 | Metode antropometri, mode simulasi dan klinis, impor referensi AZURA; validasi/publikasi tetap terpisah |
| v1.4.5–v1.4.6 | Paket pembaruan dan stabilisasi terpadu pernah disiapkan |
| v1.4.7 | Integrasi ADIME, PES/riwayat diagnosis, pemantauan status gizi terpisah, Meal Plan Beta, navigasi, PWA/IndexedDB, audit keamanan, konfigurasi UI |
| CMS v1.5.0 Foundation F1 | Patch shell/dashboard dibuat terpisah; blueprint direvisi untuk mencakup semua administrasi |

Ringkasan ini bukan changelog resmi per commit. Audit commit dan paket sumber diperlukan bila ingin menentukan tanggal serta cakupan setiap perubahan secara persis.

### 6.2 Kronologi release UI Settings dan Inspection

1. Staging Hide Menu disiapkan dari baseline; identitas Firebase frontend/API key dan Google service account staging sempat tidak sesuai. Identitas kemudian dikoreksi tanpa mengurangi autentikasi.
2. Suite staging lulus 561 tes; deployment staging dan UAT Hide Menu dilanjutkan.
3. Kesalahan admin-only API yang menghasilkan HTTP 500 diperbaiki melalui penanganan `Problem` sebagai response yang sesuai. Admin/user, konflik revisi, dan audit diuji ulang.
4. Audit Log Viewer read-only ditambahkan pada staging. Bug `auth` belum terinisialisasi diperbaiki melalui integrasi lifecycle autentikasi yang benar. Regresi staging pada tahap hotfix dilaporkan 575 tes lulus.
5. Production RC disiapkan dengan flag opt-in nonaktif dan feature flag modul existing dipertahankan. Suite 571 tes lulus; backup produksi dan dokumentasi keterbatasan recovery diselesaikan.
6. PR #16 dibuka, ditinjau, CI lulus, di-merge dengan persetujuan pemilik, lalu production deployment dilakukan dari kandidat merge yang tervalidasi. UI Settings tetap nonaktif.
7. Smoke test produksi dilakukan bertahap. NCP Care Pro tetap tersembunyi; dua pemeriksaan Asuhan Gizi/Riwayat Diagnosis belum dapat diuji pada saat itu.
8. Sebelum mengaktifkan Hide Menu produksi, dirancang mekanisme Read-Only Inspection independen untuk memeriksa state Durable Object tanpa menjalankan fitur normal atau mutasi.
9. Inspection dideploy staging saja dan UAT keamanan, integritas, serta regresi dilaporkan lulus. Produksi tetap pada versi sebelumnya.
10. Review kandidat mengidentifikasi tambahan error handler yang tidak diperlukan pada `SheetsDatabase`. Koreksi minimal mengembalikan catch handler persis baseline dan mempertahankan security response pada `makeWorker`.
11. Regresi kandidat produksi terkoreksi dilaporkan 618/618 lulus; staging terkoreksi disiapkan terisolasi dan diuji ulang dalam sandbox. Dry-run staging lulus.
12. Validation 7D metadata: semua binding dan flag yang dapat dibaca cocok, kecuali nilai penuh origin staging belum bisa dikonfirmasi dari tampilan yang terpotong. Codespaces berhenti sebelum 7D.2 selesai.
13. Branch penyelamatan Codespaces dibuat, tetapi file uji inspection tidak ditemukan. Pemulihan source dan validasi lanjutan dijeda atas permintaan pemilik.

## 7. Hide Menu dan Audit Log

### 7.1 Konfigurasi tampilan

`src/uat-settings.js` memiliki delapan `MENU_KEYS`:

| Key | Arti |
|---|---|
| `home` | Beranda / Dashboard |
| `ncp` | NCP Care Pro |
| `app2` | Pemantauan Status Gizi |
| `asuhan` | Asuhan Gizi Dewasa |
| `antropometri` | Antropometri |
| `suhu` | Pencatatan Suhu |
| `mealplan` | Meal Plan |
| `katalog` | Katalog & Referensi |

State existing menggunakan key `ui-settings-v147` pada instance DO bernama `sipapi-ui-settings-v147` melalui `INSTALASI_WRITE_LOCK`. State default: `revision: 0`, semua menu `true`, dan `catalog` kosong; default fallback bukan bukti bahwa konfigurasi tersimpan. Override katalog saat ini menyimpan penolakan berupa nilai boolean `false` per UID. Jumlah override dibatasi sesuai kode existing.

Endpoint normal: `POST /api/ui-settings`, memakai cookie sesi, guard origin, dan fitur aktif pada lingkungan yang benar.

| Action | Fungsi | Izin |
|---|---|---|
| `read` | Baca visibilitas dan status katalog milik actor | Pengguna terautentikasi yang memenuhi guard |
| `admin-read` | Baca konfigurasi global dan override | Admin |
| `save` | Simpan menu global dengan optimistic revision | Admin |
| `catalog` | Kelola pembatasan katalog per pengguna dengan optimistic revision | Admin |
| `audit-read` | Baca audit menu/katalog dalam scope staging | Admin, staging aktif |

Prinsip: visibilitas tidak mengubah izin langsung/API, tidak boleh mengunci administrator, dan selalu mempertahankan jalur pengelolaan/pemulihan sesuai implementasi. NCP Care Pro tetap dilindungi oleh navigasi existing, bukan diasumsikan tampil dari nilai menu default.

### 7.2 Audit Log Viewer

- Mutasi sukses menaikkan revisi dan menulis audit `ui-settings-audit:<revision>` dalam transaksi yang sama secara logis.
- Audit existing berisi identitas actor server, action, revision, timestamp UTC ISO 8601, dan detail perubahan yang relevan. UI menampilkan waktu WITA.
- Viewer memakai action `audit-read`, filter `all`/`save`/`catalog`, batas 1–50 hasil per permintaan, cursor `before`, serta scanning terbatas; data lain tidak diekspos.
- Hanya admin aktif di staging yang dapat mengaksesnya; backend memblokir penggunaan viewer di produksi. Tidak ada aksi hapus/edit audit dari viewer.
- Lifecycle frontend harus mengosongkan dialog dan data ketika sesi/role berubah. Jangan menambahkan listener sebelum `auth` siap.

### 7.3 Riwayat UAT Hide Menu

| Tahap | Hasil yang dilaporkan |
|---|---|
| 1 — fungsi dasar | 11/11 lulus |
| 2 — persistensi lintas perangkat dan hak akses | 18/18 lulus |
| 3 — visibilitas pengguna biasa | 22/22 lulus |
| 4 — akses langsung dan API | Seluruh pemeriksaan lulus; uji admin/user termasuk HTTP 403 pada mutasi tanpa izin |
| 5 — perlindungan admin agar tidak terkunci | 20/20 lulus; konfigurasi awal dipulihkan sesuai laporan |
| 6 — Audit Log Viewer | 26/26 lulus setelah hotfix auth, 12/12 pemeriksaan hotfix lulus |
| 7 — regresi modul | 68/68 lulus |
| 8 — kesiapan kandidat produksi | Sign-off selesai; kandidat awal diterapkan kemudian melalui alur release yang disetujui |

Status terakhir: kode Hide Menu sudah dikirim ke produksi dengan flag nonaktif; jangan mengaktifkan `PRODUCTION_UI_SETTINGS` sebelum state produksi diperiksa dan seluruh gate rilis yang baru disetujui.

## 8. Read-Only UI Settings Inspection

### 8.1 Tujuan dan desain

Inspeksi independen dibuat untuk mengetahui apakah konfigurasi menu produksi sudah pernah diinisialisasi, tanpa harus mengaktifkan fitur Hide Menu atau memanggil mutasi. Rancangan kandidat memakai:

- Endpoint khusus `POST /api/ui-settings-inspect`.
- Flag independen `UI_SETTINGS_INSPECTION_ENABLED`, opt-in berbasis identitas lingkungan.
- Internal action `inspection-read` melalui instance DO dan storage key existing.
- Body publik berupa objek JSON kosong (`{}`). Tidak menerima suplai `actor`, `action`, UID target, atau kunci penyimpanan dari client.
- Hanya admin aktif dengan sesi server terverifikasi, origin yang benar, dan konfigurasi lingkungan yang mengizinkan. Tidak melewati mekanisme sesi existing.
- Satu operasi pembacaan `storage.get` untuk state; state default dihitung dalam memori jika key belum ada; tidak ada `put`, `delete`, transaction write, perubahan revisi, atau pencatatan audit mutasi.
- Validasi state: revisi integer aman nonnegatif, delapan menu boolean dengan own property, bentuk object yang valid, katalog berupa override `false` dengan UID sesuai guard, dan batas jumlah override. State tidak valid ditolak secara aman.
- Hanya mengembalikan ringkasan `initialized`, `revision`, `menus`, `catalogOverrideCount`. Tidak mengembalikan UID pengguna, detail override, identitas audit, data pasien atau kredensial.
- Respons dan penolakan endpoint inspeksi terlindungi no-store melalui `makeWorker`/`secure` existing; tidak menambah error handler pada jalur lain.

### 8.2 Contoh bentuk respons (hasil staging UAT)

```json
{
  "initialized": true,
  "revision": 4,
  "menus": {
    "home": true,
    "ncp": false,
    "app2": true,
    "asuhan": true,
    "antropometri": true,
    "suhu": true,
    "mealplan": false,
    "katalog": false
  },
  "catalogOverrideCount": 1
}
```

Ini hanya snapshot **staging** yang pernah dilaporkan. Tidak menyimpulkan bahwa produksi memiliki revisi atau nilai menu yang sama. Key tidak ada harus terdeteksi sebagai `initialized: false` tanpa penulisan ke storage.

### 8.3 Patch yang diizinkan di kandidat terkoreksi

| File | Peran |
|---|---|
| `cloudflare/src/uat-settings.js` | Penambahan inspeksi independen dan validasi state; logika `read`, `save`, `catalog`, audit dan navigasi existing dipertahankan |
| `cloudflare/src/worker.js` | Import fungsi dan route inspeksi khusus; menggunakan error handler keamanan yang sudah ada |
| `cloudflare/tests/v147-ui-settings-inspection.test.js` | Tes inspeksi, otorisasi, bentuk storage, HTTP, integritas dan no-store |
| `cloudflare/assets/service-worker.js` | Regenerasi nilai `RELEASE` melalui build; logika cache dan daftar aset publik tidak berubah |

Koreksi minimal lokal mengembalikan catch handler kelas `SheetsDatabase` persis seperti baseline:

```js
}catch(e){return errorResponse(e);}
```

Route inspeksi berada di `makeWorker`, yang telah menggunakan `secure(errorResponse(e))` untuk penanganan error terkait request publik. Jangan mengubah `SheetsDatabase` demi menambahkan header khusus route inspeksi yang tidak dilayaninya. Potongan di atas merupakan referensi review, bukan patch lengkap yang siap diterapkan.

### 8.4 UAT Inspection staging

- Admin mendapat HTTP 200, hanya empat field yang diizinkan, cache `private, no-store, max-age=0`.
- User biasa mendapat 403, tanpa data konfigurasi.
- Request tanpa sesi atau dengan cookie sintetis invalid mendapat 401, tanpa data konfigurasi.
- GET, PUT, DELETE mendapat 405; foreign origin dan cross-site mendapat 403.
- Baca berulang, lintas sesi, dan post-security check mempertahankan revisi 4, semua 8 menu, serta override count 1 yang dilaporkan.
- Regresi staging 76/76 lulus, final storage integrity 8/8, dan sign-off akhir 22/22 dilaporkan lulus.
- UAT ini dilakukan pada versi staging sebelumnya yang aktif. Koreksi minimal yang dibuat kemudian memerlukan deployment staging yang disetujui dan UAT ulang sebelum dianggap tervalidasi pada runtime Cloudflare.

## 9. Pengujian dan validasi rilis

### 9.1 Bukti regresi penting

| Pemeriksaan | Hasil terakhir yang dilaporkan |
|---|---|
| Hide Menu staging | 561/561 tes |
| Audit Log Viewer staging | 569/569, kemudian 575/575 setelah koreksi inisialisasi auth |
| Production RC UI Settings sebelum PR #16 | 571/571 |
| CI PR #16 | 2 checks sukses |
| CI `main` hasil merge | Sukses (workflow run historis `51208541313`) |
| Inspection security/HTTP kandidat lokal | 47/47 |
| Regresi kandidat produksi Inspection | 618/618 |
| Perlindungan file baseline | 304/304 file identik dari 307 file tracked baseline; 3 perubahan tracked + 1 tes baru |
| Production dry-run lokal Inspection | Lulus; tidak ada upload atau deployment |
| Regresi staging awal Inspection | 622/622 pernah dilaporkan pada kandidat staging awal |
| Validasi staging terkoreksi 6C pertama | 618 lulus, 4 gagal dari tes yang mengasumsikan konfigurasi produksi untuk kandidat staging |
| Validasi terpisah 6C.1 | Laporan aktual checksum terverifikasi mencatat **617/617 staging + 5/5 production RC gates lulus** pada konteks terisolasi masing-masing; total coverage 622 tes, bukan satu run staging 622 tes tanpa gagal |
| Validation 7A–7C | Review konfigurasi, sumber, bundle dan staging dry-run terkoreksi lulus secara substansi; format ringkasan 6C.1 tidak cocok dengan asumsi penghitung awal, telah dicatat |
| Validation 7D–7D.1 | Metadata versi, binding, dan sebagian besar variabel sesuai; APP_ORIGIN staging terpotong pada CLI sehingga verifikasi penuh masih pending |
| Validation 7D.2 | Terhenti karena kuota Codespaces; hasil belum tersedia |

Empat kegagalan 6C tidak boleh disembunyikan. Tes produksi harus dijalankan pada konteks produksi sintetis/terisolasi untuk memeriksa guard produksi, dan tes staging pada konteks staging. Laporan 6C.1 menyatakan 617+5, sedangkan rekonsiliasi laporan 4C dan 6C sebelumnya menghitung 618+4. Perbedaan pengelompokan itu sudah diidentifikasi. Jangan mengubah angka yang ada dalam log historis atau mengklaim telah membuat ulang laporan asli yang hilang.

### 9.2 Smoke test produksi v1.4.7 setelah PR #16

| Tahap release R8 | Hasil yang dilaporkan |
|---|---|
| R8B lanjutan — tampilan dan fungsi | 7/7 |
| R8C — hak akses admin/user | 14/14 |
| R8D — Asuhan Gizi dan Riwayat Diagnosis | 26/28; **2 belum dapat diuji** |
| R8E — Antropometri dan Status Gizi | 28/28 |
| R8F — Pencatatan Suhu | 28/28 |
| R8G — Meal Plan dan Katalog | 30/30 |
| R8H — PWA, Service Worker, Hybrid IndexedDB | 24/24 |
| R8I — integritas akhir | 16/16; versi produksi 100% sesuai metadata |

Pemeriksaan ini mendukung kesiapan fungsional pada saat pelaksanaan; tidak memberi jaminan seluruh sistem bebas cacat. Dua pemeriksaan R8D tidak dianggap lulus atau dihapus dari catatan.

### 9.3 Toolchain dan perintah referensi

- Node.js 24; versi yang dilaporkan pada sandbox adalah `v24.22.2`.
- npm yang dilaporkan: `11.19.1`.
- Wrangler terkunci untuk kandidat inspeksi: `4.174.0` berdasarkan `package-lock.json`. Versi yang sempat dipakai pada workspace lain: `4.177.0`.
- Build: `node scripts/build-instalasi.mjs` dan `node scripts/build-pwa.mjs`.
- Runner: `node --test tests/*.test.js`.
- `npm test` existing mencakup **build Instalasi + build PWA + test suite**, sehingga bukan operasi baca-saja: file generated seperti service worker dapat berubah.
- Workflow `.github/workflows/sipapi-ci.yml` yang diperiksa menjalankan build & test tanpa deployment, menggunakan guard `.github/scripts/verify-main-boundary.py` untuk menjaga `main`. Verifikasi ulang workflow aktual sebelum push atau merge.
- `npm run deploy` dan Wrangler deploy tanpa `--dry-run` tidak boleh dijalankan secara tidak sengaja. Dry-run sekalipun memerlukan target, scope, toolchain, dan persetujuan yang tepat.

### 9.4 Metode isolasi pengujian terakhir

Bubblewrap (`bwrap`) digunakan untuk pengujian lokal dengan source asli read-only, salinan sementara untuk build, network namespace terisolasi, environment bersih, tanpa socket Docker, tanpa akses workspace lain, tanpa kredensial, dan tanpa upload. Manifest/checksum membuktikan file yang diperiksa tidak berubah selama pengujian. CI guard Python dipenuhi oleh file root asli termasuk `firestore.rules` dan script `.github/`.

Ketika mempersiapkan kandidat, file root yang diperlukan tes tidak boleh terlewat. Dua template environment (`cloudflare/.dev.vars.example`, `functions/.env.example`) sengaja tidak terdapat pada salinan validasi produksi; 306/306 entri lainnya cocok. Karena itu ekuivalensi keseluruhan 308 entri tidak diklaim byte-identik tanpa catatan. Jangan memasukkan file environment asli yang mengandung rahasia.

## 10. Pemulihan pekerjaan dan bukti

### 10.1 Lokasi historis di Codespaces

| Komponen | Path terakhir yang dilaporkan |
|---|---|
| Repo utama | `/workspaces/SI-PAPI-GIZI` |
| Kandidat UI Settings produksi lama | `/workspaces/sipapi-ui-settings-production-rc.jgFHId` |
| Kandidat merged PR #16 | `/workspaces/sipapi-v147-merged-rc.XgUw9u` |
| Staging Hide Menu lama | `/workspaces/sipapi-hide-menu-staging.2arwxK` |
| Kandidat Inspection produksi terkoreksi | `/workspaces/sipapi-ui-settings-inspection.9YtYoM` |
| Kandidat Inspection staging sebelum koreksi | `/workspaces/sipapi-inspection-staging.s1Qw7n` |
| Kandidat Inspection staging terkoreksi | `/workspaces/sipapi-staging-corrected.RJeyuo` |
| Workspace validasi produksi terisolasi | `/workspaces/sipapi-v147-isolated-validation.wy8dVs` |
| Laporan Validation 4C | `/workspaces/sipapi-validation-4c.P2zCp7` |
| Laporan Validation 6B–6C | `/workspaces/sipapi-validation-6bc.IoGtZ3` |
| Laporan Validation 6C.1 | `/workspaces/sipapi-validation-6c1.J8oIxc` |
| Laporan Validation 7B | `/workspaces/sipapi-validation-7b.sLHfHg` |
| Laporan Validation 7D | `/workspaces/sipapi-validation-7d.zTgffN` |
| Backup privat sebelum UI Settings | `/workspaces/SI-PAPI-GIZI-BACKUPS/production-pre-ui-settings-20261222-235424` |

Path ini bersifat historis. Ketersediaannya setelah Codespace berhenti belum diverifikasi. Beberapa laporan lama dalam `/tmp` telah diketahui hilang. Laporan pada `/workspaces` dibuat sebagai bukti yang lebih persisten, tetapi tetap bergantung pada ketersediaan Codespace/storage tersebut.

### 10.2 Kendala terakhir

- Codespaces tidak dapat digunakan karena kuota gratis habis.
- Branch `codespace-zany-fortnight-4q9q4jv9pr79cq97q` sudah terlihat di repository, dengan riwayat push terbaru pada screenshot pengguna.
- Pencarian `cloudflare/tests/v147-ui-settings-inspection.test.js` pada branch tersebut tidak menemukan hasil. Ini mengindikasikan bahwa patch lokal inspeksi belum seluruhnya ikut tersimpan. Belum ada bukti bahwa ketiga file lainnya cocok dengan kandidat terakhir.
- Kandidat Inspection berada pada worktree dan folder staging terpisah, bukan hanya pada repository root. Branch ekspor tidak menjamin file untracked, worktree lain, laporan checksum, atau backup ikut tersalin.
- Pemeriksaan tambahan tidak diteruskan karena pemilik meminta pekerjaan ini dibiarkan saja sementara.

### 10.3 Opsi kelanjutan jika diperintahkan lagi

1. Pertahankan Codespace dan semua arsip lama jika masih ada; jangan hapus atau anggap file berhasil dipulihkan.
2. Jika kuota kembali tersedia, inventaris worktree, kandidat dan manifest yang diketahui secara baca-saja. Cocokkan baseline, empat file patch, dan checksum dari bukti tersimpan.
3. Jika hanya branch remote yang tersedia, gunakan clone lokal baru, audit branch ekspor terhadap baseline terbaru, dan periksa file `v147-ui-settings-inspection.test.js` serta route inspeksi. Jangan mengubah atau meng-merge branch penyelamatan untuk mencoba memulihkan source.
4. Jika kandidat asli tak dapat diambil, rekonstruksi hanya setelah ada persetujuan. Gunakan kode yang benar-benar tersedia, laporan, dan snapshot baseline. Buat checksum baru dan jalankan seluruh pengujian ulang; rekonstruksi bukan kandidat lama yang terverifikasi identik.
5. Alternatif lingkungan: VS Code + WSL Ubuntu (Windows) atau Linux lokal, Git, Node.js 24, dependency ter-lock, sandbox Bubblewrap dan CI yang diperiksa. Tidak perlu membeli layanan tambahan tanpa persetujuan.
6. Jangan upload backup database, secret, log berisi data pasien, maupun konfigurasi asli ke branch remote. Simpan bukti source (manifest, patch terverifikasi, log sintetis) terpisah dari backup sensitif pada penyimpanan yang sesuai.

## 11. Backup dan rollback

### 11.1 Bukti backup sebelum deployment produksi UI Settings

| Komponen | Bukti yang dilaporkan | Batasan |
|---|---|---|
| D1 Meal Plan dan Riwayat Diagnosis | Export SQL, SHA-256, restore lokal dan pemeriksaan SQLite | Snapshot waktu tertentu, bukan pemulihan setiap perubahan setelah snapshot |
| Diagnosis D1 | Restore lokal 2 tabel; meta 1 baris, history 0 baris; integrity PASS dan foreign-key violation 0 pada saat backup | Tidak menyimpulkan isi saat ini |
| Google Sheets | 10/10 pemeriksaan backup lulus | Tidak menjalankan restore ke produksi; metode pemulihan perlu memastikan data tidak tertimpa |
| Firebase Authentication | Export `auth-users.json` dan verifikasi struktur dilaporkan | Bukan bukti pemulihan password, hash, sesi, MFA, dan seluruh konfigurasi identity secara lengkap; perlu audit kemampuan restore |
| Firestore | Export read-only dilaporkan 1 koleksi, 6 dokumen, 0 missing parent, 8 API request; checksum PASS | Snapshot struktural, bukan managed backup/restore yang teruji penuh |
| Firebase config | Backup konfigurasi dan rules dilaporkan lulus | Tidak mengubah/deploy rules |
| Durable Objects | Inventaris source, namespace/binding/class/migration tetap, strategi recovery terdokumentasi | Tidak ada bukti dump state lengkap per instance dan restore state DO end-to-end |
| Konsolidasi | 10 pemeriksaan enkripsi dan penyimpanan independen backup dilaporkan lulus | Ketersediaan, kunci dekripsi dan integritas salinan saat ini perlu diverifikasi sebelum rilis berikutnya |

Pencabutan ADC sementara termasuk tahapan penutupan yang dilaporkan disetujui/lulus. Bila perlu akses cloud baru, tinjau kredensial aktif tanpa membagikan token atau secret. Jangan mengandalkan backup historis yang belum diverifikasi keberadaannya.

### 11.2 Strategi rollback

- Rollback versi Worker hanya memulihkan **versi kode dan konfigurasi versi yang didukung platform**, bukan otomatis mengembalikan data database, sesi, UID, Sheets, DO, D1 atau IndexedDB.
- Target rollback staging yang dikonfirmasi tersedia pada Validation 7D: `54afbb9c-df29-4688-8f93-19d5ed67e706` (versi staging Inspection sebelum koreksi). Ini adalah target mundur dari deployment koreksi yang masih direncanakan, bukan perintah untuk rollback sekarang.
- Target produksi sebelum rilis UI Settings: `72fe5d14-119e-4fa6-b2e0-8847edd354c4`. Pastikan versi dan kompatibilitas binding/secrets tersedia sebelum menggunakannya.
- Pertahankan namespace, bindings, class DO, migrations, tabel dan izin existing. Jangan gunakan rollback sebagai alasan melakukan reseed, drop, menghapus data, atau reset akun.
- Setelah rilis yang bermasalah, hentikan tindakan mutasi yang tidak perlu, catat bukti, tentukan apakah masalah kode atau data, dan dapatkan persetujuan pemilik sebelum rollback atau pemulihan.
- RTO/RPO, titik waktu, cakupan backup, validasi pascapemulihan dan otorisasi tindakan restore memerlukan penetapan ulang. Rollback database dan pemulihan akun belum dibuktikan end-to-end pada produksi.

## 12. Roadmap CMS v1.5.0

### 12.1 Sasaran

Berdasarkan Blueprint Teknis CMS Revisi 2, CMS akan menjadi satu pusat administrasi secara bertahap setelah UAT. Portal pelayanan tetap melayani aktivitas operasional. Tidak membangun login baru, tidak menduplikasi ACL atau database pelayanan, tidak menambah CMS eksternal/server berbayar secara otomatis.

Blueprint menggunakan baseline arsip lama `11044b9`. Karena v1.4.7 sudah mengalami beberapa rilis, merge PR #16, dan kandidat inspeksi lanjutan, **F0-R rebaseline merupakan gate wajib** sebelum menerapkan F1 lama atau melanjutkan pengembangan. CMS tidak boleh menimpa perubahan v1.4.7 yang lebih baru.

### 12.2 Cakupan administrasi CMS

| Area CMS | Tanggung jawab |
|---|---|
| Dashboard Administrasi | Status layanan, pintasan, informasi sistem, ringkasan terkendali |
| Pengguna & Hak Akses | Manajemen user, role, status, username, izin per modul, baca-saja/tulis, pengelolaan ACL Meal Plan melalui mekanisme existing |
| Manajemen Tampilan Menu | Visibilitas global, registry modul allowlist, perlindungan admin, riwayat perubahan dan pemulihan konfigurasi |
| Master Data | Ruangan, petugas, peralatan/standar suhu dan master existing |
| Antropometri | Rumus/metode, referensi, simulasi, versi, peninjauan dan publikasi klinis terotorisasi |
| Katalog & Referensi | eNCPT/PES, referensi klinis, pangan, laboratorium; draft/review/publikasi berversi sesuai kewenangan |
| Meal Plan | Pengelolaan pangan/URT, faktor, resep, diet, standar dan review menggunakan D1 dan ACL existing |
| Sistem & Audit | Audit, status koneksi, kesehatan layanan, review backup/rollback dan konfigurasi yang diizinkan |

### 12.3 Tahapan roadmap

| Tahap | Deliverable dan gate | Status per dokumen |
|---|---|---|
| F0-R — rebaseline | Audit source terbaru, manifest, rules asli, regresi/UAT, status patch inspeksi, review NCP identik | Belum ditutup; perlu ditinjau saat pengembangan dilanjutkan |
| F1-R — CMS Shell | Rebase Foundation F1 pada baseline baru, guard admin aktif, flag default off, shell `/cms`, akses mobile, PWA | Patch F1 lama ada; rebase dan status implementasi aktual perlu verifikasi |
| F2 — Unified Administration | Pusatkan seluruh menu admin dan Manajemen Pengguna; gunakan handler dan ACL existing, pertahankan akses legacy sebagai recovery selama UAT | Direncanakan |
| F3 — Module Registry | Registry statis/allowlist, satu sumber konfigurasi menu, perlindungan admin, rollback konfigurasi; visibilitas tidak menentukan izin | Direncanakan; UI Settings v1.4.7 adalah fondasi yang harus diaudit |
| F4 — Content & Reference | Draft, preview, publish, revision, referensi dan katalog dengan review klinis/pangan | Direncanakan |
| F5 — Meal Plan & PWA | Reuse D1/ACL, cache referensi, integrasi administrasi, UAT lintas perangkat | Direncanakan |
| F6 — Security & UAT | Regresi penuh, keamanan, klinis, browser/mobile, backup dan rollback | Direncanakan |
| F7 — Release Candidate | Paket RC, manifest, bukti UAT, persetujuan rilis, review produksi | Direncanakan; tidak deploy tanpa persetujuan baru |

Lanjutan opsional setelah v1.5.0: v1.5.1 harmonisasi master klinis, v1.5.2 penyempurnaan Meal Plan existing, v1.5.3 laporan gabungan/monitoring kuota serta pemulihan, v1.6.0 stabilisasi. Seluruhnya rancangan, bukan fitur yang sudah diterapkan atau jadwal pasti.

### 12.4 Prinsip cutover CMS

- Inventaris route, guard, aksi, field, sumber data dan private assets pada commit aktual.
- CMS menggunakan satu control plane administrasi. Integrasikan handler/adapter yang ada, bukan backend bayangan.
- Pindahkan tampilan/pintasan admin bertahap dengan jalur pemulihan legacy yang tetap terlindungi selama UAT.
- Menu CMS admin, akun, logout dan recovery tidak boleh dapat disembunyikan oleh Hide Menu global.
- Direct link tetap mengikuti authorization server, bukan aturan presentasi. Pencabutan akses CMS tidak menghapus data atau akun.
- Registry tidak boleh mengaktifkan kembali modul pensiun, mengunggah kode arbitrer, atau memberikan hak akses klinis baru.
- Publikasi referensi klinis/pangan memerlukan review dan versi; pertahankan riwayat metode serta snapshot hasil existing.
- Perubahan lintas Firestore dan D1 tidak dianggap atomik. Tampilkan hasil per sumber, baca ulang, tangani konflik/reconciliation tanpa retry mutasi buta.
- Setelah kesetaraan administrasi berhasil diuji, portal dapat menyajikan satu pintasan CMS pada admin, dengan rollback fitur yang terdokumentasi.

## 13. Aturan kerja pengembangan

### 13.1 Klasifikasi tindakan

| Tindakan | Aturan |
|---|---|
| Review dokumen, source, checksum, status Git | Baca-saja dalam scope yang disetujui |
| Pembacaan metadata cloud | Harus menyebut environment yang benar; jangan tampilkan secret |
| Build / test | Salinan sementara atau workspace terisolasi; persetujuan jika melibatkan perubahan generated files atau koneksi |
| Perubahan source | Patch minimal pada scope yang disetujui dengan backup/diff; source asli dilindungi |
| Dry-run | Lokal, target eksplisit, isolation guard, tidak upload Worker |
| Deployment staging | Persetujuan terpisah setelah preflight dan rollback readiness |
| Commit / push / merge | Persetujuan terpisah, file inventory, diff, CI, target branch dan pemeriksaan rahasia |
| Deployment / aktivasi produksi | Persetujuan baru setelah review, backup, rollback readiness dan UAT staging yang relevan |
| Mutasi data / migrasi / restore / perubahan akun | Bukan bagian default patch; memerlukan rencana dan persetujuan khusus |

### 13.2 Checklist penerimaan setiap patch

- [ ] Baseline dan branch terverifikasi; lingkungan lokal terisolasi.
- [ ] Scope file eksplisit, diff minimal, tidak ada perubahan tidak terkait.
- [ ] Seluruh file yang dilindungi cocok dengan baseline atau perubahan memiliki persetujuan yang jelas.
- [ ] Identitas Firebase, Google Sheets, target Worker, D1, DO dan flag sesuai lingkungan.
- [ ] Autentikasi, role, izin, no-store, origin/method/payload, dan sesi tidak dilemahkan.
- [ ] NCP Care Pro dan seluruh rumus/validasi klinis existing tetap dilindungi.
- [ ] Regresi dan fixture sintetis berhasil; semua gagal/skip/N/A dicatat, bukan disembunyikan.
- [ ] Checksum report dan manifest source diverifikasi; build tidak memodifikasi kandidat asli.
- [ ] Persiapan backup dan rollback sesuai risiko.
- [ ] Persetujuan eksplisit untuk tiap tindakan lanjutan; tidak ada perintah deploy/merge/push tersembunyi.

### 13.3 Workflow Git yang disarankan bila proyek dilanjutkan

```mermaid
flowchart TD
    A[Baseline dan scope disetujui] --> B[Branch/kandidat terisolasi]
    B --> C[Review patch, backup dan checksum]
    C --> D[Regresi lokal/sandbox]
    D --> E[Dry-run staging]
    E --> F[Deployment staging dengan persetujuan]
    F --> G[UAT dan review security/klinis]
    G --> H[PR/CI dan merge dengan persetujuan]
    H --> I[Dry-run dan preflight produksi]
    I --> J[Deploy kode dengan persetujuan terpisah]
    J --> K[Smoke test dan verifikasi]
    K --> L[Aktivasi fitur hanya jika disetujui]
```

Diagram adalah alur yang diusulkan, bukan tindakan yang sekarang sedang dilakukan. Setiap kegagalan menahan gate berikutnya sampai penyebab dan kandidat diperiksa kembali.

## 14. Rencana kelanjutan dan acceptance gate

**Tidak ada tahap yang sedang diperintahkan untuk dijalankan.** Status pekerjaan adalah HOLD sampai pemilik meminta kembali.

| Prioritas | Pekerjaan | Syarat selesai |
|---|---|---|
| P0 | Pertahankan baseline produksi dan staging | Konfirmasi metadata aktif dan flags baca-saja pada saat diperlukan |
| P1 | Pulihkan source kandidat Inspection terkoreksi dan bukti | Empat file patch dan manifest/code baseline dapat diverifikasi, atau rekonstruksi baru disetujui dan diuji ulang |
| P2 | Selesaikan Validation 7D.2 | Cocokkan nilai utuh `APP_ORIGIN` staging pada versi aktif, tanpa mengubah variabel; periksa versi, binding dan rollback readiness |
| P3 | Review staging terkoreksi | Kandidat aktual cocok dengan bukti baru/terselamatkan; regresi lintas konteks, dry-run, dan review scope lulus |
| P4 | Deployment staging terkoreksi (bila disetujui) | Target staging saja, tanpa migrasi, normal Hide Menu/Audit Viewer masih nonaktif sementara, Inspection aktif |
| P5 | UAT ulang runtime staging | Login, dashboard, keamanan endpoint, penyimpanan read-only, error handler, no-store, regresi seluruh modul, state tidak berubah secara sengaja |
| P6 | Review kandidat produksi Inspection | Sign-off baru, scope 4 file atau scope yang disetujui, protected file integrity, CI/PR/dry-run, backup/rollback |
| P7 | Rilis kode Inspection produksi (terpisah) | Persetujuan baru; inspeksi dan Hide Menu tetap nonaktif pada rilis kode awal jika dipilih; smoke test |
| P8 | Inspeksi pengaturan produksi | Aktivasi independen inspeksi hanya bila disetujui; baca state sekali/terkendali; nilai lengkap dan bukti no-write; nonaktifkan sesuai rencana yang disetujui |
| P9 | Review Hide Menu produksi | Pastikan state yang terinspeksi aman, NCP tersembunyi, admin tidak terkunci, hak akses existing; aktivasi melalui gate dan persetujuan tersendiri |
| P10 | F0-R CMS v1.5.0 | Audit ulang baseline terbaru, rebase Foundation, kemudian lanjut sesuai roadmap dan persetujuan |

Apabila inspeksi produksi menemukan konfigurasi tersimpan yang berpotensi mengubah navigasi secara tidak diharapkan, **jangan langsung mengaktifkan Hide Menu atau memodifikasi state**. Hentikan langkah, dokumentasikan state minimum yang diperlukan dan tentukan tindakan dengan pemilik proyek.

Pekerjaan yang belum tuntas lainnya: catat/selesaikan dua skenario smoke test R8D yang belum dapat diuji ketika relevan; verifikasi pemulihan backup saat dibutuhkan; tetapkan kembali cakupan CMS, RTO/RPO, dan kebutuhan validasi klinis sebelum rilis selanjutnya.

## 15. Referensi dan catatan handoff

### Dokumen dan paket proyek terkait

- `SI-PAPI-GIZI-CMS-v1.5.0-Blueprint-Teknis-Revisi-2.docx` — blueprint 26 halaman, 20 Desember 2026; sumber roadmap dan inventaris pemindahan administrasi. Baseline lama harus diperbarui.
- `SI-PAPI-GIZI-CMS-v1.5.0-F1-Shell-Dashboard-Patch.zip` — patch Foundation yang pernah disiapkan; tidak boleh langsung menimpa baseline terbaru.
- `SI-PAPI-GIZI-v1.4.7-Paket-Transfer-Proyek.zip` — paket transfer historis; bukan jaminan memuat patch inspeksi terakhir.
- [`archive/zip/SI-PAPI-GIZI-v147-Production-UI-Settings-Candidate.zip`](archive/zip/SI-PAPI-GIZI-v147-Production-UI-Settings-Candidate.zip) — kandidat UI Settings terdahulu (nama asli dipertahankan; lokasi pada struktur penataan historis). Lihat [indeks relokasi](docs/REPOSITORY-ARCHIVE-INDEX.md) dan [manifest R3](docs/REPOSITORY-ARCHIVE-MANIFEST.md); bukan instruksi deploy atau bukti kandidat telah dirilis.
- `SI-PAPI-GIZI-Baseline-HideMenu-v147.zip` — baseline historis terkait Hide Menu.
- `SI-PAPI-GIZI-v1.4.7-Session-Security-Status-Gizi-Anak-Terpadu-Staging-Patch.zip` — patch terpadu sesi/status gizi terdahulu.
- [Pull Request #16](https://github.com/agusmanik25/SI-PAPI-GIZI/pull/16) — rilis UI Settings dan Audit Logging yang dilaporkan sudah di-merge.

Daftar tersebut berasal dari riwayat proyek, bukan verifikasi bahwa setiap arsip masih tersedia atau dideploy. Blueprint CMS Revisi 2 telah dibaca saat penyusunan dokumen; paket source ZIP tidak dibongkar atau direkonstruksi dalam penyusunan ini. Kode aktual, manifest, dan bukti release tetap menjadi sumber kebenaran teknis.

### Instruksi konteks untuk melanjutkan dengan asisten atau pengembang lain

> Proyek saya adalah SI-PAPI GIZI v1.4.7, menggunakan Firebase Auth/Firestore, Cloudflare Workers/D1/Durable Objects, Google Sheets dan PWA/Hybrid IndexedDB. Gunakan dokumentasi induk ini sebagai konteks awal; verifikasi keadaan source dan platform aktual sebelum bertindak. Produksi harus tetap stabil; NCP Care Pro tetap tersembunyi pada dashboard utama dan tidak boleh diubah. Pertahankan data existing, akun, hak akses, keamanan, rumus dan validasi klinis. Patch Read-Only UI Settings Inspection telah diuji di staging, lalu dikoreksi secara lokal; kandidat koreksi belum dirilis ulang dan pemulihan source tertunda karena Codespaces berhenti. Jangan menganggap patch ikut tersimpan pada branch penyelamatan. Hide Menu dan Inspection produksi belum aktif. Mulai ulang dari gate yang saya setujui, gunakan staging/sandbox terlebih dahulu, dan jangan menjalankan commit, push, merge, migrasi, perubahan data, aktivasi fitur, atau deployment tanpa persetujuan eksplisit. Laporkan hasil dan keterbatasan dengan jujur. CMS v1.5.0 adalah roadmap yang perlu rebaseline, bukan instruksi untuk menerapkannya langsung.

### Log perubahan dokumen

| Tanggal (WITA) | Versi dokumen | Catatan |
|---|---|---|
| 2026-12-30 | 1.0 | Konsolidasi konteks proyek, rilis v1.4.7, Hide Menu/Audit, Inspection, backlog pemulihan, backup, dan CMS Revisi 2. Pengembangan dijeda; tidak ada perubahan sistem. |

---

**Keputusan akhir:** dokumentasi siap menjadi referensi. Tidak ada source code, konfigurasi, database, akun, hak akses, repository, ataupun deployment yang diubah dalam penyusunan dokumen ini. Semua keputusan release berikutnya tetap memerlukan verifikasi aktual dan persetujuan pemilik proyek.
