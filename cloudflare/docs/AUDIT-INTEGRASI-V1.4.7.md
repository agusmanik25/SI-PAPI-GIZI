# Audit 8 — Integrasi dan pengujian akhir SI-PAPI GIZI v1.4.7 revisi terpadu

Tanggal: 18 Desember 2026 (WITA). Status: **lulus uji lokal otomatis dan prapemeriksaan instalasi; siap disusun sebagai kandidat paket ZIP, belum dinyatakan siap produksi.** Seluruh pekerjaan dilakukan pada salinan lokal, tidak melakukan deployment, push, commit ke repositori pengguna, perubahan Firebase atau penulisan spreadsheet sungguhan.

## 1. Cakupan dan bukti
- Kandidat berisi seluruh perubahan audit 1–7 pada salinan Healthcare Modern berikutnya; tidak mengambil data dari spreadsheet produksi.
- `npm test` (Node lokal, build 8 template) menghasilkan **287 tes, 287 lulus, 0 gagal, 0 dilewati, 0 dibatalkan**. Audit 7 sebelumnya 281 tes; audit 8 menambah 6 integrasi lintas lapisan.
- Uji tambahan menjalankan router Worker nyata, penerbitan/pembacaan cookie, Durable Object kebijakan sesi, kedua kelas lock, dispatch bisnis Instalasi Gizi dan Monitoring. Firebase identity/username registry disubstitusi dengan fixture terverifikasi; transport Sheets dan penyimpanan DO menggunakan memori uji. HTML dibaca dari aset aktual kandidat. Tidak ada layanan eksternal atau akun pasien yang dihubungi.
- Tambahan seam pengujian pada konstruktor SheetsDatabase menerima pembuat transport opsional; default tetap sheetsTransport produksi. Jalur HTTP publik, hak akses, konfigurasi dan skema tidak berubah karena seam ini.
- Build diulang: SHA-256 generated/pages.js serta kedua HTML privat tetap identik. Seluruh file hasil patch diperiksa hash.
- Perbandingan v1.4.7 Navigasi Terpadu: src/schema.js, docs/header-Pasien.tsv, docs/header-Pengukuran.tsv, wrangler.jsonc identik byte per byte. Tidak ada penghapusan file sumber dari empat basis yang diuji. Data basis produksi tidak tersedia untuk diinspeksi; tidak ada klaim telah menguji backup/restore aktual.

## 2. Matriks modul dan hasil lokal

| Modul | Pemeriksaan | Hasil |
|---|---|---|
| Portal, navigasi terpadu, dashboard | Login sintetis, akses 9 halaman, CSP/nonce, HEAD, meta identitas, tautan privat ditolak, tampilan skop akun | Lulus otomatis; visual nyata pending |
| NCP Care Pro | Aset terlindungi, navigasi, sintaks, perhitungan regresi, mode gelap dan cetak ADIME berdasarkan audit sebelumnya | Lulus otomatis; visual/cetak browser pending |
| Pemantauan Status Gizi Neonatus dan Balita | Jalur POST asli, snapshot, save, baca balik, pencarian, konflik versi, atribusi kedua sheet, agregasi tanpa identitas pasien | Lulus dengan fixture |
| WHO | Referensi LMS WHO, batas usia/indikator, kesesuaian hitung client/server dan regresi; audit khusus sebelumnya memeriksa 17.260 triplet LMS terhadap arsip referensi | Lulus uji komputasi; penerimaan klinis tetap diperlukan |
| Fenton | Grafik/pratinjau dan jalur penjagaan reference; LMS publik 2025 belum terverifikasi dari penerbit | Perbaikan visual/QA tersedia; tidak mengaktifkan dataset LMS 2025 klinis |
| Asuhan Gizi Dewasa | Referensi gabungan, hitung dan simpan, histori, audit, data biokimia/fisik klinis dan draf privat | Lulus dengan fixture; tidak mengubah kolom BIOKIMIA/FISIK KLINIS |
| Kalkulator Antropometri | Draft, katalog rumus lengkap, detail versi, simulasi manual; metode sumber belum lengkap tidak dapat digunakan sebagai klinis | Lulus dengan fixture; 37 fixture publikasi massal tidak berarti 37 rumus produksi tervalidasi |
| Pencatatan suhu | Header/kemampuan ruang, suhu nol sebagai angka, identitas akun terverifikasi, riwayat terakhir, laporan periode, audit dan pemisahan DB | Lulus dengan fixture |
| Pengingat & grafik suhu | Pengelompokan satu alat per hari WITA, jadwal per ruang, 30 hari, data kosong berbeda dari nol, laporan lengkap, ekspor/print (regresi audit 5) | Lulus otomatis; hasil cetak nyata pending |
| Administrasi dan hak akses | Admin dengan hak modul eksplisit, baca-saja, revokasi peran, sesi/logout, draft tidak mempercayai UID klien | Lulus otomatis; Firebase/Google nyata pending |
| Referensi eNCPT | Viewer indeks offline dengan sumber dan status telaah; tidak memuat arsip terjemahan proprietari atau mengubah diagnosis | Lulus otomatis; akses dengan arsip pribadi sah saja |
| Performa dan stabilitas | Snapshot terpilih, batas respons, retry baca, antrean tulis, tidak replay write, kegagalan layanan | Lulus otomatis; kuota/benchmark aktual pending |

