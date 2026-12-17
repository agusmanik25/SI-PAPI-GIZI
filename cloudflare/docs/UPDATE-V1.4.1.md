# SI-PAPI GIZI v1.4.1 — Mode Antropometri & Status Gizi

Pembaruan inkremental dari v1.4.0 (commit bf235ec). Tidak ada migrasi database, impor ulang paket, perubahan konfigurasi Firebase/Cloudflare, atau penghapusan data. Registri yang sudah ada (SI_PAPI_ANTRO_METODE) digunakan secara langsung.

## Pengguna
Buka Portal SI-PAPI → Antropometri & Status Gizi. Pilih salah satu mode:
- **Mode klinis (bawaan)**: hanya versi yang berstatus aktif dalam registri, bebas penanda blokir publikasi, memiliki dua kasus uji berbeda atau lebih, dan lulus semua kasus uji tersimpan. Masukkan pengukuran aktual hanya bila metode sesuai populasi dan SOP institusi. Cetak hasil versi aktif seperti v1.4.0. IMT numerik dasar tetap tersedia.
- **Mode simulasi**: semua metode terdaftar, versi terbaru masing-masing, termasuk draf, metode nonaktif, dan khusus simulasi. Cari nama/ID atau filter kelompok/status. Pilih nomor kasus uji sintetis yang sudah tersimpan, lalu Jalankan simulasi. Lihat masukan uji, hasil, harapan, toleransi dan status kecocokan. Tidak menerima data pasien bebas; tidak menyimpan hasil, tidak menyediakan cetak/ekspor, dan tampilan simulasi disembunyikan saat pencetakan. Hasil uji aritmetika bukan bukti validitas klinis.
- Status versi terbaru dibedakan dari versi aktif klinis. Bila v1 aktif tetapi v2 draf, klinis tetap menggunakan v1; simulasi menggunakan v2. Apabila versi berubah, muat ulang.
- Metode tanpa kasus uji tetap muncul, tetapi tombol simulasi tidak aktif hingga administrator menambahkan kasus.

## Administrator
Simpan rumus baru/ubah metode melalui Manajemen antropometri. Seluruh kasus uji dan keterangan referensi yang disimpan harus sintetis dan bebas identitas/rekam medis pasien karena dapat ditampilkan ke pengguna berizin Asuhan Gizi melalui simulasi. Editor dan publikasi tetap admin-only.
Publikasi masih memerlukan konfirmasi dan catatan validasi, sumber yang lengkap, minimal dua kasus uji berbeda, serta kelulusan semua uji. Metode dengan tanda [PERLU DILENGKAPI], nama [SIMULASI], opsi Ya - simulasi, atau sumber contoh latihan diblokir dari mode klinis sampai definisi baru benar-benar disahkan. Menghapus penanda saja tidak menggantikan peninjauan sumber, populasi, satuan, batas dan SOP. Tidak ada penerbitan otomatis. Riwayat tetap utuh. Pagar ini juga berlaku terhadap versi aktif lama sehingga publikasi manual yang menyimpang tidak dapat digunakan sebagai kalkulator klinis.

## Pemeriksaan akses
Dua RPC baru, getAnthroSimulationCatalog dan runAnthroSimulationCase, hanya untuk pengguna berizin Asuhan Gizi (termasuk admin berizin). Keduanya baca-saja, mengambil registri antropometri, tidak mengambil tab pasien/audit dan tidak menggunakan jalur Durable Object untuk tulis. RPC kasus hanya menerima methodId, version, caseIndex. Tidak mengirim seluruh definisi, rumus, tabel, riwayat penulis atau nama kasus uji. Login, otorisasi Firebase, CSRF, sesi, izin modul, pembatasan payload, audit publikasi dan konfigurasi tetap dipertahankan.

## Hasil uji lokal
- npm test: 87/87 lulus (82 uji v1.4.0 + 5 uji tambahan).
- Simulasi registri dari kelima paket AZURA dan paket awal: 30 metode unik; 65/65 kasus aritmetika sesuai nilai harapan. Berdasarkan paket yang diimpor: 4 draf, 18 sumber perlu dilengkapi, 8 khusus simulasi. Nol versi aktif karena snapshot pengujian berisi draf saja; kondisi aktual pada database produksi dapat berbeda.
- Seluruh 26 metode berpenanda review diblokir dari publikasi pada snapshot uji. Data registri uji tidak berubah.
- Tidak mengakses basis data nyata, tidak menguji langsung pada pasien, tidak mengklaim validitas rumus klinis, tidak mendeploy ke Cloudflare. Uji UI mencakup syntax script, render template dan pemisahan mode; uji interaksi browser produksi dilakukan oleh administrator setelah deployment.

## Pemeriksaan setelah deploy
1. Gunakan akun Asuhan Gizi dan data sintetis. Mode simulasi harus menampilkan 30 metode bila kelima paket sudah lengkap di database. Coba beberapa kasus, filter dan pencarian.
2. Mode klinis hanya menampilkan versi aktif yang memenuhi syarat. Jika kosong, itu hasil normal apabila belum ada versi terpublikasi. Publikasikan metode satu per satu setelah diverifikasi oleh penanggung jawab klinis.
3. Periksa IMT dasar, cetak metode klinis yang memang telah disahkan, akses admin, pengguna suhu, dan fitur lama (asuhan dewasa, neonatus/balita, suhu, laporan dan master).
4. Pastikan dashboard koneksi normal. Jika muncul kesalahan, jangan memasukkan pasien nyata; lihat log Cloudflare hanya dengan data nonidentifikasi.
