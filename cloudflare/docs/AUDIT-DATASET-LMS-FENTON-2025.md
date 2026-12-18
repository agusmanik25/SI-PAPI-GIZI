# Audit awal dataset LMS Fenton 2025 — SI-PAPI GIZI
Tanggal: 18 Desember 2026

## Status
**Salinan publik pihak ketiga; pemeriksaan struktur lulus; otentisitas koefisien, hak penggunaan klinis, dan validasi klinis belum dikonfirmasi. Bukan paket deployment.**

Data diperoleh dari tampilan teks CSV mentah melalui browser (salinan teks, bukan unduhan byte asli terverifikasi dari penulis).

Sumber:
- https://github.com/zdenecek/perterm-percentiles-fenton/blob/main/data/fenton2025_lmsdata.csv
- https://raw.githubusercontent.com/zdenecek/perterm-percentiles-fenton/refs/heads/main/data/fenton2025_lmsdata.csv
- Berkas di repositori menunjuk commit d2a0fb4db1389749780b9d7856a5e39ba88d53e0.
- https://github.com/zdenecek/perterm-percentiles-fenton/blob/main/DATA_NOTICE.md — data LMS dikecualikan dari lisensi kode repositori; repositori independen, bukan publikasi resmi penulis.
- Fenton TR, Elmrayed S, Alshaikh BN. Fenton Third-Generation Growth Charts of Preterm Infants Without Abnormal Fetal Growth: A Systematic Review and Meta-Analysis. Paediatr Perinat Epidemiol. 2025;39(6):543–555. DOI 10.1111/ppe.70035, https://pubmed.ncbi.nlm.nih.gov/40534585/
- https://peditools.org/sources/ — pembanding domain, satuan, dan metode z-score. Verifikasi mereka terhadap tabel resmi tidak membuktikan bahwa salinan CSV pihak ketiga ini identik dengan tabel resmi.
- https://fentongrowth.ca/Index — kalkulator resmi penulis.

Pernyataan ketersediaan data pada artikel asli menyebutkan akses gratis bagi peneliti perorangan dan rumah sakit individual dengan lisensi Creative Commons; penggunaan komersial diatur terpisah. Konfirmasi lisensi spesifik dan versi koefisien kepada penulis (tfenton@ucalgary.ca).

## Integritas salinan
- Ukuran: 113311 byte
- SHA-256: eb319fed8bbd4137c9249904d4e4aef579f7a074b605e5217dac0c5d347c7d26
- Header: chart, age, age_units, gender, measure, measure_units, L, M, S
- chart = fenton_2025; age_units = weeks
- 1150 baris data, 9 kolom, 6 seri
- gender m = laki-laki dan f = perempuan
- Semua data lengkap; L, M, S dan usia numerik hingga; M > 0; S > 0. L dapat bernilai negatif atau nol; jangan menolak L negatif secara salah.
- Tidak ada duplikasi usia dalam setiap seri. Median M meningkat dalam setiap seri.
- Interval sejak titik setengah hari awal hingga titik harian pertama 0,5 hari; interval berikutnya satu hari.
- SHA-256 hanya mengidentifikasi salinan ini, bukan sertifikasi resmi.

| Seri | Jumlah per jenis kelamin | Satuan | Rentang tabel (PMA hari) | Rentang harian integer yang cocok dengan dokumentasi PediTools |
|---|---:|---|---|---|
| weight | 194 | g | 157,5–350 | 158–350 (22+4 s.d. 50+0 minggu) |
| head_circ | 194 | cm | 157,5–350 | 158–350 (22+4 s.d. 50+0 minggu) |
| length | 187 | cm | 164,5–350 | 165–350 (23+4 s.d. 50+0 minggu) |

Total masing-masing jenis kelamin 575. Titik setengah hari di awal tabel bukan PMA integer; jangan membulatkannya menjadi hari pertama, menimpa koefisien harian, atau menggunakannya sebagai alasan memperluas cakupan klinis.

## Prasyarat integrasi klinis
1. Konfirmasi sumber/lisensi dan kesetaraan semua koefisien dengan file resmi penulis; simpan versi dan hash.
2. Pisahkan data pertumbuhan postnatal dari referensi ukuran saat lahir bila yang terakhir diperlukan; tidak menyamakan keduanya.
3. Gunakan PMA tepat dalam hari berdasarkan usia gestasi saat lahir dan umur kronologis saat pengukuran; jangan menebak jenis kelamin atau memperluas rentang dengan ekstrapolasi.
4. Satuan BB tabel gram, PB dan LK cm. Jika formulir menggunakan kilogram, konversi sekali secara eksplisit.
5. Implementasikan LMS stabil saat L mendekati nol; bandingkan kasus uji dengan kalkulator resmi. Dokumentasi PediTools menyebut metode restricted LMS WHO di luar ±3 SD untuk BB; jangan mengasumsikan implementasi LMS biasa cukup.
6. Verifikasi juga batas usia, data kosong, pembulatan, persentil, dan perilaku untuk nilai ekstrem; bedakan status belum tersedia dengan hasil nol atau normal.
7. Pertahankan kebijakan transisi WHO yang telah diaudit. Jangan mengubah riwayat pengukuran atau menghitung ulang diam-diam.
8. Simpan dataset di luar aset publik selama pemeriksaan, jangan gunakan remote CSV mutable sebagai dependensi runtime. Lakukan review klinis sebelum fitur hasil Fenton diaktifkan.

Tidak ada kode runtime, data pasien, spreadsheet, hak akses, maupun deployment produksi yang diubah pada tahap ini.
