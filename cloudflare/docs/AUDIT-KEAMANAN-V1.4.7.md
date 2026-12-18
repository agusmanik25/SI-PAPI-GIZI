# Audit 6 — Keamanan, autentikasi, sesi dan hak akses SI-PAPI GIZI v1.4.7
Tanggal audit: 18 Desember 2026 (WITA). Lingkungan pengembangan lokal. Tidak ada akses akun atau data pasien produksi, perubahan konfigurasi produksi, commit/push ataupun deployment.

## Ringkasan temuan dan perbaikan

| Temuan | Perbaikan |
| --- | --- |
| Masa cookie pendek dan batas 7 hari sudah ada pada v1.4.5, tetapi mode ingat perangkat diterima kembali dari browser ketika token diperbarui. | Kebijakan sesi per UID dan waktu autentikasi Firebase disimpan di Durable Object privat yang telah tersedia. Mode awal tidak berubah saat renew. Batas absolut pribadi 7 hari, bersama 8 jam. |
| Logout sebelumnya menghapus cookie browser saja; cookie yang tersalin masih dapat berlaku sementara. | Logout dengan bukti Firebase atau cookie tervalidasi menandai event autentikasi dicabut di server; setiap permintaan terlindungi mengecek penanda. Renew event yang dicabut ditolak. Token/password tidak disimpan pada DO kebijakan. |
| Tab dengan akun lain dapat mencoba renew yang mengganti cookie bersama. | Background renew tidak mengganti sesi aktif UID/event berbeda. Pergantian eksplisit hanya dari login baru yang masih segar. Logout dari tab lama tidak menghapus sesi aktif berbeda. |
| Pemeriksaan sesi pada modul Instalasi hanya memastikan akun aktif, sementara dua modul legacy mempunyai polling terpisah. | Satu guard bersama, periksa hak halaman dan versi hak/readonly setiap verifikasi; cabut akses -> kembali portal, perubahan hak -> muat ulang, gagal verifikasi -> tutup tampilan sensitif sementara. Tidak mengulang request tulis otomatis. |
| Pengelolaan pengguna melalui Firebase client dapat memanggil Firestore tanpa memeriksa sesi Worker terlebih dahulu. | Portal memeriksa sesi server sebelum membaca daftar atau melakukan aksi admin; aturan Firestore yang diusulkan juga membatasi auth_time sampai 7 hari. Akun sendiri tidak dapat mengubah role/akses/profil, hapus tetap ditolak. |
| Validasi nilai read-only yang rusak dapat berperilaku seolah akses tulis tersedia. | Flag read-only yang hadir tetapi bukan boolean false diperlakukan baca-saja. Semua gate RPC memakai boolean eksplisit. |
| Sebagian POST hanya memeriksa Origin. | Seluruh POST JSON turut memeriksa Sec-Fetch-Site ketika browser menyediakannya; Origin, Content-Type, batas body dan whitelist tetap. |
| Contoh konfigurasi lokal belum menyebut secret cookie V2. | Tambahkan nama SESSION_SECRET_V2 di contoh; pertahankan SESSION_SECRET untuk throttle username dan tidak merotasi/menyalin secret. |

## Kebijakan sesi
- Login username/password dan Google menggunakan Firebase Auth yang sama dan profil aktif milik UID terverifikasi. Firebase SDK memakai browserLocalPersistence hanya bila pilihan Ingat saya diaktifkan; selain itu browserSessionPersistence. Profil dan login lama tidak dimigrasikan.
- Cookie __Host-sipapi ditandatangani HMAC dengan SESSION_SECRET_V2, Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain. Umur cookie maksimal 30 menit dan tidak melebihi exp token maupun tenggat absolut; token dari Firebase harus segar saat menerbitkan cookie. Refresh tidak mengatur ulang auth_time. Cookie mode bersama tidak diberi Max-Age.
- Event autentikasi baru harus terdaftar dalam 5 menit dari autentikasi. Cookie sebelum patch yang tidak mempunyai catatan kebijakan akan ditolak, sehingga pengguna mungkin harus login ulang satu kali saat penerapan. Tidak menghapus akun, username, atau data. Tombstone pencabutan dipertahankan sampai 7 hari dari auth_time. Login baru memiliki event baru; event yang kebetulan sama UID dan auth_time (detik) memiliki kebijakan yang sama.
- Setiap request Worker terlindungi mengecek Firebase lookup, status disabled/validSince bila dikembalikan, profil Firestore, dan policy DO. DO gagal -> 503, tidak fallback ke sesi tanpa verifikasi. Tidak memerlukan binding/migrasi baru; memakai kelas SQLite SheetsDatabase yang ada dengan namespace nama object khusus. Tambahan lookup DO per akses: pantau kuota Workers/DO dan Firestore Spark. Tidak menjanjikan biaya nol untuk seluruh volume.
- Setelah logout terkonfirmasi, SDK signOut mengakhiri persistensi lokal. Tidak sama dengan mencabut seluruh refresh token Firebase atau semua perangkat. Aksi tulis yang sudah diterima sebelum perubahan izin/logout mungkin telah berlangsung; tidak dapat dibatalkan otomatis. Browser guard memeriksa tiap 60 detik ketika aktif dan saat kembali ke tab; server memeriksa setiap request.

