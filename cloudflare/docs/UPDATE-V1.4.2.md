# SI-PAPI GIZI v1.4.2 — Kategorisasi Antropometri

Pembaruan inkremental dari v1.4.1 (commit 3390eff). Tidak ada migrasi database, impor ulang metode, perubahan konfigurasi Firebase/Cloudflare atau penghapusan data.

## Menu utama
Portal SI-PAPI GIZI setelah login dan dashboard Instalasi Gizi menyediakan akses langsung ke:
- Perhitungan IMT (termasuk IMT numerik dasar tanpa klasifikasi).
- Estimasi berat badan.
- Estimasi tinggi badan (termasuk panjang badan tirah baring).
- Penilaian status gizi (termasuk rasio BBR dan LiLA; bukan berarti semua rasio sudah memiliki klasifikasi klinis).

Portal hanya menampilkan pintasan untuk profil aktif dengan accessAsuhan=true setelah verifikasi server. Pintasan memakai pemeriksaan sesi yang sama seperti modul lama; akses langsung melalui URL tetap diverifikasi Worker. Menu aplikasi tidak ditampilkan di halaman login. Kategori tambahan dapat diakses melalui Semua metode.

## Halaman Antropometri
- Pintasan membuka Mode klinis dengan kategori sesuai pilihan. Pemilihan kategori dipertahankan saat berpindah dari klinis ke simulasi. Bila kategori tidak memiliki metode terpublikasi, pilih Mode simulasi untuk melihat draf.
- Metode dikelompokkan dalam daftar pilihan sesuai kategori. Filter kategori, kelompok pasien, pencarian nama/ID, opsi jenis kelamin, dan status (Mode simulasi) dapat dikombinasikan.
- Filter jenis kelamin membaca opsi eksplisit yang didefinisikan. Tidak dinyatakan bukan berarti metode berlaku untuk semua jenis kelamin. Baca cakupan, persyaratan dan keterbatasan masing-masing.
- IMT numerik lokal tetap tersedia dalam Mode klinis ketika memilih Semua kategori atau Perhitungan IMT. Kategori lain menyembunyikan form IMT dasar untuk mengurangi kebingungan.

## Admin
- Editor metode menambahkan kolom Kategori perhitungan yang dapat dipilih atau diketik sendiri. Nilai kategori kustom (maksimal 60 karakter) tersimpan bersama definisi metode dalam versi draf baru. Tidak ada pengubahan atau publikasi versi sebelumnya; jika hanya ingin mengubah kategori versi aktif, tetap mengikuti alur review dan publikasi.
- Kategori kosong diturunkan otomatis dari ID hasil rumus yang dikenal: imt/bmi, bb_estimasi, tb_estimasi/pb_rebah, bbr/persen_lila atau rasio dengan label LiLA. Metode yang tidak teridentifikasi atau memiliki beberapa tujuan yang dikenali masuk Lainnya. Admin dapat menentukan kategorinya langsung dalam editor.
- Pada impor JSON, definition.category bersifat opsional. Paket lama tetap kompatibel. Pengelola dapat menambah kategori per metode tanpa GitHub. Tidak ada master kategori global; nama kategori yang digunakan pada versi metode menjadi pilihan filter.
- Status validasi tidak dipengaruhi oleh kategori. Semua pagar klinis v1.4.1 tetap berlaku, termasuk larangan publikasi metode simulasi, sumber belum lengkap, uji gagal, dan syarat verifikasi admin.

## Hasil pengujian
- npm test: 93/93 lulus (87 uji lama + 6 uji tambahan).
- Uji ulang kelima paket AZURA pada registri lokal: 30 metode, 1 IMT, 8 estimasi BB, 19 estimasi TB/panjang badan, 2 penilaian status gizi. Seluruh 65 kasus sintetis lulus aritmetika; kategori tidak mengubah hasil perhitungan atau status validasi. Data registri uji tetap identik.
- Pemeriksaan render, syntax, filter UI melalui VM, navigasi pintasan serta otorisasi URL dilakukan secara lokal. Tidak melakukan tes browser produksi, tidak mengakses spreadsheet nyata, tidak memublikasikan metode atau mendeploy.
- Pengujian aritmetika bukan validasi klinis. Gunakan data sintetis untuk pemeriksaan produksi sebelum penggunaan layanan.

## Verifikasi setelah deploy
1. Login dengan akun Asuhan Gizi. Portal menampilkan empat pintasan kategori dan tombol Semua metode; akun tanpa Asuhan tidak melihat bagian tersebut.
2. Pilih tiap pintasan; kategori harus sesuai. Buka Mode simulasi, pastikan hitungan kategori sesuai registri aktual. Pilih Semua kategori dan semua filter untuk melihat 30 metode jika semua paket telah diimpor lengkap.
3. Coba filter jenis kelamin, kelompok pasien, status dan nama. Uji data sintetis; pastikan mode klinis tetap membatasi metode aktif.
4. Admin membuka metode yang ada dan melihat kategori otomatis, atau membuat draf baru untuk mengubah kategori. Tidak perlu mengubah kategori metode lama atau mengimpor ulang paket.
5. Periksa fitur lama dan pastikan koneksi database normal.
