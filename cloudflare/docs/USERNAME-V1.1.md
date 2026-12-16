# SI-PAPI GIZI v1.1 — Username Login

## Perubahan
- Login di portal menggunakan username + password; email lama tetap diterima untuk migrasi/pemulihan. Email asli tetap terdaftar di Firebase Authentication. Reset password masih melalui email.
- Admin aktif dapat menetapkan/mengubah username pengguna lewat tombol **Username** di Manajemen Pengguna, termasuk username miliknya sendiri. Tambah pengguna tetap menggunakan form sebelumnya, lalu tetapkan username pada baris pengguna.
- Username 3–32 karakter ASCII (huruf, angka, titik, underscore, tanda hubung; diawali huruf/angka); tidak membedakan kapital. Setiap username dan setiap email unik di registry, terikat pada UID akun.
- Registry disimpan di Durable Object SQLite privat, memakai binding yang sudah ada SHEETS_DB, dengan nama objek berbeda dari objek penguncian Google Sheets. Tidak menggunakan collection username publik, tidak mengubah Firestore Rules, tidak menambah Secret/Service Account/billing. Maksimal 1.000 pemetaan. Hanya admin aktif dengan sesi sah bisa membaca/mengubah registry. Alias tidak mengubah UID, email Authentication, profil, password, hak akses atau data Sheet.
- Server memakai Firebase REST untuk memeriksa password, UID, status akun dan profil. Email milik pengguna baru dikembalikan setelah validasi sukses; tidak ada endpoint publik untuk mencari email berdasarkan username. Browser kemudian melakukan login SDK Firebase biasa memakai email itu dan password yang sudah dimasukkan, untuk mempertahankan pengelolaan pengguna yang lama. Tidak menyimpan password di registry, maupun membuka refresh/ID token dari respons pemeriksaan awal. Email sendiri mungkin terlihat di alat pengembang browser setelah login. Dua autentikasi Firebase per login username sukses (dapat memakan kuota tambahan). Login email lama dapat memakai satu autentikasi seperti sebelumnya.
- Pembatasan login username 60 permintaan/5 menit per IP, penghitung pseudonim dengan kedaluwarsa dan alarm; jaringan bersama/NAT bisa terkena pembatasan. Firebase juga menjalankan mitigasi sendiri. Pesan credential tidak valid dibuat generik; informasi timing dan metadata jaringan tidak dijamin sepenuhnya hilang. Tidak ada jaminan perlindungan dari serangan terdistribusi. Aktifkan perlindungan email enumeration pada Firebase jika tersedia; jangan membuka Firestore Rules atau API key restrictions secara luas.
- Tidak ada reset password menggunakan username, dan tidak ada perubahan Firebase email otomatis. Bila email Firebase diubah, admin harus memperbarui pemetaan dengan UID yang sama. Salah input email tidak memberi akses ke UID lain, tetapi bisa menyebabkan login username gagal. Gunakan email Authentication yang tepat dari Console, bukan nama tampilan atau email perkiraan.
- Registry username bersifat stateful: jangan menghapus Durable Object namespace/binding, mengganti nama akun Worker atau migrasi lama. Data alias tidak otomatis ikut tersalin bila pindah akun Cloudflare; siapkan daftar pemetaan privat yang disetujui instansi untuk pemulihan. Jangan commit daftar pengguna, email, atau kredensial.
- Sistem belum melakukan audit keamanan independen atau pengujian live; data pasien asli tetap tidak boleh dipakai sebelum persetujuan instansi.

## Pemasangan dan migrasi
1. Login melalui email lama ke portal setelah deployment v1.1.
2. Masuk Manajemen Pengguna. Pastikan daftar username berhasil dimuat.
3. Pada Administrator sendiri, klik Username, isi misalnya admin.sipapi, periksa email yang terhubung ke UID di Firebase Console, simpan.
4. Pertahankan tab admin yang sedang login. Di jendela Incognito, login menggunakan admin.sipapi dan password yang sama. Coba buka kedua app sesuai izin; jangan cabut hak akses.
5. Tetapkan username akun lain secara bertahap. Pastikan akun biasa tidak punya tombol Manajemen Pengguna. Tambah pengguna baru dengan prosedur lama lalu klik Username.
6. Jika username salah atau registry bermasalah, gunakan kembali email lama. Untuk reset password, klik Lupa password dan isi email Firebase yang benar. Jangan membuat ulang akun lama.

## Uji penerimaan (data fiktif)
- Username valid, huruf besar/kecil, password benar: masuk ke akun UID yang sama.
- Username tidak dikenal atau password salah: pesan generik, email tidak muncul.
- Username duplikat (termasuk kapital berbeda): ditolak; pemetaan lama tetap.
- Akun nonaktif, akses aplikasi dicabut, logout, dan URL internal: tetap ditolak sesuai pengamanan v1.0.
- Username diubah: nama lama tidak bisa dipakai untuk login baru; sesi lama tetap tunduk pada aturan sesi sebelumnya.
- Uji login email lama dan pemulihan password.
- Uji admin sendiri dan admin lain, serta tambah akun uji → atur username → login.
- Uji simpan/muat satu data fiktif dari Google Sheets; jangan menghapus data yang sudah ada.
- Periksa kuota dan error 429/1102 Cloudflare/Firebase. Pada 429 tunggu 5 menit; jangan langsung upgrade paket.
- Bila ada error pada username, catat status dan pesan generik. Jangan bagikan password, token, private key, email pengguna tanpa izin, atau data pasien.

## Referensi
- https://firebase.google.com/docs/reference/rest/auth
- https://firebase.google.com/docs/auth/web/password-auth
- https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/
- https://developers.cloudflare.com/fundamentals/reference/http-headers/