## Matriks hak akses
| Modul/halaman | Syarat |
| --- | --- |
| Portal | Halaman login publik; dashboard setelah profil aktif dan sesi terverifikasi |
| Dashboard Instalasi | Minimal satu akses modul |
| NCP Care Pro | accessNcp === true |
| Neonatus & Balita | accessApp2 === true; readOnlyApp2 menolak savePatient dan reset lock |
| Asuhan Gizi Dewasa | accessAsuhan === true; readOnlyAsuhan menolak simpan asesmen/draf dan perubahan master |
| Kalkulator antropometri | accessAsuhan === true; simulasi dan klinis tetap dipisah |
| Manajemen antropometri | Admin aktif + accessAsuhan; readOnlyAsuhan menolak tulis/publish/deactivate |
| Pencatatan dan grafik suhu | accessSuhu === true; readOnlySuhu menolak pencatatan dan konfigurasi |
| Master/administrasi Instalasi | Admin aktif + hak modul terkait; hak tidak diwariskan dari role admin saja |
| Manajemen pengguna, registry username, riwayat login | Admin aktif, profil dan sesi terverifikasi |
| File HTML privat, jalur DO privat, endpoint tidak terdaftar | Tidak ada route publik; gagal tertutup |
Hak akses bersifat per modul, bukan per pasien/ruangan. NCP Care Pro tidak menulis ke database pasien. Semua identitas penulis tetap dari server/registry, bukan dari request pasien.

## Pengujian
263 tes lulus, 0 gagal (251 regresi + 12 tes audit 6). Menggunakan mock Firebase, DO, DOM, Sheets. Tambahan: tepat 7 hari/8 jam, refresh tidak memperpanjang, pergantian mode, tombstone, reset alarm, cookie lama, logout replay, logout dengan cookie hilang/token valid, fallback cookie tervalidasi, UID/event silang, backend tidak tersedia, seluruh scope halaman, matriks tulis read-only, guard saat gagal koneksi, dan POST lintas situs. Sintaks module portal dan iframe juga dicek dengan Node. Tidak ditemukan file bernama .dev.vars/.env/.env.local/service-account.json/credentials.json pada direktori proyek lokal; ini bukan pemindaian lengkap riwayat Git/secret. Uji otomatis lama memakai controller mock eksplisit; tes baru menjalankan controller nyata dengan storage/layanan simulasi.

## Keterbatasan dan kriteria sebelum deployment
1. Firestore rules lokal belum dipasang maupun diuji lewat emulator/console. Uji auth_time, profil sendiri, admin list/update, nonadmin dan expired token di proyek uji. Publish rules yang sesuai ketika merilis. Rule auth_time adalah batas 7 hari pada akses langsung Firestore; mode 8 jam dan pencabutan event DO berlaku pada Worker/portal. API Firestore langsung masih mengikuti Firebase Rules/token, bukan DO. Untuk token Firebase dicuri atau perangkat hilang, administrator perlu menonaktifkan akun/menarik hak dan mencabut sesi Firebase melalui prosedur Firebase; jangan menyamakan signOut biasa dengan revoke seluruh refresh token.
2. Di Chrome/ponsel/profil browser uji pribadi: username dan Google, buka tab baru, pindah tab, tutup/buka browser, renew setelah cookie kedaluwarsa, cek mode bersama, reautentikasi, logout lintas tab, hak dicabut saat halaman terbuka, putus jaringan, uji akun tanpa hak. Gunakan data fiktif. Tidak dapat menyatakan end-to-end Google/persistensi produksi lulus hanya dari mock.
3. Portal dan dua HTML legacy masih mengizinkan inline script sesuai CSP yang sudah ada untuk event handler dan Firebase. Instalasi menggunakan nonce. Migrasi event handler legacy ke CSP nonce-only dan review XSS komprehensif disarankan sebelum dipakai di luar lingkungan uji. Tidak mengklaim aplikasi bebas celah.
4. Konfirmasi Cloudflare Secrets, IAM service account, sharing spreadsheet, Rules yang sedang aktif, Firebase Authorized domains dan provider Google, kebijakan password/email enumeration protection, backup, biaya dan kuota secara langsung oleh admin. Tidak membaca secret produksi, menjalankan pemindaian jaringan, menjalankan npm audit online atau melakukan penetration test. Firebase Spark dan konfigurasi Cloudflare tetap.
5. Google/username login dan perubahan peran/aturan perlu smoke test produksi terkontrol setelah rilis; jangan memulai deployment sebelum paket revisi terpadu siap. Tidak mengubah rumus klinis, skema spreadsheet, nilai atau catatan lama.

## Rujukan resmi yang ditinjau
- Firebase Authentication State Persistence: https://firebase.google.com/docs/auth/web/auth-state-persistence
- Firebase Manage User Sessions: https://firebase.google.com/docs/auth/admin/manage-sessions
- Firestore Fix insecure rules: https://firebase.google.com/docs/firestore/security/insecure-rules
- Firebase Rules Timestamp.toMillis(): https://firebase.google.com/docs/reference/rules/rules.Timestamp_
- Cloudflare Durable Objects Alarms: https://developers.cloudflare.com/durable-objects/api/alarms/
- Cloudflare Durable Objects Pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
