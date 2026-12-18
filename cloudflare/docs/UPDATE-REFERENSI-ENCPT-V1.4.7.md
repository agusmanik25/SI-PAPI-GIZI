# Referensi eNCPT 2023 dan PAGT — v1.4.7 (rancangan)

## Tujuan dan batasan
Panel **Referensi eNCPT 2023 & PAGT** tersedia dalam tahap Diagnosis NCP Care Pro dan di atas formulir Asuhan Gizi Dewasa, termasuk untuk akun baca-saja yang berhak membuka modul. Tidak mengubah autocomplete, kode diagnosis, penetapan PES, validasi klinis, perhitungan, laporan, izin, maupun skema penyimpanan.

Arsip audit 17 Desember 2026 mencatat 178 kode indeks, 81 lembar klinis, 243 bagian (56 diblokir, 187 memerlukan telaah), dan 97 kode tanpa lembar klinis tersendiri. Ada konflik sumber dan penanda edisi lama. Semua metode tetap tanpa persetujuan klinis dan izin terjemahan belum diverifikasi. Padanan PAGT 2014 adalah pembanding historis, bukan konversi kode.

## Menggunakan panel
1. Buka modul yang diizinkan dan bagian referensi.
2. Rujuk tautan resmi eNCPT, ketentuan penggunaan, dan Pedoman PAGT.
3. Jika memiliki izin penggunaan, ekstrak **audit_pagt_encpt2023.json** dari arsip pribadi **SI-PAPI-GIZI-Audit-Harmonisasi-eNCPT-PAGT-2026-12-17.zip**. Jangan unggah berkas ke repositori/workers/assets atau spreadsheet.
4. Centang pernyataan hak penggunaan dan pilih JSON asli melalui panel. File dibaca oleh browser, SHA-256 diperiksa (harus identik dengan hasil audit), kemudian hanya metadata indeks/status dan halaman yang ditampilkan. Zip tidak disertakan dalam aplikasi. Tidak perlu koneksi API, basis data, atau penyimpanan browser.
5. Cari istilah Indonesia/Inggris, kode, ANDUID atau filter domain. Klik baris untuk melihat status padanan, sumber edisi dan halaman bagian klinis. Teks definisi, etiologi dan gejala tidak ditampilkan; rujuk dokumen resmi yang dapat diakses secara sah. Konflik dan bagian tanpa sumber ditandai dan tidak diwariskan dari kode induk.
6. Tutup arsip untuk menghapus indeks dari memori tampilan; panel juga dibersihkan saat meninggalkan halaman. Arsip tidak menjadi bagian dari laporan/cetak/riwayat.

## Referensi
- Academy of Nutrition and Dietetics: https://www.ncpro.org/
- Ketentuan penggunaan: https://www.ncpro.org/user-agreement-2
- Ketentuan penerjemahan: https://ncpro.org/translate-the-encpt
- Kemenkes RI, Pedoman PAGT (2014): https://eprints.poltekkesadisutjipto.ac.id/id/eprint/1940/1/Pedoman%20Asuhan%20Gizi%20Terstandar.pdf

## Uji
Jalankan npm test dari cloudflare. Uji lokal dengan JSON audit asli dan uji penolakan bila JSON berubah; uji tema terang/gelap dan perangkat bergerak sebelum deployment. Tidak ada data klinis eNCPT atau data audit dalam kode/paket distribusi viewer.
