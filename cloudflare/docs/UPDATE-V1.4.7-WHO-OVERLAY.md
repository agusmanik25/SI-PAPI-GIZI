# v1.4.7 — Bagan WHO asli dengan overlay pengukuran (revisi lanjutan, belum deploy)
Perubahan terbatas pada tampilan modul Neonatus dan Balita, setelah Revisi Terpadu Cetak; tidak mengubah NCP Care Pro, model LMS, rumus z-score, kategori, umur koreksi, data, autentikasi, aturan akses, atau Fenton. Tidak ada patch ZIP baru.

## Bagan dan overlay
- Satu canvas per panel WHO, dengan gambar asli tanpa menggambar ulang kurva. Ganti jenis grafik dan jenis kelamin sebagaimana sebelumnya. Titik berwarna biru, lingkaran kosong untuk lahir; garis tren terputus jika pengukuran tidak dapat dipetakan atau jika indeks PB/TB maupun IMT melewati perubahan panjang ke tinggi. Canvas di-clip pada area plot, tidak menimpa logo, judul, label dan sumber.
- Bagan usia 0–6 bulan memakai grid minggu sampai 13 minggu, kemudian jangkar 4, 5, 6 bulan (122, 152, 183 hari, mengikuti domain harian aplikasi). Bagan umur 0–5 tahun memakai skala 30,4375 hari/bulan. Posisi ini adalah pendekatan visual, bukan perhitungan skor dari gambar. Domain skor 60 bulan lengkap tetap 1856 hari; setelah batas visual lima tahun (1826,25 hari), hasil numerik tetap tersedia tanpa ekstrapolasi titik.
- Bagan BB/PB asli khusus panjang badan dipakai di kedua panel. Bagan lama gabungan panjang/tinggi tidak dipakai karena tidak dapat menunjukkan kedua jenis pengukuran secara terpisah. BB/TB menggunakan dua bagan khusus resmi WHO 2–5 tahun yang diunduh dan dirender lossless PNG, 150 DPI, tanpa memotong logo/label.
- Bagan dimuat lokal dari data URI tanpa permintaan ke layanan eksternal. Gambar lama yang aslinya PNG diberi MIME PNG yang sesuai tanpa perubahan byte. Gambar yang gagal dimuat atau tidak sesuai dimensi kalibrasi tidak diplot; callback lama diabaikan jika pilihan/record berubah.
- Tombol Perbesar/Perkecil berlaku pada canvas gabungan. Cetak menyalin canvas lengkap setelah gambar siap; jika masih dimuat, petugas diminta menunggu. Nilai valid di luar skala ditandai secara tekstual dan tidak dijepit ke batas. Rincian hasil numerik tetap tersedia.

## Sumber bagan BB/TB
https://www.who.int/tools/child-growth-standards/standards/weight-for-length-height

Laki-laki: https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/weight-for-length-height/cht-wfh-boys-z-2-5.pdf?sfvrsn=a875a29f_11
- SHA256 PDF: 88cf2b5fa326f3dd0fcae41d4a137f58182ada8cfd423f8d6f345c6882404bc3
- SHA256 PNG: 5dbbdc1874dc51fa01802105a98fecf66dd67c6579bedc56c73d0be4d612761c

Perempuan: https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/weight-for-length-height/cht-wfh-girls-z-2-5.pdf?sfvrsn=364208a4_9
- SHA256 PDF: ac7bb818d41db66309e7bfb41a4b6ff1e3e37bbbb52e8368e08529da6273517b
- SHA256 PNG: d9009e68c5aaeab768cd6f3e7d760804b99e5b1a9f1fd5c9a4b453da4958f3bc

## Pengujian
- 18 gambar unik, 20 kombinasi pilihan (BB/PB dipakai dua panel), SHA-256 dan dimensi dipin pada fixture.
- 1.014 sampel posisi kurva -2/0/+2 SD dari piksel bagan dibandingkan dengan LMS existing pada titik dalam skala; deviasi maksimum vertikal sekitar 2,25 piksel pada resolusi gambar sumber. Sampel tepat pada diskontinuitas 24 bulan dikecualikan dari pencocokan kurva; jangan menghubungkan garis pengukuran antar posisi di titik tersebut. Ini uji visual, bukan validasi klinis dataset.
- Tes otomatis mencakup pemetaan sumbu, batas, pilihan dua jenis kelamin, gambar yang terlambat/gagal, tidak mengubah skor, dan penundaan cetak saat gambar belum siap. Uji DOM canvas tiruan; perangkat nyata, PDF cetak, dan UAT klinis belum dilakukan.
- Verifikasi sebelum deployment: contoh pasien fiktif pada semua grafik laki-laki/perempuan, grid titik lahir dan batas usia, BB/PB vs BB/TB, transisi 24 bulan, perubahan pasien dengan grafik memuat, mode gelap/terang, perbesar/perkecil, desktop/iPad/ponsel, cetak PDF. Tidak mengubah data produksi.
