# Perbaikan tambahan Audit 4 — Grafik Fenton 2025

Status: perubahan lokal pada calon pembaruan v1.4.7 Healthcare Modern; belum dideploy.

## Temuan awal
- Bagan laki-laki Fenton 2013 dan perempuan Fenton 2025 bercampur; koordinat raster sebelumnya bukan koordinat bagan 2025 yang diunduh saat ini.
- Tidak ada LMS Fenton 2025 tervalidasi untuk dua jenis kelamin. Gambar tidak dapat digunakan sebagai sumber z-score atau persentil numerik.

## Sumber bagan
Unduhan resmi University of Calgary, diakses 17 Desember 2026:
- https://ucalgary.ca/resource/preterm-growth-chart/preterm-growth-chart
- https://ucalgary.ca/live-uc-ucalgary-site/sites/default/files/teams/418/2025_English_Boys.pdf
- https://ucalgary.ca/live-uc-ucalgary-site/sites/default/files/teams/418/2025_English_Girls.pdf
- Fenton TR, Elmrayed S, Alshaikh BN. Fenton third-generation Growth Charts of preterm infants without abnormal fetal growth: A systematic review and meta-analysis. Paediatr Perinat Epidemiol, 2025. https://doi.org/10.1111/ppe.70035
- Kalkulator dan informasi perolehan data: https://ucalgary.ca/resource/preterm-growth-chart/calculators-apps ; https://fentongrowth.ca/
- Sumber pengecekan domain numerik harian: https://peditools.org/sources/ (Fenton 2025 growth: BB/LK 22+4–50+0; PB 23+4–50+0). Domain digunakan konservatif untuk pemetaan titik; tidak mengimpor dataset PediTools.

PDF resmi satu halaman masing-masing, dirender lokal pada 144 DPI (1224×1584), dikonversi ke WebP lossless. Utuh: judul, garis referensi, logo, catatan sumber, skala, QR tetap ada. Tidak menggunakan angka yang dibaca dari kurva sebagai koefisien klinis.

| Berkas | SHA-256 |
|---|---|
| Boys PDF | `67b263d2d155da30956591cd9040e359c2a845c83b813e5081f561ded58a374b` |
| Girls PDF | `83d9f0fed624a7e70c7b29714d2685b9928bc3554e73b79c28212d42fed04fcc` |
| Boys WebP | `b98da16e557e2181316c72178f3a7b2b15de2a7f41ccd17fd246fac74becdced` |
| Girls WebP | `25f451304d8149037ac76b72ae1619f5d23541f103c6e527f7b714f27e5eb1f1` |

Grafik tersedia untuk unduhan dari penulis, bukan lisensi redistribusi yang telah dikonfirmasi. Sebelum distribusi publik/repositori publik, konfirmasi ketentuan penggunaan bagan dengan pemegang hak; untuk data LMS rumah sakit penulis meminta kontak tfenton@ucalgary.ca (komersial: jmatic@innovatecalgary.com). Tidak ada permintaan email yang dikirim otomatis.

## Implementasi
- Kedua bagan edisi Fenton 2025; pemilihan sesuai jenis kelamin, kosong tanpa asumsi jenis kelamin. Bayi cukup bulan tidak diplot.
- PMA dalam hari = GA lahir (minggu × 7 + hari) + usia kronologis. Titik dipetakan pada sumbu X 22–50 minggu, 162,5–1092 px; skala BB 0–6,5 kg, 1419,5–447 px; PB/LK 15–60 cm, 746,5–73,5 px. Kalibrasi dari garis kisi asli kedua PDF, bukan validasi klinis tiap nilai.
- BB gram dikonversi ke kg; titik lahir cincin kosong, pengukuran lanjut titik berwarna, garis kronologis. PMA di luar domain/ukuran di luar sumbu tidak dijepit. Alasan tidak tergambar tersedia dalam tabel per tanggal. Lindungi area keterangan sumber; lewati segmen garis yang melintasinya.
- Bagan tetap putih pada mode gelap, dapat diperbesar. Rincian menunjukkan PMA minggu+hari, BB (g), PB/LK (cm), status. Aset lokal tertanam, referensi dibuka dengan tautan manual; tidak ada transmisi data pasien ke pihak ketiga.
- Tidak ada perubahan skema/izin/identitas/riwayat, tidak ada penghitungan z-score/persentil Fenton. WHO mulai PMA 40 tetap mengikuti kebijakan lokal sebelumnya, sementara tampilan Fenton hingga 50. Peralihan klinis dan penilaian ukuran saat lahir membutuhkan keputusan unit, tidak disamakan dengan Fenton Growth.

## Uji dan keterbatasan
- 206/206 tes otomatis lulus (enam tes tambahan: hash bagan, koordinat, batas umur dan satuan, perlindungan sumber, riwayat/jenis kelamin, penanganan pemuatan gambar terlambat). Data fiktif saja. Pengujian DOM/Canvas berupa mock.
- Kedua bagan PDF asli dan simulasi overlay visual 15 titik fiktif per jenis kelamin diperiksa; koordinat simulasi dari fungsi aktual. Belum berhasil menjalankan browser rendering lokal karena executable Chromium tidak tersedia. Lanjutkan uji visual produksi terbatas pada data fiktif pada desktop dan ponsel sebelum rilis.
- Tidak ada validasi z-score numerik Fenton karena dataset resmi belum diperoleh; tidak boleh menganggap keberhasilan pengujian teknis sebagai persetujuan penggunaan klinis.
