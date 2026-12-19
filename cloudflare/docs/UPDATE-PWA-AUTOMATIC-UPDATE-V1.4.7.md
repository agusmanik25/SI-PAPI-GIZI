# SI-PAPI GIZI 1.4.7 — PWA dan automatic update (beta)

Patch kumulatif dari Meal Plan Hybrid IndexedDB. Tidak memerlukan migrasi database tambahan. Tidak mengubah spreadsheet, Firebase, D1, perhitungan/validasi klinis, audit, otorisasi atau data lama. Kode PWA hanya menambah presentasi, build dan rute publik berizin sempit. Seluruh perubahan sebelumnya tetap ada.

## Instalasi pengguna
- Buka URL HTTPS SI-PAPI GIZI yang resmi, bukan file index.html lokal.
- Chrome/Edge/Android: tombol **Instal aplikasi** di portal memanggil prompt native jika tersedia; jika tidak, ikuti menu browser. Safari iPhone/iPad: Bagikan → Tambahkan ke Layar Utama (tergantung versi/kebijakan perangkat).
- Manifest: id dan start URL /, scope /, standalone, ikon PNG 192/512 dan maskable. PWA tidak memerlukan toko aplikasi. Browser/perangkat dapat menolak instalasi; portal biasa tetap berfungsi.
- Aplikasi tetap memerlukan sesi dan internet. Status Online/Offline berasal dari navigator.onLine, bukan indikator kesehatan Firebase/D1/Sheets. Tidak menyediakan transaksi klinis offline.

