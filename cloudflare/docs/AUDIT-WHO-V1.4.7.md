# Audit khusus WHO Child Growth Standards — SI-PAPI GIZI v1.4.7
18 Desember 2026. Revisi lokal, belum deployment. Audit data acuan dan mesin numerik, bukan validasi klinis terhadap pasien.

## Hasil verifikasi sumber
Dua sumber resmi WHO dipakai secara terpisah:
1. Dua belas workbook expanded Z-score dari https://www.who.int/tools/child-growth-standards/standards (file asli dari CDN WHO, URL spesifik dan SHA-256 dalam tools/who-qa/sources.json).
2. Data dan tes referensi paket R WHO Anthro: https://github.com/WorldHealthOrganization/anthro, commit b776d8a12b1c97369c748b561159fd2ec4f4db58 (30 Jan 2026). Paket survey ini tersedia melalui halaman resmi https://www.who.int/tools/child-growth-standards/software. Tidak menyalin kode R/GPL ke mesin aplikasi.

| Indeks | Tabel per jenis kelamin | Baris per tabel baru | Baris total | Keterangan |
|---|---:|---:|---:|---|
| BB/U | 1 | 1857 | 3714 | Usia 0–1856 hari |
| PB/TB/U | 1 | 1857 | 3714 | Usia 0–1856 hari; PB sebelum 731 hari |
| LK/U | 1 | 1857 | 3714 | Usia 0–1856 hari |
| IMT/U | 1 | 1857 | 3714 | Usia 0–1856 hari |
| BB/PB | 1 | 651 | 1302 | 45–110 cm setiap 0,1 cm |
| BB/TB | 1 | 551 | 1102 | 65–120 cm setiap 0,1 cm |
| Total | 6 × 2 = 12 | — | **17260** | 51780 koefisien L, M, S |

Semua 16.380 baris versi sebelumnya cocok PERSIS dengan workbook expanded resmi: termasuk 14.856 baris umur, 1.302 BB/PB, dan 222 titik BB/TB setiap 0,5 cm. Sebanyak 16.140 dari baris lama juga cocok dengan file teks R WHO pada domain yang bertumpang tindih; 240 sisanya (hari 1827–1856 pada delapan tabel umur) tidak terdapat di data R tersebut, tetapi 240/240 cocok dengan workbook resmi. Tidak ada koefisien lama diubah. Penambahan 880 baris BB/TB mengisi titik 0,1 cm yang sebelumnya belum ada. Data lama tidak perlu dikoreksi secara massal.

**Kebijakan umur:** workbook resmi memuat hari 0–1856 (bulan lengkap 0–60). Aplikasi mempertahankan cakupan lokal yang sudah ada; paket WHO Anthro untuk analisis survei berbeda (umur <60 bulan; file harian sampai 1826). Ini BUKAN klaim kesetaraan kebijakan cakupan dengan software survei. Hari setelah 1856 tidak diberi skor WHO balita. Rujukan: Permenkes 2/2020, https://peraturan.bpk.go.id/Details/152505/permenkes-no-2-tahun-2020. Kebijakan usia koreksi prematur dan transisi Fenton/WHO masih kebijakan lokal sementara sesuai audit 4; tidak diganti di sini.

## Perbaikan lokal
- Dataset src/monitoring-who.js diregenerasi dari kolom L,M,S workbook resmi, tanpa membulatkan ulang nilainya.
- growthWeightLengthLms memakai tabel BB/PB atau BB/TB langsung, bukan pergeseran tabel PB +0,7 cm atau interpolasi 0,5 cm di atas 109,3 cm. Jika ukuran lebih teliti dari 0,1 cm, interpolasi hanya antara dua baris resmi yang berdekatan. Di luar domain tidak ada ekstrapolasi.
- Rumus LMS, ekor linear indikator berbasis BB di luar ±3 SD, batas flag ekstrem, dan klasifikasi Permenkes tidak diubah. Klasifikasi menggunakan z mentah sebagaimana revisi terdahulu. WHO R membulatkan skor sebelum beberapa pemeriksaan flag; pada nilai sangat dekat batas, tampilan/flag dapat berbeda. Bukan hasil persamaan bit-per-bit dengan R.
- UI memperjelas acuan 0,1 cm, kebutuhan verifikasi posisi ukur, dan larangan interpretasi indeks berbasis BB saat edema bilateral. Grafik, tabel dan skor backend menggunakan engine yang sama melalui generator build.
- Tidak mengakses akun atau data pasien, tidak migrasi spreadsheet, tidak mengubah hak akses dan keamanan, tidak mengubah Fenton/eNCPT/NCP. Isian historis, pencatat dan skor historis yang tidak diubah tetap dipertahankan.

