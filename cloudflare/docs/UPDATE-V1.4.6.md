# SI-PAPI GIZI v1.4.6 — Audit dan stabilisasi

## Dasar pembaruan

Target: v1.4.5 Stable – Google Login Fix, tag v1.4.5, commit produksi yang dilaporkan pengguna `dd18ca47764eda6781db06f0abd01d6d57876ef4`. Audit dilakukan pada salinan paket v1.4.5 revisi yang disediakan, dengan penambahan domain Google pada CSP portal sesuai perbaikan terakhir yang dilaporkan. Bukan checkout terverifikasi langsung dari GitHub. Installer memeriksa SHA-256 setiap file yang akan diganti. Hentikan pemasangan jika berbeda.

Tujuan rilis pemeliharaan ini: memperbaiki keandalan, integritas tampilan dan pengalaman pengguna tanpa penambahan rumus klinis, perubahan hak akses, migrasi data atau perubahan secret.

## Temuan dan perubahan

| Prioritas | Area | Temuan dan tindakan |
|---|---|---|
| Tinggi | Pemantauan neonatus dan balita | Pembacaan nilai historis melalui konversi Number dengan fallback nol dapat menyamarkan nilai rusak sebagai nol. Parser baru menolak nilai nonnumerik, nonfinite, negatif, serta di luar batas penyimpanan yang sudah berlaku; nilai numerik, nol aktual, dan konvensi kosong lama tetap dipertahankan. Pemeriksaan administrator diperlukan jika data sumber bermasalah. Tidak ada perbaikan otomatis ke spreadsheet. |
| Tinggi | Kontrol akses | Tombol tulis pada beberapa halaman masih terlihat atau dapat ditekan meskipun backend sudah menolak akun hanya-baca. Meta kemampuan diberikan dari profil yang telah diverifikasi oleh server, guard handler diperkuat untuk suhu, asesmen dewasa, pemantauan, pengelolaan master dan antropometri. Pembacaan, kalkulator dan simulasi tetap berlaku sesuai hak akses. Backend tetap otoritatif; meta bukan pengganti validasi server. |
| Tinggi | Login dan sesi | Profil yang berasal dari cache tidak lagi digunakan untuk navigasi terotorisasi dan tautan admin disembunyikan sampai verifikasi server. UID dan akses diperiksa lagi setelah pembentukan sesi. CSP Google yang sudah berfungsi tetap dipertahankan hanya di portal dan jembatan pembaruan sesi. Cookie, rahasia, autentikasi Firebase, batas 7 hari, aturan perangkat bersama dan mekanisme penolakan akun nonaktif tidak diubah. |
| Sedang | Dashboard | Ringkasan dewasa sebelumnya dapat menghitung baris tanpa nama atau menyajikan nol saat riwayat tidak terbaca; sekarang hitung dari riwayat yang benar-benar terbaca, tampilkan nilai tidak diketahui dan peringatan saat gagal. Saat filter/periode berubah, kosongkan angka lama sebelum data baru tiba. |
| Sedang | Pencarian pasien | Respons sukses/gagal yang tiba terlambat bisa menimpa hasil permintaan lebih baru. Nomor generasi dan pencocokan query mengabaikan respons basi, termasuk ketika pencarian dikosongkan. |
| Sedang | Simpan pemantauan/suhu | Cegah klik simpan berulang pada formulir pemantauan, pertahankan atribusi server dan versi data; tampilkan pemeriksaan riwayat sebelum retry. Suhu baru bisa disimpan setelah sesi dan referensi ruangan berhasil diverifikasi. |
| Sedang | NCP/PAGT | Data dinamis nilai lab dan diagnosis PES pada laporan ditampilkan dengan node DOM literal, bukan disusun melalui innerHTML. Redaksi PES, nilai lab, klasifikasi dan format cetak dipertahankan. |
| Rendah–sedang | Mode gelap | Perbaiki warna teks sekunder, tautan, placeholder, feedback dan indikator fokus pada sejumlah halaman; CSS hanya untuk layar sehingga aturan cetak tidak berubah. Kontras visual dan responsivitas perangkat tetap perlu diuji langsung. |
| Rendah | Diagnostik Google | Pesan umum diganti pesan pemecahan masalah berdasarkan kode kesalahan yang diizinkan; pesan mentah dari layanan pihak ketiga tidak ditampilkan. |

## Ruang lingkup audit dan yang dipertahankan

