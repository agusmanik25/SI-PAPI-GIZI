# SI-PAPI GIZI v1.4.3 — Kalkulator Antropometri

Pembaruan inkremental dari v1.4.2 (commit 8405955). Tidak ada migrasi, impor ulang, perubahan status aktif, perubahan Firebase/Cloudflare/Secrets atau penulisan basis data melalui filter.

## Penggunaan
Portal utama dan dashboard Instalasi mempertahankan pintasan kategori v1.4.2. Tombol Buka kalkulator membuka halaman kalkulator; pintasan kategori mengisi tujuan perhitungan.
1. Pilih tujuan: IMT, estimasi berat badan, estimasi tinggi dan panjang badan, penilaian status gizi, atau kategori lain.
2. Pilih jenis kelamin dan rentang usia (tahun penuh).
3. Pilih metode dari daftar. Metode dengan batas eksplisit yang mencakup seluruh rentang dipisahkan dari kelompok Periksa cakupan.
4. Baca cakupan, sumber, dan persyaratan; isi pengukuran yang benar-benar dibutuhkan metode. Jika formula membutuhkan umur aktual, masukkan umur aktual, bukan titik tengah rentang. Pilihan jenis kelamin pada formulir klinis dapat terisi sebelumnya jika tepat satu opsi sesuai filter; tetap periksa sebelum menghitung.
5. Hitung pada mode klinis untuk metode terpublikasi. Mode simulasi menggunakan contoh sintetis tersimpan; filter tidak mengubah masukan kasus uji. Hasil simulasi bukan untuk pasien.

Pencarian metode, kelompok pasien, status draf (mode simulasi), muat ulang serta manajemen admin tetap ada di Filter dan pengaturan lanjutan. IMT numerik dasar tetap tersedia dan masukan tambahan dipindahkan ke bagian yang dapat dibuka.

## Batas demografi
Daftar rentang navigasi: 0–5, 6–12, 13–17, 18–29, 30–59, 60–64, 65–79, 80–99, dan 100+ tahun. Ini bukan kategori usia klinis, dan tidak memperkenalkan standar klinis baru.
Metadata usia diturunkan dari satu field usia/umur/age angka yang eksplisit dengan satuan tahun serta syarat kelayakan numerik. Batas terbuka/tertutup dikonversi secara tepat untuk bilangan bulat usia tahun penuh; bila satuan berbeda atau umur tidak jelas, cakupan umur dianggap tidak dinyatakan. Filter jenis kelamin mengikuti opsi eksplisit serta syarat eligibilitas pada field tersebut.
- Ketidakcocokan eksplisit disisihkan.
- Rentang hanya beririsan sebagian atau belum dinyatakan dikelompokkan Periksa cakupan beserta alasan dan batas yang ada; jangan menyimpulkan bahwa metode sesuai pasien tanpa membaca sumber.
- Filter hanya membantu menyaring, bukan menetapkan validitas klinis. Semua aturan pengukuran, cakupan, versi dan hak akses di server tetap berlaku.
- Versi draf dan aktif dapat memiliki cakupan berbeda; tiap katalog mengikuti definisi versinya sendiri.

## Pemeriksaan
- npm test: 96/96 lulus (93 tes sebelumnya + 3 tambahan; uji filter lama disesuaikan untuk kelompok Periksa cakupan).
- Snapshot registri lima paket AZURA: 30 metode; 23 mempunyai batas usia terstruktur (tahun penuh) dan 7 tidak. Status paket tidak berubah (4 draf, 18 sumber perlu dilengkapi, 8 khusus simulasi). 65/65 kasus sintetis lulus; registri uji tetap identik.
- Uji render, syntax, kelompok filter, kasus ambang usia, dan perbedaan versi dilakukan secara lokal. Tidak mengakses database sungguhan, tidak melakukan validasi klinis maupun pengujian browser produksi. Tidak ada deployment otomatis.

## Pemeriksaan setelah deploy
Buka portal setelah login dengan hak Asuhan Gizi, pilih Estimasi tinggi badan, Mode simulasi, lalu jenis kelamin dan usia. Metode dengan batas tidak beririsan harus hilang; metode dengan batas sempit atau usia tidak dinyatakan masuk Periksa cakupan. Ganti kategori atau filter untuk memastikan hasil lama terhapus. Kembali ke Semua kategori, Semua jenis kelamin, Semua usia dan semua filter lanjutan untuk melihat semua metode terdaftar. Periksa mode klinis, IMT dasar, akses admin, dan fungsi sebelumnya dengan data sintetis.
