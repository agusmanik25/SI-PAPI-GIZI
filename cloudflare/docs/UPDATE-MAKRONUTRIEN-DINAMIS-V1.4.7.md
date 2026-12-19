# SI-PAPI GIZI v1.4.7 — Kalkulator makronutrien dinamis
## Ruang lingkup
Asuhan Gizi Dewasa: pratinjau interaktif, simpan asesmen dan estimasi pada satu
operasi, lihat detail riwayat, cetak serta ekspor Excel, dan simpan pengaturan
dalam draf pribadi yang tetap mengikuti kedaluwarsa serta hak akses lama.
Paket juga membawa tabel referensi eNCPT NI/NC/NB/dan lainnya pada NCP Care Pro
dan Asuhan Dewasa, serta pencatat asuhan dari profil akun terverifikasi.
Formula NCP Care Pro, standar IMT, metode BMR dewasa, validasi klinis,
antropometri, pemantauan neonatus/balita, suhu, autentikasi dan Firestore Rules
tidak diganti.

## Cara kerja
- Lengkapi data dasar untuk menghitung REE/BMR dan TDEE yang sudah ada.
- Pilih target dari estimasi atau manual. TDEE asli tetap terlihat dan tersimpan.
- Protein, lemak, karbohidrat dapat diatur dalam gram, kkal, atau persen.
  Faktor konversi aritmetis mengikuti implementasi lama: 4, 9, 4 kkal/g.
  Mengganti satuan menampilkan kuantitas ekuivalen; mengubah target energi
  mempertahankan nilai pada satuan input masing-masing.
- Karbohidrat dapat mengisi sisa energi secara otomatis, atau atur manual.
- Default 15% protein, 25% lemak, sisa 60% karbohidrat hanya mempertahankan
  simulasi sebelumnya, bukan anjuran terapi.
- Total yang kurang/lebih dari target diberi peringatan. Simpan akhir ditolak
  kecuali selisih ≤0,05 kkal DAN ≤0,01% (toleransi pembulatan numerik).
  Draf boleh belum lengkap. Angka negatif, tidak finite, atau format palsu ditolak.
  Batas angka pada kode merupakan batas teknis, bukan batas klinis.
- Server memakai mesin aritmetis yang sama dengan klien, memvalidasi ulang input
  dan menolak penyimpanan bila tidak valid. Hasil dari klien tidak dipercaya.
  Nilai mentah disimpan; pembulatan hanya untuk tampilan/ekspor.

## Penyimpanan kompatibel (Google Sheets)
Tab Input_Dewasa mempertahankan seluruh A:T dan semua data lama.
Pada penyimpanan pertama, kolom U dicadangkan dengan header tepat
SI_PAPI_ESTIMASI_DEWASA_V1. Jika kolom belum ada dan kapasitas hanya 20,
aplikasi memperluas grid satu kolom. Pengisian header U1 hanya jika kolom U
tidak berisi data/formula apa pun (termasuk formula dengan hasil kosong).
Jika U sudah dipakai untuk header atau data lain, aplikasi menolak simpan;
jangan hapus data tersebut, hubungi administrator.
Header baru, append asesmen dan audit mengikuti penguncian dan batch yang
sudah ada; perubahan grid dan header tidak dilakukan pada baca/diagnostik.
Tidak ada backfill atau konversi data historis. Jika U kosong pada rekam lama
atau snapshot tidak sah, riwayat menyatakan estimasi belum tersedia.

U berisi JSON literal berversi: REE/BMR, TDEE, usia, metode, faktor aktivitas/stres,
target, mode, input per makro, gram/kkal/persen, total, selisih, estimasi cairan
dan catatan estimasi. Tidak ada kolom di luar U yang diisi baru. Snapshot
bersama asesmen dapat dilihat melalui "Lihat estimasi", cetak, dan kolom tambahan
pada Excel. Angka lampau tidak dihitung ulang dari pasien saat ini; validasi
konsistensi internal tidak mengganti nilai tersimpan. Estimasi bukan preskripsi;
hasil perlu penilaian klinis. Tidak ada validasi klinis baru atas distribusi.

## Pemeriksaan sebelum rilis
Jalankan npm ci, npm test dan npm run dry-run di cloudflare. Jangan deploy
ke produksi bila ada tes gagal. Gunakan data fiktif di spreadsheet uji,
uji mode terang/gelap, ponsel, input gram/kkal/persen, target manual, auto-karbo,
draf, hak akses read-only, cetak dan Excel. Uji kolom U yang sudah terpakai
tanpa membuat perubahan produksi. Jangan memasukkan data pasien asli pada
uji lokal. Lakukan pemeriksaan klinis sesuai protokol fasilitas.

**Tambahan pada paket Energi Mandiri Terpadu:** referensi header U tetap sama.
Snapshot versi 1 tetap dipakai untuk formula otomatis; versi 2 dipakai untuk
perhitungan mandiri/rumus khusus. Lihat UPDATE-ENERGI-MANDIRI-RUMUS-KHUSUS-V1.4.7.md.
