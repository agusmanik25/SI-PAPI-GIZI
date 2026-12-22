# v1.4.7 — Koreksi pilihan autofill diagnosis ADIME Pediatrik (staging)

> Arsip desain/UAT staging. Untuk kandidat produksi terkini gunakan PRODUCTION-RC-AUTOFILL-PEMANTAUAN.md; instruksi aktivasi staging historis di bawah tidak berlaku untuk produksi.
Basis: kandidat staging Auto Tab AnakRemaja_v1 (259 berkas sumber), bukan main/release produksi.

## Keluhan UAT
Dropdown Problem (P) eNCPT terlihat, tetapi pilihan saat klik/tap tidak terpilih. Handler lama menutup dropdown setiap focusout dengan relatedTarget di luar row, termasuk null. Ini merupakan skenario yang dapat menjelaskan keluhan; akar penyebab di perangkat pengguna belum dikonfirmasi langsung.

## Perubahan
- Dropdown pada mode pediatrik ditampilkan dalam alur formulir agar tidak tertutup/bertumpuk dengan bidang berikutnya. Daftar tetap dapat digulir.
- Handler pemilihan eNCPT yang dipakai bersama ADIME menjaga dropdown saat transisi fokus dari mouse/touch, termasuk relatedTarget null dan pointer selection. Klik di luar dan Escape tetap menutup daftar. Enter pada tombol biasa tetap mengambil pilihan, tidak submit form.
- Setelah klik pilihan, isi Problem menggunakan kode/istilah existing, fokus ke Etiologi. Tidak ada diagnosis otomatis yang ditetapkan, tidak ada simpan otomatis, tidak ada perubahan rumus, referensi, urutan saran, role, API, skema, data, NCP Care Pro, atau konfigurasi.
- Perubahan handler fokus/click berlaku pada komponen shared ADIME Dewasa dan Anak; penempatan dropdown dalam alur formulir hanya pada mode anak.

## Uji regresi dan UAT
Empat tes otomatis baru memakai fixture event lokal buatan, meliputi pointer/tap null relatedTarget, close di luar/Escape, fokus keyboard, field disabled/busy, ranking/filter, non-submit. Uji browser lokal tidak dapat dijalankan karena binary browser tidak tersedia. Semua tes menggunakan data fiktif tanpa penulisan remote.
Setelah preflight, test, dry-run dan persetujuan staging, ulangi UAT pada layar desktop dan HP: ketik kode/istilah, tap satu saran, periksa Problem terisi tepat, Etiologi fokus, daftar tertutup, tidak ada simpan otomatis. Uji tambah diagnosis, filter domain, saran historis, pilih kode dengan keyboard, klik luar, Escape, dan alur ADIME Dewasa. Gunakan fiktif, jangan simpan sampai pengguna menyetujui langkah UAT. Jangan deploy/merge ke main produksi dari patch ini.
