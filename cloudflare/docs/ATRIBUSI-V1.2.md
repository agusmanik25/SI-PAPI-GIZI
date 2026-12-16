# v1.2 — Identitas pencatat spreadsheet

- Kolom metadata ditambahkan di akhir kedua tab. Pasien: T:W (23 kolom total); Pengukuran: O:R (18 kolom total).
- Urutan: Username input, UID input, Username terakhir mengubah, UID terakhir mengubah.
- Username berasal dari registry privat Cloudflare v1.1 dengan UID sesi Firebase yang diverifikasi server, bukan dari body/form. Pengguna wajib diberi username sebelum save; login email lama tetap dapat digunakan apabila sudah mempunyai username. Jika belum punya, save ditolak dengan pesan untuk menghubungi admin. Tidak ada email/password/token dalam kolom baru.
- Row baru mencatat identitas pembuat dan pengubah awal. Row Pasien yang disimpan ulang mempertahankan pembuat dan mencatat pengubah terakhir (timestamp Terakhir diubah sudah tersedia). Row Pengukuran dicocokkan per tanggal, tidak berdasarkan posisi; row baru memperoleh pembuat baru, row berubah mempertahankan pembuat, row identik tidak diubah. Mengubah tanggal berarti menghapus tanggal lama dan menambah tanggal baru. Perubahan nama pasien/z-score yang ikut tersimpan juga merupakan perubahan row. Penghapusan pengukuran lama masih membersihkan row seperti versi sebelumnya.
- Data lama tidak diisi identitas palsu: pembuat yang tidak terverifikasi tetap kosong, hanya identitas pengubah berikutnya direkam. UID tetap sama meskipun username berganti.
- Tidak ada perubahan Firebase, Secrets, binding, akun, hak akses, maupun fungsi klinis. API Sheets menggunakan batch update seperti sebelumnya, termasuk metadata dalam transaksi yang sama. Riwayat hanya pencatat awal dan terakhir, bukan audit log lengkap/immutable. Sheet Editor bisa mengubah kolom; batasi akses langsung dan lakukan review/backup sesuai kebijakan instansi.
- Seluruh pembacaan/penyimpanan ditolak bila empat header baru belum lengkap agar tidak terjadi salah kolom atau penimpaan. Versi ini sengaja tidak mengubah struktur Sheet secara otomatis.
- Jangan gunakan data pasien asli sebelum audit dan persetujuan instansi. Uji dua akun fiktif, perubahan, data lama, penolakan user tanpa username, akun nonaktif dan akses dicabut.

Referensi: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate
