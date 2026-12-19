# SI-PAPI GIZI v1.4.7 — Perhitungan energi mandiri dan rumus khusus
Paket terpadu mencakup tabel referensi eNCPT, pencatat otomatis, kalkulator
makronutrien dinamis dan penyimpanan estimasi Asuhan Dewasa, ditambah dua
metode perhitungan energi pada Asuhan Dewasa dan NCP Care Pro.

## Cara kerja dan batasan
- Metode Mifflin-St Jeor dan Harris-Benedict revisi 1984 tetap memakai formula,
  faktor aktivitas/stres, pemeriksaan umur dewasa, dan alur sebelumnya.
  PERKENI lama tetap dinonaktifkan.
- Perhitungan mandiri: petugas memasukkan nilai **total energi (kkal/hari)**,
  dasar/nama metode, dan catatan opsional.
- Rumus khusus: petugas menuliskan ekspresi matematika yang menghasilkan
  total energi (kkal/hari). Variabel dari asesmen: BB (kg), TB (cm), USIA
  (tahun penuh), BBI (kg, hanya jika tersedia). Parameter bebas A, B, C
  bersifat opsional dan nilainya diisi sendiri. Contoh sintaks aritmetis
  tanpa rekomendasi terapi: (A + B) * C.
- Sintaks yang diizinkan: bilangan desimal (titik), variabel yang disebut,
  tambah, kurang, kali, bagi, tanda kurung; wajib operator eksplisit.
  Tidak ada JavaScript/eval, pemanggilan fungsi, tautan, akses jaringan,
  atau formula spreadsheet. Panjang ekspresi dibatasi 200 karakter,
  100 token, kedalaman 16, hasil antara dibatasi 10^12.
  Hasil akhir wajib finite, positif, maksimum 1.000.000 kkal sebagai
  batas teknis, bukan rentang klinis. Parameter bebas nonnegatif.
- Tidak ada faktor aktivitas/stres tambahan pada dua metode baru.
  REE/BMR, FA dan FS ditampilkan sebagai tidak berlaku, bukan nol.
- Perhitungan khusus/mandiri **bukan rumus klinis terverifikasi**; petugas
  wajib memasukkan dasar perhitungan dan mengonfirmasi bahwa satuan,
  metode, serta hasil telah diperiksa. Konfirmasi bukan sertifikasi
  validasi klinis metode. Perubahan input dasar/identitas membatalkan
  konfirmasi. Draf menyimpan isian, tidak menyimpan konfirmasi.
- Target makro dapat berasal dari hasil metode atau penyesuaian target
  manual yang telah ada. Asuhan Dewasa tetap memiliki gram/kkal/persen
  dinamis, auto-karbo, pemeriksaan total distribusi sebelum final.
  NCP menggunakan kalkulator persentase dan alur ADIME yang sudah ada;
  total baru baru dipakai setelah konfirmasi, dan hasil tidak valid
  membersihkan target. NCP tetap bekerja dalam sesi, dengan cetak dan
  salin ADIME. Tidak dibuat database, endpoint, atau ekspor NCP baru.

## Penyimpanan
Asuhan Dewasa menghitung ulang dengan parser yang sama di server.
Nilai kiriman klien yang mengaku hasil kalkulasi tidak dipercaya. Akun
pencatat, hak akses, CSRF, write lock, audit, dan validasi dasar tetap
sesuai kode lama. Batch append sama; data pasien lama tidak diubah.
Tab Input_Dewasa tetap A:T, metode baru tercatat di M; faktor stres N
kosong bila tidak berlaku. U tetap memakai header
SI_PAPI_ESTIMASI_DEWASA_V1 dari patch makronutrien. Jika kosong, U1
dibuat saat penyimpanan pertama; konflik data/header menolak simpan.
Snapshot otomatis lama dan baru tetap versi 1; metode baru menyimpan
snapshot versi 2 (dengan config metode, dasar, persamaan, parameter,
variabel aktual yang digunakan, hasil asli, catatan, konfirmasi,
serta target dan makro). Snapshot versi 1 tetap terbaca. Asesmen lama
tanpa snapshot tidak diisi ulang. Riwayat, cetak dan Excel menampilkan
sumber energi dan hasil historis; tidak menghitung ulang dengan data
pasien saat ini. U adalah string JSON literal, bukan formula Sheets.
Tidak ada migrasi data atau perubahan Firestore Rules/secret.

## Uji dan rilis
Pakai data sintetis di spreadsheet uji. Uji formula otomatis, mandiri,
rumus khusus, peralihan mode, reset/konfirmasi, salah satuan, pembagian nol,
variabel tidak tersedia, input berbahaya, hak baca/tulis, draf, riwayat versi
1 dan 2, ADIME dan ekspor. Periksa tampilan desktop/ponsel dan gelap/terang.
Klinisi tetap perlu menilai kelayakan rumus dan total untuk setiap pasien.
Belum ada deployment atau perubahan spreadsheet produksi.