Enam tes baru secara spesifik mencakup:
1. Jalur portal–login–seluruh halaman dengan aset nyata dan kebijakan sesi; CSP login Google, no-store halaman privat, nonce, HEAD, renew bridge hanya same-origin, larangan path aset langsung.
2. Pencatatan suhu nol memakai nama akun bukan nama kiriman; riwayat, grafik periode, asuhan dewasa, agregasi dan audit terverifikasi; dua database tidak saling tertukar.
3. Pemantauan: penyimpanan data fiktif melalui Worker + SheetsDatabase, readback provenance, pencarian, konflik versi tidak menulis, pembaruan versi valid, ringkasan tidak memuat nama/RM.
4. Katalog baca-saja, izin baca-saja setiap modul, hak akses dicabut, logout; permintaan ditolak sebelum membaca/menulis database yang tidak berhak.
5. Simulasi dari draft sumber belum lengkap, katalog/detail dan nilai sintetis; publikasi tidak eligible dan klinis ditolak, simulasi tidak menulis.
6. Draf asuhan versi privat, UID kiriman diabaikan, konflik versi ditolak, draf dihapus, hak baca-saja menolak simpan, tanpa akses Google Sheets.

## 3. Prapemeriksaan patch (direktori QA, belum ZIP)
Dibuat rencana payload yang membandingkan setiap file kandidat dengan basis lokal yang dikenal. Dipilih hanya file sumber/dokumentasi/tes yang berbeda atau baru; tidak menyertakan database, arsip terjemahan pribadi, dataset Fenton belum terverifikasi, kredensial, berkas backup, node_modules, log, .git atau ZIP lama. Hanya `cloudflare/` dan `firestore.rules` masuk cakupan. Tidak ada instruksi otomatis migrasi database atau deployment.

Rencana payload kandidat: 99 file unik (termasuk dokumentasi audit). Hasil uji hash dan pemasangan:

| Basis lokal yang dikenali | Perlu diperbarui | Sudah cocok |
|---|---:|---:|
| v1.4.6 Stabilisasi | 99 | 0 |
| v1.4.7 Navigasi Terpadu Revisi | 94 | 5 |
| v1.4.7 + Hotfix Tombol Menu | 94 | 5 |
| v1.4.7 + Healthcare Modern Hotfix | 93 | 6 |

Untuk tiap basis diuji pada repositori Git temporer:
- `--check` tidak menulis; file cocok dihitung tanpa perubahan.
- `--apply --stage` memeriksa SHA-256, hanya men-stage file manifest; file lokal tidak terkait tetap utuh.
- Semua file hasil identik dengan kandidat, tidak hanya file yang diubah; `--check` ulang menunjukkan seluruh payload sudah cocok. Regresi 287 tes dijalankan ulang sesudah instalasi dari basis v1.4.7 Navigasi Terpadu Revisi.
- File yang telah diedit di luar versi dikenal ditolak sebelum penulisan; work tree dan staging tetap utuh.
- Bila sudah ada staged changes di luar patch, `--apply --stage` menolak sebelum menulis.
- Symlink tujuan, payload dengan hash salah, path tidak kanonik dan path ganda ditolak.
- Kompatibilitas perangkat pengguna belum dijamin: harus menjalankan `--check` pada commit aktual Codespaces; jangan menimpa manual jika ada konflik. Penggantian per file dengan temporary file + rename; gangguan proses dapat menyebabkan sebagian file telah diperbarui dan perlu menjalankan ulang pemeriksaan, bukan transaksi lintas seluruh file.

