# Pencatat Asuhan Gizi Dewasa dari akun login — Revisi v1.4.7
- Nama petugas/nutrisionis ditampilkan sebagai kolom baca-saja; nama berasal dari profil
  Firebase yang sudah diverifikasi Worker, bukan dari input formulir.
- Backend memvalidasi nama akun dan menyimpan ke kolom T/NUTRISIONIS pada Input_Dewasa.
  Nama dari payload lama diabaikan demi kompatibilitas. Izin Asuhan, larangan read-only,
  private write lock dan audit actor tetap berlaku. Tidak perlu master Nama_Nutrisionis
  untuk referensi reguler atau menyimpan asesmen. Master administratif lama tidak dihapus.
- Riwayat lama dan filter nama tetap dipertahankan, tanpa migrasi. Draf lama dapat dimuat,
  tetapi isian nama lama diabaikan pada form. Tombol bersihkan mempertahankan nama akun.
- Rumus, validasi, data dan kapasitas kolom klinis tidak diubah.

## Hitung & Simpan (fungsi yang sudah ada)
- Umur tahun lengkap dari tanggal lahir dan tanggal asesmen.
- IMT dari BB/TB, kategori IMT dewasa Kemenkes 2014, estimasi BBI Broca modifikasi.
- Estimasi REE/BMR Mifflin-St Jeor atau Harris-Benedict revisi; total energi dari
  BMR, faktor aktivitas dan faktor stres; simulasi lama makronutrien dan cairan.
- PERKENI lama tetap dinonaktifkan karena koreksi pedoman belum lengkap.
- Hasil bukan preskripsi individual. Status biokimia dibandingkan dengan rujukan
  yang diisi petugas; fisik klinis, diagnosis PES dan diet merupakan isian, bukan
  diagnosis/preskripsi otomatis.
- Google Sheets tetap 20 kolom: identitas, tanggal, BB, TB, IMT, BBI, kategori,
  metode BMR, faktor stres, biokimia, fisik klinis, diagnosis, diet, nutrisionis.
  Angka REE/BMR, total energi, makro, cairan serta faktor aktivitas hanya di hasil
  sesi saat ini dan cetak; tidak disimpan sebagai kolom riwayat.
- Tidak ada perubahan rumus atau standar klinis pada patch ini.

## Verifikasi
310 pengujian otomatis, termasuk akun palsu pada payload, nama akun hilang,
string literal, penolakan read-only, Worker dan private lock, riwayat lama,
draft dan reset. Uji visual/produksi belum dilakukan.
