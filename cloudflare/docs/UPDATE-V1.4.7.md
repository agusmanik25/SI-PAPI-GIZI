# SI-PAPI GIZI v1.4.7 Revisi — Navigasi terpadu

## Dasar dan cakupan
Paket ini menggantikan paket v1.4.7 Navigasi Pemantauan sebelumnya. Dapat dipasang pada v1.4.6 stabilisasi atau v1.4.7 navigasi awal yang cocok per SHA-256. Tidak perlu melalui patch v1.4.7 awal. Sumber direkonstruksi dari paket sebelumnya, bukan checkout terverifikasi langsung dari GitHub. Selalu jalankan pemeriksaan kompatibilitas pada Codespaces.

### Perubahan
- Satu navigasi bersama pada tujuh halaman Instalasi (Dashboard, Asuhan Dewasa, Antropometri, Manajemen Antropometri, Pencatatan Suhu, Grafik Suhu, Administrasi), NCP Care Pro dan Pemantauan Status Gizi Neonatus dan Balita.
- Dashboard, NCP Care Pro, Neonatus & Balita, Asuhan Gizi Dewasa, Antropometri sesuai hak akses. Menu Suhu berisi Pencatatan Suhu dan Grafik Suhu. Menu Administrasi berisi master yang sesuai, Manajemen Antropometri (admin dengan hak Asuhan), serta Manajemen Pengguna (admin).
- Tidak ada menu teks Portal SI-PAPI pada navigasi utama. Logo/identitas adalah tautan kembali ke halaman utama. Halaman penolakan akses tetap menyediakan tautan kembali sebagai pemulihan.
- Mode terang/gelap di bagian kanan atas bersama akun aktif. Nama diambil dari profil yang telah diverifikasi, tidak dari formulir. Mode tema lama tetap menggunakan preferensi yang sama.
- Penanda halaman aktif, termasuk grup dropdown dengan submenu aktif. Tombol Menu membuka/menutup navigasi pada layar sempit. Dropdown berbasis elemen details/summary; Escape dan klik di luar menutup menu.
- Menu akun Keluar... mengarahkan ke portal dengan instruksi menekan tombol Keluar. Logout tetap dilakukan melalui mekanisme yang sudah ada (cookie server dan Firebase); membuka URL tidak otomatis logout. Manajemen Pengguna membuka tab admin asli setelah sesi/profil terverifikasi, tidak memberikan hak tambahan.
- Banner lingkungan uji dan pengamanan cetak tetap dipertahankan; nav disembunyikan saat mencetak.

### Keamanan, data, dan validasi
Navigasi dipilih dari boolean izin profil yang diverifikasi di server. Tidak ada pemetaan hak akses baru; menu tidak menjadi otorisasi. Rute, API dan pemeriksaan backend tetap otoritatif; admin tanpa izin modul tidak memperoleh akses. CSP Google Login dipertahankan, termasuk nonce halaman Instalasi. Firebase Rules, secret, token, konfigurasi Cloudflare, sesi 7 hari, mesin kalkulasi, klasifikasi dan publikasi metode tidak diubah. Tidak ada migrasi atau write spreadsheet melalui patch. Data pengujian menggunakan fixture/mock.

### Verifikasi
- npm test: 144 tes lulus, 0 gagal (137 regresi v1.4.6, 2 tes pintasan dan 5 tes navigasi tambahan).
- Pengujian peran positif/negatif, halaman NCP/pemantauan terlindungi, CSP/nama aman, link logo, penanda halaman aktif, desktop/mobile state logic, dropdown, Escape, link manajemen dan logout yang tidak melakukan aksi otomatis.
- Sintaks inline JS di portal dan dua aplikasi privat diperiksa; marker server dan template generated diuji.
- Headless Chromium tidak berhasil diluncurkan karena executable browser di lingkungan lokal tidak tersedia. Pengujian visual/responsif aktual belum dilakukan, dan deployment produksi belum dilakukan.

### Uji penerimaan setelah deployment
Gunakan akun uji dan data fiktif, jangan menyimpan data fiktif ke spreadsheet produksi.
1. Pada desktop dan ponsel: semua halaman yang diizinkan memiliki navigasi, tidak terpotong; menu aktif, grup dropdown, Escape, mode terang/gelap dan navigasi ponsel berfungsi.
2. Logo dari seluruh modul kembali ke portal. Dashboard dari NCP dan Neonatus/Balita dapat dibuka jika memiliki akses. Tombol Keluar... membawa ke portal dengan konfirmasi; tombol Keluar asli mengakhiri sesi. Login ulang dengan Google dan username/password; cek sesi pribadi dan akun nonaktif.
3. Manajemen Pengguna admin membuka tab tepat; akun biasa tidak melihat dropdown Administrasi. Akun admin tanpa akses Asuhan/Suhu juga tidak melihat modul yang tidak dimilikinya. Coba URL langsung tanpa akses: tetap ditolak.
4. Pastikan riwayat, grafik, perhitungan, katalog, publikasi, mode hanya-baca, ekspor/cetak dan validasi klinis tidak berubah. Cek formulir tetap dapat digunakan, navigasi disembunyikan pada hasil cetak.
5. Bila menu tidak tampil atau layout tidak pas, laporkan perangkat, ukuran layar, modul, jenis akun; jangan mengendurkan CSP atau aturan akses.

Versi v1.4.7 tetap kandidat stabilisasi sampai pengujian penerimaan berhasil.