## Arsitektur, cache dan keamanan
- Manifest, tiga ikon dan halaman offline generik merupakan satu-satunya isi Cache Storage bernama sipapi-pwa-public-v1-<release>. Daftar lima aset dikunci di build dan setiap bytes SHA-256 dipastikan sesuai saat instalasi, saat dibaca dan ketika cache diganti. Unduhan aset memakai credentials: omit, no-store dan redirect: error. Cache yang rusak diambil ulang; gagal integritas tidak digunakan.
- Worker /service-worker.js dan lima rute publik /pwa/* diizinkan eksplisit; bukan fallback bebas ke ASSETS. Akses /private/* tetap ditolak. Semua respons tetap memiliki no-store dan header keamanan. CSP rute halaman menambah worker-src/manifest-src self saja; skrip UI dimasukkan inline dengan nonce yang sudah ada di Instalasi. Tidak menambah script origin atau unsafe-eval. Endpoint refresh sesi /session-renew tidak dimodifikasi.
- Tidak ada cache portal HTML asli, halaman klinis, API, token, cookies, data pasien, rencana, harga, ACL, POST/RPC atau aset katalog terlindungi. Tidak menyimpan data klinis/antrean offline, tidak ada Background Sync untuk penyimpanan. Semua GET/POST privat diteruskan normal ke jaringan tanpa intersepsi SW. Untuk navigasi / atau /index.html tanpa query, jaringan tetap prioritas; hanya jika fetch gagal (bukan 401/403/503), halaman offline generik boleh ditampilkan. Jangan mengartikan layar offline sebagai izin akses.
- IndexedDB Hybrid Meal Plan terpisah, persis seperti patch sebelumnya. Katalog referensi tetap diatur server sesuai izin dan revisi.
- Browser yang dikompromikan atau XSS origin dapat mengganggu data di memori; hash aset bukan tanda tangan digital independen. Aset publik bukan data rahasia. Logout tidak bergantung pada PWA; sesi/otorisasi tetap diperiksa server.

## Automatic update
1. Pipeline npm run build:instalasi kemudian npm run build:pwa menghasilkan assets/service-worker.js. ID rilis deterministik berdasarkan SHA-256 source runtime, aset, web, script build dan package metadata. Major/minor tetap 1.4.7; ID berubah pada perubahan sumber. SHA mendeteksi perubahan, bukan pengganti review kode. Jangan deploy melalui wrangler langsung tanpa build. npm test, deploy, dry-run, dev sudah menjalankan keduanya.
2. PWA memeriksa SW baru saat registrasi, tiap 5 menit saat tab terlihat, saat focus/visible (throttle 30s), saat koneksi kembali. Browser juga punya siklus update sendiri; waktunya tidak dijamin dan tergantung OS/browser/online/tab aktif. updateViaCache:none digunakan agar pengecekan script tidak memakai HTTP cache.
3. SW mengunduh hanya lima aset publik dan memeriksa hash. Bila unduhan gagal, instalasi baru gagal dan release lama tetap tersedia. Tidak ada cache lama halaman klinis untuk diaktifkan (halaman asli selalu dari server).
4. Release baru menunggu sampai jendela yang dikontrol release lama ditutup, atau pengguna klik **Aktifkan pembaruan** di portal dan mengonfirmasi. Tombol tidak tersedia pada halaman privat. Aktivasi membersihkan hanya cache PWA lama. Tidak memuat ulang tab mana pun. Halaman klinis mendapat status agar simpan dulu lalu kembali ke portal. Portal menyediakan tombol **Muat ulang portal** terpisah dengan konfirmasi. Server deployment dapat mengubah backend saat tab lama masih terbuka, sama seperti sebelumnya; lakukan perubahan backend kompatibel dan jadwalkan deployment agar petugas tidak terganggu.
5. Tidak ada penyegaran paksa, otomatis menyimpan form, serialisasi isi form, pencegahan submit, penghapusan IndexedDB atau penundaan operasi klinis oleh Service Worker. Saat semua tab lama ditutup, release siap digunakan otomatis berikutnya.

## Rollback / penonaktifan
- Deploy ulang commit staging yang sudah disetujui menggunakan prosedur Git/Cloudflare; jalankan build PWA pada versi yang memiliki PWA. Versi SW dikenali berdasarkan perubahan bytes; jangan mengandalkan nomor versi saja.
- Sakelar Worker opsional PWA_ENABLED=false: halaman tidak menyisipkan kontrol instalasi, rute aset PWA ditolak, /service-worker.js menyajikan retirement SW (aktivasi, hapus hanya cache prefix PWA, unregister tanpa reload). Browser yang masih offline belum menerima retirement. Pada kasus darurat dapat hapus manual registration dan cache PWA melalui DevTools; jangan hapus IndexedDB, Firebase storage, data origin lainnya, spreadsheet atau database. Uninstall shortcut PWA dari OS bila diperlukan. Sebelum rollback ke kode pra-PWA, nonaktifkan dan verifikasi retirement di staging agar klien yang masih online memperoleh clean-up. Klien lama yang belum memperoleh retirement tetap tidak pernah meng-cache data klinis.
- Flag ini tidak mengubah flag MEALPLAN_BETA, binding, IAM, aturan Firestore atau perizinan pengguna. Gunakan variabel Worker biasa; tidak memerlukan secret baru.

## Uji staging wajib
- Jalankan npm ci, npm test, npm run dry-run; cek diff source dan artefak build sebelum commit. Pastikan host HTTPS asli, Worker-first assets seperti sebelumnya, tidak ada rute private yang langsung tersedia.
- Uji instal Chrome/Edge desktop dan Android/iOS yang digunakan. DevTools > Application: manifest, scope, registration, versi SW dan hanya lima cache publik. Login akun aktif/keluar, akun tanpa izin, admin, cabut izin, token kedaluwarsa dan akses langsung private; semua perilaku harus sama. Periksa response CSP nonce, cache no-store, origin dan route map.
- Uji dua tab, salah satu mengedit form dummy staging yang belum disimpan. Ubah kode nonklinis staging, build/deploy; cek ID berubah, SW waiting, notifikasi; klik aktivasi dari portal. Tab klinis tidak reload dan input dummy tidak hilang. Uji simpan secara normal setelah verifikasi kompatibilitas; tutup/buka tab normal. Uji logout dan akun berbeda. Jangan gunakan data pasien nyata.
- Simulasikan offline pada portal; hanya halaman offline generik, tidak memulihkan dashboard pasien. Uji private GET/POST offline: tidak ada transaksi antrean atau respons lama, kembali online sesuai perilaku aplikasi awal. Uji hash mismatch/kuota/cache dibersihkan. Uji PWA_ENABLED=false dan rollback.
- Tes Node saat paket dibuat mencakup simulasi SW, cache, fetch, client DOM, nonce, route/ACL, update manual, pembaruan tanpa reload dan regresi lama. Binary browser nyata dan staging remote tidak tersedia dalam pengerjaan ini; belum menguji prompt instalasi browser nyata, multi-tab browser nyata, iOS, atau deployment. Lakukan uji di atas sebelum produksi.

## Referensi teknis
- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, ServiceWorkerRegistration.update(): https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update
- MDN, ServiceWorkerRegistration.updateViaCache: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/updateViaCache
- MDN, ServiceWorkerGlobalScope.skipWaiting(): https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/skipWaiting