## 4. Batas verifikasi dan aturan rilis
- Build template dan tes Node lulus tanpa menginstal dependency baru. `npm ci --offline` gagal karena dependency (zod) belum tersedia dalam cache (ENOTCACHED); tidak dapat mengesahkan `npm ci` jaringan atau bundling Wrangler/deployment dry-run di lingkungan ini.
- Browser Chromium lokal tidak mempunyai executable engine lengkap. Pemeriksaan DOM simulasi, sintaks dan struktur tema tidak menggantikan uji visual Chrome ponsel/desktop, popup Google atau print PDF/Excel aktual. Uji dengan data fiktif di browser pengguna.
- Tidak mengukur transaksi, kuota, latency, biaya, Firebase Firestore Rules emulator, Google OAuth atau sesi tujuh hari pada lingkungan produksi. Tes waktu menggunakan fixture/clock; login nyata perlu uji.
- Tidak mengubah status validasi klinis hanya karena tes software lulus. Metode tidak lengkap/training tetap diblokir, Fenton 2025 LMS belum diaktifkan klinis, WHO perlu persetujuan klinis institusi, eNCPT hanya referensi offline. Jangan mengaktifkan rumus, klasifikasi atau acuan yang belum memenuhi prasyarat.
- Perubahan Firebase Rules dari audit 6 harus diuji dan diterapkan terpisah; manifest membawa file aturan, tidak memublikasikan Firebase secara otomatis. Login ulang mungkin diperlukan bagi cookie lama saat rollout.

## 5. Checklist penerimaan setelah ZIP dibuat, sebelum deployment produksi
1. Catat commit/branch aktif dan tag cadangan, backup spreadsheet yang digunakan setiap modul, rules, konfigurasi/binding Worker serta rencana rollback. Jangan sertakan secret dalam ZIP atau Git.
2. Di Codespaces: `git status --short`, periksa branch dan versi, `--check`, `--apply --stage`, `git diff --cached --check`. Jika file tak dikenal, berhenti dan rekonsiliasi.
3. Dari direktori cloudflare, jalankan `npm ci && npm test` (target seluruh tes lulus) dan `npm run dry-run`. Pastikan Cloudflare root directory tetap cloudflare, build command yang sudah digunakan tetap berlaku, binding dan variabel benar, tidak menampilkan nilai secret. Jangan gunakan konfigurasi produksi pada preview publik.
4. Pada lingkungan uji HTTPS resmi dengan kredensial dan spreadsheet fiktif: login username dan Google pada akun yang telah dipetakan, ingat 7 hari khusus perangkat pribadi, keluar, tutup/buka tab dan browser; cek mode bersama 8 jam, hak baca-saja, pencabutan role, akses URL langsung, login Google CSP dan renewal. Uji rules pada proyek/emulator terisolasi; jangan memberi akses admin implisit.
5. Uji tampilan terang/gelap desktop dan ponsel, menu hamburger, navigasi logo, formulir diagnosis, gejala fisik, laporan ADIME dan ASUHAN, dashboard neonatus/balita, filter dan katalog antropometri. Gunakan kasus fiktif, bukan pasien.
6. Cek WHO terhadap kasus referensi yang disetujui; telaah dataset/rationale klinis dan metode antropometri satu per satu atau review massal yang sah. Fenton 2025 hanya boleh diaktifkan setelah sumber dan validasi terpenuhi. eNCPT tetap sumber referensi.
7. Uji suhu di ruangan contoh: nol, minus, catatan opsional, status batas yang ditetapkan admin, jadwal hari ini, grafik 30 hari, rekap dan export PDF/Excel lengkap, nilai kosong tidak terlihat sebagai nol. Uji report panjang dan pencetak.
8. Uji konflik penyimpanan, gagal koneksi, pemulihan, batas respon, kuota pada penggunaan wajar dan verifikasi backup/restore pada salinan terisolasi.
9. Setelah penerimaan dan persetujuan, commit/push, review PR, merge ke main dan deployment terkontrol; ulangi smoke test. Jangan tag stable sebelum bukti produksi lengkap.

## Keputusan
Kandidat lokal siap dikemas setelah audit 8, bukan izin deployment otomatis. Belum dibuat ZIP v1.4.7 revisi terpadu pada tahap ini. Penerimaan browser, bundling Wrangler, aturan Firebase, konfigurasi, kapasitas dan validasi klinis harus diselesaikan sebelum rilis produksi. Paket mempertahankan fungsi lama serta perbaikan audit 1–7; tidak ada migrasi atau perubahan spreadsheet produksi.