## Bukti uji
- 12/12 workbook asli berhasil diunduh dan diperiksa hash, urutan baris, tidak ada duplikasi, dan M/S positif. Data produksi lokal dibandingkan lagi melalui lookup mesin (17.260/17.260 baris; 51.780/51.780 parameter tepat).
- 155.340/155.340 pembandingan kolom nilai SD -4 sampai +4 dari workbook, yaitu 9 titik per baris. Skor dihitung dari nilai SD tercetak: galat absolut maksimum 0,0030480902046559066 SD, di bawah toleransi 0,005 SD. Selisih ukuran terhadap kolom tabel maksimum 0,0005000000000023874 dalam unit masing-masing (kg, cm, kg/m²); konsisten dengan pembulatan tabel ke 0,001. Bukan galat pengukuran pasien.
- 38 observasi sintetis kedua jenis kelamin, termasuk usia 0, 730, 731, 1826, 1827, 1856, 1857, pengukuran desimal, ekstrem, nol dan kosong. 190/190 perbandingan indikator dengan oracle Python independen; 170 numerik, 20 tanpa skor. Selisih maksimum 6,60e-14 SD.
- Enam ekspektasi numerik dari tes resmi paket R WHO Anthro (WAZ dan HAZ, termasuk ukuran yang telah distandarkan) cocok setelah pembulatan 2 desimal. R/WHO Anthro desktop tidak tersedia di lingkungan ini; program resmi tersebut tidak dijalankan langsung. Pembandingan semua tabel dan oracle independen merupakan uji teknis, bukan sertifikasi WHO.
- 221/221 tes regresi npm test, 0 gagal. Lima tes baru mencakup hash seluruh dataset, WFH 0,1 cm, ekspektasi resmi, batas usia/persistensi, dan peringatan edema. Browser Chromium biner tidak tersedia; uji DOM/Canvas dan integrasi mock, belum uji visual nyata/Google Sheets produksi.
- Reproduksi: Python 3 dengan openpyxl, Node >=22. Dari folder cloudflare: python3 tools/who-qa/verify-who.py /folder/workbook-asli --report /tmp/who-report.json. Perintah menolak file dengan SHA yang berbeda dan tidak menyentuh jaringan/data pasien. Laporan hasil lengkap dalam tools/who-qa/result.json.

## Gerbang lanjutan sebelum pemakaian klinis
- Posisi aktual (telentang/berdiri) dan edema bilateral belum merupakan kolom per pengukuran. Mesin masih mengasumsikan ukuran sudah sesuai posisi berdasarkan usia acuan. WHO Anthro membedakan posisi dan menstandarkan 0,7 cm ketika diperlukan; pada edema bilateral, skor berbasis BB tidak dihitung. UI kini memberi peringatan eksplisit, tetapi database belum mampu memastikan syarat itu otomatis. Jangan menganggap ketiadaan kolom sebagai bukti tidak ada edema. Perlu desain pencatatan per kunjungan melalui migrasi aditif dan persetujuan pengguna/klinisi; algoritme dan grafik harus memilih nilai yang sama, serta riwayat lama diberi status tidak diketahui. Tidak menambah kolom tanpa keputusan pengguna.
- TB/U, BB/TB dan IMT/U baru tetap tampil di layar, tetapi tidak menyimpan nilainya ke kolom PB/U atau BB/PB yang lama. Penyimpanan skor baru dengan metadata versi/posisi/edema perlu audit database tersendiri; skor historis tidak ditimpa.
- Uji langsung dengan WHO Anthro desktop atau paket R pada data fiktif, uji visual Chrome/ponsel, uji spreadsheet staging, dan persetujuan klinis institusi masih diperlukan. Kebijakan transisi Fenton/WHO dan usia koreksi tetap terpisah.

## Atribusi
Sumber acuan: World Health Organization, WHO Child Growth Standards (2006/2007), expanded Z-score tables. Tabel sumber asli tidak diubah; ekstraksi angka dan implementasi di SI-PAPI merupakan pekerjaan terpisah, tidak menyatakan afiliasi, persetujuan, atau sertifikasi WHO. Penggunaan kembali mengikuti kebijakan WHO https://www.who.int/about/policies/publishing/copyright. Berkas bukti adalah untuk audit internal, jangan redistribusikan tanpa memastikan ketentuan sumber dan konteks penggunaan.
