# Session Security & Logout Fix — v1.4.7 staging

Baseline: kandidat Antropometri Anak dan Rekap ADIME (488 tes). Ruang lingkup:
- Portal membedakan Firebase client tidak aktif dari server cookie masih berlaku.
- Tab baru dapat melanjutkan Dashboard atau memilih Logout secara eksplisit dengan cookie HttpOnly, tanpa meminta password/tab asal.
- Tombol Logout pada navigasi bersama dan portal mencabut peristiwa sesi di Durable Object. Link/hash GET sendiri tidak mencabut sesi. POST JSON dengan origin yang sama wajib.
- Sinyal localStorage lintas tab hanya memuat UID, waktu autentikasi dan waktu sinyal; bukan token/kredensial/data pasien. Tab yang memakai peristiwa sama menutup tampilan; API tetap menolak revisi cookie/token yang dibatalkan meskipun sinyal tidak diterima.
- Identitas waktu autentikasi mencegah tab lama mencabut peristiwa login baru (termasuk UID sama). Jika cookie lama berakhir, mekanisme pembaruan sesi lama tetap berjalan untuk tab yang mempunyai Firebase proof. Renewal tidak membuka sesi baru.
- Jika Logout tidak dikonfirmasi server, aplikasi menyatakan belum terkonfirmasi.
- Tidak ada perluasan hak akses, perubahan batas waktu 8 jam/7 hari, perubahan session persistence Firebase, perubahan Firestore rules, migrasi atau penghapusan data lokal, dan tidak ada perubahan konfigurasi staging maupun produksi.
- NCP Care Pro tetap byte-identik; lapisan sesi bersama Worker juga berlaku pada halaman NCP. Tidak mengubah fungsi klinis.
- Logout berlaku untuk peristiwa sesi browser yang sama, bukan seluruh perangkat atau pencabutan Firebase refresh token global. Tab tanpa Firebase proof dapat mengikuti cookie yang masih berlaku; jika sesi berakhir dan tidak dapat diperbarui, login kembali diperlukan.

## UAT setelah deploy staging
Gunakan satu profil browser (bukan profil/incognito terpisah), akun staging, dan data fiktif saja. Simpan draf sebelum Logout karena tab lain akan ditutup/terkunci. Hindari membuka atau mengubah data pasien produksi.

1. Login pada tab A tanpa Ingat saya; buka Asuhan Gizi. Tab B baru buka origin portal staging; sesi masih aktif dan tombol Lanjutkan ke Dashboard serta Logout tersedia. Buka Dashboard.
2. Tab C buka Neonatus & Balita atau Suhu dari navigasi. Ketiga tab harus bekerja sesuai hak; ulangi dengan akun hanya-baca dan pastikan tidak mendapat izin tulis.
3. Dari tab B atau C klik Logout di menu akun. Tidak perlu scroll; konfirmasi logout server sebelum menutup sesi. Tab A/B/C menutup tampilan yang diproteksi dan kembali ke portal.
4. Muat ulang tab yang sebelumnya aktif, gunakan Back, dan coba URL langsung /apps/instalasi?page=asuhan, /apps/instalasi?page=database_admin, /cms serta /api/session; setelah logout konten sensitif tidak boleh tersedia. Halaman admin dapat mengembalikan 401/403.
5. Ulangi Logout dari portal tab baru yang tidak memiliki Firebase currentUser. Lakukan setelah penyimpanan draf fiktif selesai. Tidak ada perubahan data akibat Logout.
6. Login kembali; buka tab stale/akun berbeda; pastikan logout stale ditolak atau diarahkan, tidak mencabut sesi baru.
7. Putus koneksi sebelum Logout pada satu tab; jangan anggap berhasil. Pulihkan koneksi dan ulangi. Jika sesi telah berakhir, perlu login kembali.
8. Uji perpanjangan sesi lama, PWA, NCP sesuai izin, ekspor PDF/Excel ADIME dan pemeriksaan admin secara read-only. Tidak mengubah rumus atau data lama.

Status: 500/500 regresi lokal dengan fixture sintetis. Tes VM simulasi peristiwa multitab dan API Worker/DO lulus. Browser Chromium lokal tidak dapat dijalankan karena binary tidak tersedia; UAT browser live perlu dilakukan setelah kandidat patch dideploy ke staging. Tidak melakukan deployment cloud.
