# SI-PAPI GIZI v1.4.4 — Kalkulator semua metode

Patch dari v1.4.3 (commit GitHub 84ed5dc). Tidak ada migrasi, perubahan kredensial, impor ulang, perubahan referensi/rumus, atau perubahan status metode.

## Fitur
- Semua metode yang terdaftar dengan definisi valid (termasuk draf, sumber belum lengkap, nonaktif, dan khusus simulasi) dapat dicoba lewat **Simulasi — semua metode**. Masukan manual fiktif menjadi pilihan awal pada mode tersebut. Metode tidak perlu memiliki kasus uji tersimpan agar dapat dicoba.
- Formulir mengikuti pengukuran yang didefinisikan, beserta satuan, batas, daftar pilihan, dan persyaratan. Permintaan hanya menerima ID, versi terkini, input sesuai definisi, konfirmasi sintetis. Input tak sesuai, aturan cakupan, kegagalan matematika dan referensi yang tidak tersedia tetap ditolak. Tidak ada ekstrapolasi, rumus atau angka baru.
- Kasus uji tersimpan dan pembanding harapan tetap tersedia. Hasil manual tidak diberi status lulus/validasi. Hasil lama dihapus saat pengukuran, metode, filter, kasus atau mode berubah.
- Mode klinis tetap mode awal, memakai versi aktif yang memenuhi syarat publikasi. Tidak ada publikasi otomatis. Simulasi manual bukan alat penilaian pasien, tidak dapat dicetak melalui fungsi cetak klinis, tidak menulis audit/registri/database pasien, dan tidak mengambil isi tab pasien.
- RPC baru runAnthroSimulationInput: hanya pengguna aktif dengan hak Asuhan Gizi, jalur baca-saja, melalui otorisasi/CSRF/session dan pembatasan body yang sama. Server memvalidasi ulang definisi registry; tidak menerima definisi rumus dari pengguna.

## Pengujian lokal
- 100/100 tes otomatis lulus (96 sebelumnya + 4 tes baru).
- Snapshot 30 metode dari lima paket AZURA yang sebelumnya dibuat: 65/65 perhitungan dengan input sintetis manual dibandingkan dengan 65 kasus uji tersimpan; seluruh keluaran numerik dan kategori sama. Snapshot registri identik sebelum/sesudah. Status 4 draf, 18 perlu sumber, 8 khusus simulasi dalam snapshot paket, bukan status produksi.
- Tidak menguji pasien nyata, tidak menyatakan validitas klinis rumus, tidak masuk akun produksi, tidak melakukan deployment.

## Uji setelah deployment
1. Login dengan hak Asuhan Gizi, buka Kalkulator Antropometri, klik Simulasi — semua metode.
2. Gunakan semua filter kosong, pilih metode terdaftar. Isi nilai fiktif dalam batas; konfirmasi sintetis; hitung. Pilih contoh tersimpan dan jalankan juga.
3. Ubah pengukuran, kategori/metode, rentang usia, atau pilihan kasus; pastikan hasil lama hilang. Uji nilai di luar batas, pilihan tidak sah, dan kondisi tanpa baris referensi: tidak boleh keluar hasil seolah berhasil.
4. Uji Mode klinis: hanya versi aktif yang memenuhi syarat; simulasi tidak mengubah versi aktif. IMT dasar dan modul yang sudah ada tidak berubah.
