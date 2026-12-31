# Pengujian Cloudflare — data fiktif saja

## Sebelum deploy
- Repo PRIVATE, folder cloudflare saja ditambahkan. Tidak ada credential JSON.
- npm test lulus & npm run dry-run lulus. Periksa wrangler.jsonc:
  assets.run_worker_first true; html_handling none; not_found_handling none;
  preview_urls false; APP_ORIGIN tepat; Durable Object SQLite.
- Sheet test Restricted dan Editor hanya pihak berwenang serta akun Sheets.
- Firebase Spark yang sudah ada, tidak perlu deploy Firestore Rules.
- Ketiga secret tersedia di Cloudflare Dashboard, bukan file Git.

## Pengujian akses
Gunakan domain Worker yang BENAR, tidak menggunakan domain Firebase lama.
1. Jendela private tanpa login:
   / -> portal login; /apps/ncp dan /apps/status-gizi -> HTTP 303 ke /;
   /api/check/status-gizi -> 401; /private/ncp.html dan /private/status-gizi.html
   -> 404. Uji juga /apps/ncp/index.html, /private/ncp, encoded slash,
   parameter query, dan HEAD. Tidak boleh keluar isi file aplikasi.
2. Login admin dengan kedua izin: kedua tombol berfungsi serta dashboard
   admin tersedia. Uji desktop/mobile, perhitungan dan grafik yang sudah ada.
3. Login user NCP-only: app2 ditolak, API app2 403; user App2-only: NCP
   ditolak. Admin tanpa izin app pun ditolak, tidak ada bypass admin.
4. Cabut hak pengguna dari akun admin lain, uji direct link/halaman yang
   sudah terbuka. Permintaan berikutnya ditolak, polling 30 detik ketika
   halaman terlihat. Uji cabut profil dan disable di Firebase Authentication.
5. Logout, lalu buka URL aplikasi langsung: kembali portal. Uji Back;
   browser yang mengembalikan halaman cached harus memuat ulang.
6. Biarkan sesi lebih dari 30 menit, uji expiry. Keluar dan login kembali.
7. API via DevTools pada akun terautentikasi dengan izin app2:

    fetch('/api/pasien',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'ping',args:[]})}).then(r=>r.json()).then(console.log)

   Hasil hanya nama sheet uji dan versi. Tanpa sesi: 401; tanpa izin: 403.
   Jangan menempel token, data pasien atau isi secret di log.

## Pengujian data fiktif
1. RM TEST-001 bayi A, nama Bayi Fiktif A, gunakan tanggal uji valid.
   Tambah pengukuran fiktif dan klik Simpan ke spreadsheet. Periksa tab.
2. Muat ulang pasien; coba edit nama/ukuran dan simpan.
3. Buat bayi B dengan RM sama; A/B tidak boleh saling menimpa.
4. Buka record A dari dua sesi sah. Setelah sesi 1 menyimpan, sesi 2
   harus mendapat konflik versi. Muat ulang sebelum mengulang.
5. Hapus pengukuran, save manual. Hanya data yang cocok berubah.
6. Masukkan nama fiktif =1+1, pastikan tersimpan literal bukan formula.
7. Periksa browser storage: tidak ada glog atau data Fenton pasien.
8. Verifikasi spreadsheet tidak bisa dibuka oleh akun yang tidak punya share.
9. Monitor Workers / DO / Firestore usage. Uji volume kecil dahulu.

## Pemulihan lock (hanya jika ditahan karena hasil tulis tidak pasti)
Jangan hapus lock atau mencoba ulang secara buta. Admin aktif harus punya
accessApp2 true. Backend hanya membuka lock yang lebih tua dari 15 menit,
dengan ID yang tepat dan konfirmasi. Sebelum membuka:
- hentikan akses penulis dan pastikan tidak ada request aktif,
- periksa sheet uji, backup, log dan apakah operasi batch sudah terjadi.
- jangan melakukannya pada produksi tanpa prosedur pemulihan instansi.
Status lock (DevTools Console dari origin yang benar, akun admin sah):

    fetch('/api/admin/lock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'status'})}).then(r=>r.json()).then(console.log)

Jika result berisi id dan startedAt, sesudah review manual dan >=15 menit:

    fetch('/api/admin/lock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'clear',id:'ID_LOCK_DARI_STATUS',confirmation:'SAYA SUDAH MEMERIKSA SPREADSHEET'})}).then(r=>r.json()).then(console.log)

Jangan menghapus Durable Object namespace untuk mengatasi lock. Setelah
clear, reload pasien dan verifikasi versi; tidak ada rollback otomatis.

## Hasil validasi lokal paket
16 unit tests mencakup REST lookup mock, profil nonaktif, token kedaluwarsa/
revoked, HMAC cookie, routes private, CSRF, izin aplikasi, lock, OAuth JWT
signed dengan kunci fiktif, schema Sheets, konflik, penulisan literal dan
hasil write tidak pasti. Unit test menggunakan Node.js 24; paket menetapkan
Node >=22. Wrangler dry-run memvalidasi bundle dan binding, bukan deployment.
npm audit saat pembuatan paket: 0 advisory terlapor (bukan jaminan aman).
Wrangler dev lokal tidak dapat membuka runtime di lingkungan pembuat karena
kesalahan interface jaringan; uji runtime penuh belum selesai.
Firebase/Sheets cloud aktual, browser live, kuota Free di beban nyata,
dan review keamanan independen belum dilakukan.