- Portal utama, dashboard, manajemen pengguna, autentikasi username/email/Google; alur sesi dan login 7 hari; CSP, CSRF, pemisahan akses, identitas server.
- Pemantauan neonatus/balita, NCP Care Pro, Asuhan Gizi Dewasa, suhu, jadwal, riwayat, pengelolaan master, antropometri dan katalog.
- Tidak mengubah `src/auth.js`, `src/username.js`, `firestore.rules`, `wrangler.jsonc`, definisi rumus `src/instalasi/anthropometry.js`, mesin evaluasi formula, tabel referensi, aturan publikasi massal atau status validasi klinis. Perubahan `core.js` hanya pada ringkasan dashboard.
- Tidak memasukkan paket impor rumus baru, membuat/mengubah/menghapus data pasien, sheet, konfigurasi jadwal, akun, token, rahasia atau status metode. Tidak perlu menyalin ulang data yang lama.
- Kebijakan penyimpanan Google Sheets dan audit event tidak diubah; pengamanan input diperketat saat membaca data historis yang cacat.
- Tidak ada auto-replay permintaan simpan atau pelonggaran otorisasi. Gangguan jaringan tetap menolak operasi yang tidak dapat diverifikasi.
- Dasar teknis: Firebase Authentication state persistence (https://firebase.google.com/docs/auth/web/auth-state-persistence); OWASP DOM-based XSS prevention (https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html).

## Pengujian lokal

Node.js v24.24.0; `npm test`: 137 tes lulus, 0 gagal (128 regresi basis v1.4.5, 9 tes baru). Tes lama untuk guard navigasi dan publikasi disesuaikan untuk mengharuskan pemeriksaan tambahan; tidak dihapus. JS inline di portal, NCP, pemantauan dan jembatan sesi lolos pemeriksaan sintaks. Tes menggunakan data fiktif dan mock, bukan layanan produksi.

Cakupan tambahan: CSP Google dan pemisahannya dari halaman klinis; meta read-only serta penolakan write backend; pesan login allowlist; kesiapan form suhu; respons pencarian basi; handler simpan pemantauan; tampilan teks laporan NCP; angka historis rusak; ringkasan dewasa gagal.

## Uji penerimaan sebelum penggunaan rutin

Gunakan akun uji dan data fiktif atau lingkungan staging. Jangan membuat data pasien palsu di database produksi.

1. Login username/email/Google, logout, pindah tab, tutup lalu buka browser dengan opsi perangkat pribadi; uji tanpa opsi dan akun nonaktif. Pastikan batas waktu nyata 7 hari dan pencabutan hak akses.
2. Uji admin, user modul tunggal, akun hanya-baca serta akun tanpa hak akses; pastikan menu dan permintaan server konsisten. Uji dari dua tab/akun.
3. Dashboard hari/bulan/tahun/semua; cocokkan jumlah dengan riwayat. Uji koneksi gagal tanpa menganggap angka kosong sebagai nol.
4. Pemantauan: cari pasien fiktif dengan cepat bergantian; muat nilai kosong, nol, sah, dan data rusak pada sheet uji; cek penyimpanan, versi dan pencatat; periksa grafik dan cetak.
5. NCP: gunakan teks fiktif, lengkapkan PES, nilai lab dan cetak. Bandingkan perhitungan serta redaksi dengan rilis stabil.
6. Suhu: verifikasi pencatat sesuai profil, tiga slot jadwal yang dikonfigurasi, nilai nol dan negatif, laporan Excel, akun read-only.
7. Antropometri: bandingkan katalog, persamaan, mode simulasi, versi klinis dan status setiap metode terhadap v1.4.5; jangan memublikasikan metode yang belum layak. Uji referensi, batas populasi, input, cetak serta publikasi massal dengan fixture uji.
8. Layar desktop, ponsel, mode terang/gelap, cetak dan PDF; navigasi serta pembaruan kembali dari mode gagal.

Batas audit: pemeriksaan kode dan regresi lokal bukan penetration test independen, sertifikasi keamanan, atau validasi klinis. Jumlah aktual rumus yang terdaftar/aktif, integritas seluruh spreadsheet, identitas/izin aktual, perilaku Cloudflare/Firebase produksi dan sesi aktual 7 hari belum diverifikasi di lingkungan ini. Validasi primer rumus, SOP dan uji klinis tetap kewenangan tim instalasi gizi. Rilis ini belum di-deploy.
