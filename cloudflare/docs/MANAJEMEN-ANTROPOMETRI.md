# Panduan administrator — Antropometri dan Status Gizi SI-PAPI GIZI v1.4.5

## Akses dan cakupan
Login dengan akun aktif berperan **admin** yang memiliki izin **Asuhan Gizi**. Buka Manajemen Pengguna → Pengaturan Instalasi Gizi → Kelola antropometri. Pengguna dengan akses asuhan dapat mencoba seluruh metode dalam Mode simulasi dan memakai metode yang memenuhi syarat publikasi dalam Mode klinis. Admin suhu saja tidak dapat membuka pengelolaan maupun API ini.

Metode menyimpan master pengukuran, kelompok/cakupan, sumber, tabel referensi, rumus, klasifikasi, dan kasus uji sebagai satu versi yang mandiri. Salin versi sebagai metode baru untuk menggunakan kembali struktur atau referensi. Referensi tidak menjadi tabel global yang dapat berubah dan berdampak pada perhitungan versi lain. Perubahan tidak membutuhkan edit GitHub atau deployment ulang, sepanjang rumus didukung mesin ini. Tidak ada klasifikasi klinis baru bawaan.

## 1. Buat metode
- ID unik, huruf kecil dengan angka/garis bawah, maksimum 40 karakter. Nama, kelompok pasien, cakupan dan keterbatasan wajib.
- Isi pengukuran sesuai buku/protokol. Tipe angka mempunyai satuan serta batas input minimum/maksimum; tipe pilihan memiliki daftar nilai. Semua input yang didefinisikan wajib diisi saat penggunaan. Misalnya bidang usia dalam bulan, jenis kelamin atau kelompok lain dapat didefinisikan sendiri.
- Untuk satu metode, syarat kelayakan digabung AND. Buat metode terpisah untuk populasi atau rumus yang berbeda. Cakupan naratif tidak menggantikan aturan kelayakan yang eksplisit.

## Kategori perhitungan (mulai v1.4.2)
- Pada editor metode, pilih kategori perhitungan yang tersedia atau ketik kategori baru (maks. 60 karakter). Kosongkan untuk pengelompokan otomatis dari ID hasil rumus yang dikenal; metode yang ambigu masuk Lainnya. Perubahan kategori disimpan sebagai bagian dari **draf versi baru**, bukan pengubahan langsung versi aktif. Kategori perhitungan bukan kategori hasil klinis.
- Menu utama portal dan dashboard Instalasi menampilkan pintasan IMT, estimasi berat badan, estimasi tinggi badan dan penilaian status gizi untuk akun yang memiliki izin Asuhan Gizi. Kategori tambahan muncul pada filter di halaman Antropometri.
- Pada halaman Antropometri, pilih kategori, kelompok pasien, jenis kelamin (opsi yang dinyatakan di definisi; tidak menjamin cakupan klinis), nama metode, dan status versi di Mode simulasi. Versi klinis dan draf bisa memiliki kategori berbeda. Data klinis dan simulasi tetap terpisah.
- IMT dasar tanpa klasifikasi tetap tersedia saat semua kategori atau kategori IMT dipilih pada Mode klinis. Jangan menggunakan hasil simulasi untuk pasien.

## Kalkulator sederhana (mulai v1.4.3)
Pilih tujuan perhitungan → jenis kelamin → rentang usia dalam tahun penuh → metode. Pencarian, kelompok pasien, dan status simulasi tersedia dalam filter lanjutan.
- Filter memakai opsi jenis kelamin eksplisit beserta syarat pilihan yang tersimpan, serta irisan batas input umur numerik dalam tahun dan syarat kelayakan umur. Tidak menyimpulkan usia atau jenis kelamin dari nama metode atau tulisan naratif.
- Metode dengan pilihan jenis kelamin yang bertentangan atau rentang usia yang tidak beririsan tidak muncul ketika filter dipilih. Metode yang hanya mencakup sebagian rentang atau belum menyatakan usia/jenis kelamin dikelompokkan di **Periksa cakupan**; tidak otomatis cocok untuk pasien.
- Rentang usia adalah kelompok navigasi, bukan kategori atau ambang klinis. Isi usia aktual dalam kolom metode jika dibutuhkan, jangan menghitung ulang usia dengan titik tengah rentang. Batas input dan syarat klinis tetap diperiksa oleh server.
- Mode klinis memakai versi aktif yang memenuhi syarat publikasi; Mode simulasi memakai masukan sintetis sendiri atau kasus uji sintetis tersimpan (filter demografi tidak mengubah nilai contoh). Pilih Semua kategori, Semua dan Semua usia untuk melihat semua metode yang tersedia sesuai mode.

## Katalog Rumus dan Referensi (mulai v1.4.5)

- Pengguna aktif yang memiliki izin Asuhan Gizi dapat membuka Kalkulator Antropometri → **Katalog Rumus dan Referensi**, tanpa akses admin.
- Cari nama metode, kategori, ID, nama penulis atau judul sumber; gunakan filter kategori dan status versi. Pilih metode dan versi untuk menampilkan persamaan asli, satuan, variabel, batas angka/pilihan, syarat penerapan, klasifikasi dan tabel lookup lengkap (termasuk kode kategoris).
- Referensi ilmiah memuat judul, penulis, lokasi halaman/tabel atau DOI bila tersimpan, serta tautan HTTP/HTTPS yang valid (tautan lain hanya ditampilkan sebagai teks).
- Cakupan usia mengikuti informasi tersimpan: batas input usia asli termasuk desimal dan syarat penerapan eksplisit. Jika tidak ada input usia, baca kelompok dan cakupan referensi; aplikasi tidak mengarang rentang usia. Batas pengukuran bukan jaminan indikasi klinis.
- Status **Aktif klinis** hanya untuk versi aktif yang memenuhi syarat server. Versi terbaru dan versi aktif yang lebih lama ditampilkan secara terpisah bila berbeda. Draf, sumber belum lengkap, khusus simulasi, terblokir, nonaktif, dan definisi tidak valid tidak ditandai sebagai metode klinis. Hasil uji yang lulus adalah uji aritmetika, bukan validasi klinis otomatis.
- Katalog baca-saja, tidak menampilkan kasus uji individual, nilai pasien, data audit, identitas pemeriksa, atau riwayat versi lain yang sudah tidak aktif. Tidak melakukan kalkulasi, cetak hasil klinis, publikasi, atau penyimpanan. Gunakan tab Mode klinis untuk versi yang terpublikasi dan sesuai cakupan; mode Simulasi hanya dengan nilai fiktif.

## Simulasi dengan masukan sendiri (mulai v1.4.4)
- Buka Kalkulator Antropometri, klik **Simulasi — semua metode**, pilih kategori, jenis kelamin/rentang usia, dan metode. Pilih Semua kategori, Semua dan Semua usia serta hapus filter lanjutan untuk melihat seluruh daftar versi terbaru.
- Pilihan awal **Masukkan nilai fiktif sendiri** menampilkan input sesuai definisi, lengkap dengan satuan, batas angka dan opsi. Isi semuanya, konfirmasikan bahwa nilai benar-benar sintetis (bukan pengukuran pasien), kemudian klik Hitung simulasi. Bila tidak ada kasus uji tersimpan, masukan manual tetap tersedia.
- Hasil bertanda simulasi, tanpa penilaian lulus/gagal atau cetak klinis. Untuk perbandingan aritmetika dengan harapan, pilih Kasus uji 1 dan seterusnya; fungsi lama tetap tersedia.
- Server memastikan versi terbaru, kelengkapan dan tipe input, batas dan eligibilitas, baris referensi tepat dan matematika valid. Jika tidak memenuhi aturan, tidak ada hasil palsu. Tidak membaca data pasien, tidak menyimpan nilai simulasi, dan tidak mengubah publikasi.
- Pilih Mode klinis untuk perhitungan individu pasien, hanya menggunakan metode terpublikasi yang memenuhi kriteria. Fungsi validasi dan publikasi admin tetap diperlukan. Jangan menggunakan keluaran metode belum terverifikasi sebagai data klinis.

## 2. Sumber dan tabel
Masukkan sitasi yang berwenang: judul buku/pedoman, penulis/instansi dan tahun, edisi serta halaman/tabel, URL opsional. Import isi tabel dengan menyalin baris dari Excel/TSV atau mengetik, bukan mengunggah file PDF langsung. Buku dapat ditinjau di luar aplikasi lalu ditranskripsikan berdasarkan izin dan diverifikasi. Tidak ada OCR atau ekstraksi buku otomatis; admin harus memastikan tidak salah satuan, angka, populasi, edisi dan batas.
- Satu tabel mempunyai ID tabel, ID sumber, daftar kunci input (1–5), daftar ID kolom nilai numerik (1–12), dan baris nilai. Kunci numerik dapat berupa angka tepat atau rentang; kunci pilihan cocok persis.
- Batas rentang `[a;b]` inklusif; `[a;b)` mengecualikan batas akhir; `(a;b]` mengecualikan batas awal; `(a;b)` mengecualikan keduanya. Batas kosong berarti tidak dibatasi. Gunakan angka desimal bertitik.
- Tidak diperbolehkan rentang kunci yang saling tumpang tindih. Tidak ada pencocokan terdekat, interpolasi, ekstrapolasi, atau perkiraan tabel yang hilang. Jika tidak ada tepat satu baris cocok, perhitungan gagal informatif.
- Total 400 baris tabel, 12 tabel, 24 input, 12 hasil, 80 baris klasifikasi, 20 kasus uji, maksimum 45 KB JSON per versi. Tabel sangat besar perlu dipisah ke beberapa metode atau arsitektur penyimpanan referensi lanjutan.

## 3. Rumus dan klasifikasi
Formula menggunakan ID input angka, nilai numerik dan ID hasil rumus sebelumnya. Operasi yang didukung: +, -, *, /, ^, tanda kurung. Fungsi numerik terbatas: sqrt, abs, ln, log10, exp, pow, min, max, round, floor, ceil. Fungsi kondisi numerik: ifeq(a,b,jika_benar,jika_salah), ifne, iflt, ifle, ifgt, ifge. Hanya cabang yang dipilih dievaluasi. Referensi: ref(id_tabel,id_kolom), baris dipilih berdasarkan pengukuran yang ditetapkan sebagai kunci. Tidak dapat menjalankan JavaScript, formula Spreadsheet, melakukan network request, mengakses objek/global, atau loop. Variabel/kolom tidak dikenal, hasil tak hingga dan operasi di luar domain ditolak.
- Setiap hasil memiliki satuan, jumlah desimal tampilan, dan sumber.
- Isi kategori dan rentang sesuai referensi, serta ID sumber untuk setiap kategori. Kategori beririsan ditolak. Kategori dihitung dari nilai sebelum pembulatan tampilan. Di luar rentang klasifikasi ditandai sebagai di luar cakupan, tidak diasumsikan normal.
- Penilaian klinis termasuk pemilihan populasi, referensi dan metode tetap tanggung jawab profesional/institusi; mesin hanya melakukan operasi yang dikonfigurasi.

## 4. Simulasi, draf dan publikasi
1. Isi editor, pilih Siapkan simulasi, masukkan data numerik/pilihan sintetis dan jalankan simulasi.
2. Isi nilai yang diharapkan dari pembacaan sumber/perhitungan independen, toleransi absolut yang disetujui (maks. 5% atau 0,000001), dan kategori yang diharapkan. Simpan kasus uji ke editor.
3. Gunakan minimal dua input berbeda. Pasangkan kasus uji batas bawah/atas, satuan, kelompok dan setiap cabang rumus serta klasifikasi yang relevan. Uji kasus di luar cakupan secara manual melalui simulasi; gagal harus jelas dan tidak menghasilkan klasifikasi fiktif.
4. Simpan draf. Sistem mencatat versi baru dan hasil uji. Draf dapat dicoba pengguna Asuhan Gizi hanya dalam Mode simulasi dengan masukan fiktif sendiri atau kasus uji sintetis yang tersimpan. Masukan klinis dan cetak tidak tersedia untuk draf. Draf yang terbaru saja dapat dipublikasikan setelah seluruh kasus uji lulus, administrator memberikan konfirmasi pengesahan klinis. Catatan tambahan tidak wajib; referensi versi, hasil uji, akun pemeriksa dan waktu dicatat otomatis. Contoh latihan aritmetika yang disediakan editor tidak dapat dipublikasikan tanpa mengganti sumbernya dengan metode sebenarnya.
5. Setelah publikasi, pengguna akan mendapat versi aktif saat memuat ulang. Perubahan editor menghasilkan versi baru yang terpisah, bukan mengubah versi lama. Riwayat versi dan pengguna tersedia. Nonaktifkan versi aktif untuk menghentikan penggunaan. Jika perlu mengembalikan solusi lama, buka versi lama, ajukan draf baru dari versi itu, uji dan publikasikan sesuai prosedur. Tidak ada penghapusan versi.
6. Dalam Mode klinis, pengguna memilih kelompok dan metode, memasukkan semua pengukuran numerik/pilihan, lalu hitung atau cetak. Hasil menampilkan metode, versi, nilai, kategori (jika cocok), sumber. Permintaan menggunakan versi yang sudah nonaktif/berubah ditolak sampai daftar metode dimuat ulang. IMT numerik lokal tetap tersedia.


## Publikasi massal (mulai v1.4.5)

1. Masuk sebagai admin dengan akses Asuhan Gizi, buka halaman Manajemen Antropometri, lalu panel **Publikasi metode secara massal**.
2. Klik **Periksa kesiapan publikasi**. Daftar menampilkan semua ID terbaru, versi aktif, cakupan, bibliografi, hasil kasus uji dan alasan terblokir. Pratinjau hanya membaca konfigurasi.
3. Telaah sumber, rumus, populasi, prosedur, batas, klasifikasi dan kasus uji secara independen sesuai SOP institusi. Pilih satu atau beberapa draf yang sudah disahkan; **Pilih semua yang memenuhi syarat teknis** hanya memilih kandidat teknis, bukan memberikan pengesahan klinis. Maksimal 100 metode per aksi (37 dapat dipilih sekaligus bila semuanya memenuhi syarat).
4. Catatan tambahan kolektif opsional, tanpa informasi pasien/rahasia. Centang konfirmasi pengesahan seluruh pilihan lalu klik **Publikasikan metode terpilih** sekali. Server menguji ulang setiap versi terpilih dan memeriksa bahwa draf terbaru maupun versi aktif masih sama dengan pratinjau. Bila satu tidak memenuhi syarat, seluruh pilihan ditolak; tidak ada publikasi parsial.
5. Satu transaksi menyimpan event PUBLISH terpisah per metode beserta UID dan username terpercaya, timestamp UTC (ditampilkan WITA), ID sumber yang terkait definisi versi, dan jumlah uji lulus. Audit aktivitas umum mencatat satu aksi publikasi massal. Referensi lengkap tetap pada draf versi masing-masing.
6. Jika metode telah terpublikasi, khusus simulasi, contoh latihan, sumber bertanda [PERLU DILENGKAPI], kasus uji kurang/gagal atau definisi tidak valid, metode ditolak dari pilihan sesuai keadaan versi. Versi aktif lama tetap tersedia bila draf terbaru belum layak. Jangan menghapus penanda sekadar agar metode dapat dipublikasikan; tinjau bukti klinis, selesaikan perbaikan dan simpan draf baru sesuai prosedur.
7. Publikasi satu metode melalui editor tidak lagi membutuhkan catatan teks wajib; persetujuan klinis tetap wajib. Penonaktifan tetap membutuhkan alasan. Periksa riwayat sebelum mengulang jika penyimpanan tidak terkonfirmasi.

Pengujian ulang kasus tersimpan bersifat **aritmetika**, bukan validasi penelitian atau validasi klinis otomatis. Seluruh metode yang valid secara struktur tetap dapat diakses dalam Mode simulasi dengan data sintetis. Tidak ada migrasi database atau perubahan izin.

## 5. Impor paket metode dan referensi
1. Dari Manajemen Pengguna, buka Kelola Antropometri. Pada panel Impor paket metode & referensi pilih berkas JSON. Gunakan Unduh contoh format JSON untuk struktur latihan, atau Ekspor metode ke JSON dari editor untuk memperoleh contoh definisi sendiri.
2. Format: objek dengan format bernilai `si-papi-anthro-import-v1`, title, notes (opsional), dan methods (array 1–10 item berisi methodId dan definition). Ukuran berkas maksimal 48.000 byte. Bagi paket besar. Jangan isi identitas atau data pasien.
3. Klik Periksa isi paket. Server memvalidasi struktur pengukuran, ekspresi matematika terbatas, tabel, sumber dan kategori; menampilkan hasil kasus uji, versi terbaru/aktif serta versi draf berikutnya. Pratinjau tidak menulis database. ID ganda dan definisi yang tidak valid menggagalkan seluruh paket.
4. Jika ID telah tersedia, centang izin versi draf baru secara eksplisit; versi aktif dan data historis tetap utuh. Perubahan versi aktif/terbaru sejak pratinjau membuat impor ditolak; periksa kembali.
5. Klik Impor semua sebagai draf dan konfirmasi. Semua draf disimpan dalam satu batch atomik bersama satu audit impor. Tidak ada metode yang dipublikasikan otomatis; jika hasil tidak terkonfirmasi, cek daftar versi sebelum mengulang.
6. Buka tiap draf, periksa sumber, populasi, formula, batas input, hasil dan kasus uji. Referensi dengan label [PERLU DILENGKAPI] memblokir publikasi. Isi identitas sumber yang benar, buat versi draf baru dan ikuti proses verifikasi klinis. Nama berawalan [SIMULASI], opsi konfirmasi Ya - simulasi, dan contoh latihan juga memblokir publikasi. Pagar teknis tersebut bukan pengganti verifikasi referensi independen.
7. Paket-Draf-Antropometri-AZURA.json yang disertakan dalam ZIP berisi empat varian dari dua metode (bukan seluruh isi buku). Hasil uji aritmetika sintetis bukan validasi klinis. Sumber buku belum memiliki identitas penulis/tahun lengkap; sebelas metode lainnya belum dikemas karena informasi sumber, cakupan atau rumus memerlukan verifikasi. Jangan gunakan pada pasien sebelum proses verifikasi institusi tuntas.

## Contoh struktur untuk latihan (NON-KLINIS, jangan publikasikan)
Pengukuran:
```
x | Angka latihan | unit | 0 | 100
kelompok | Pilihan latihan | select | A;B
```
Sumber:
```
latihan | Contoh aritmetika internal (bukan buku klinis) | Simulasi | Demo format
```
Tabel ID `koef`, sumber `latihan`, kunci `x,kelompok`, kolom `k`:
```
[0;10) | A | 2
[10;100] | A | 3
[0;100] | B | 4
```
Rumus:
```
hasil | Hasil latihan | unit | 2 | latihan | x*ref(koef,k)
```
Dengan x=5, kelompok A hasil latihan 10; x=10 A hasil 30. Ini hanya demonstrasi format, bukan klasifikasi atau rumus klinis.

## Penyimpanan dan keamanan
Tab SI_PAPI_ANTRO_METODE dibuat otomatis pada spreadsheet asuhan. Setiap save/publish/nonaktif append-only dan audit dicatat pada batch yang sama, melalui Durable Object tulis yang sudah ada. Versi disimpan sebagai JSON inert (bukan formula Google Sheets). Perhitungan pasien bersifat sementara: data input dikirim ke server SI-PAPI untuk perhitungan, bukan persisten, tidak dicatat pada audit, dan tidak memakai nama/RM. Cetak hasil menyebut versi dan sumber; penambahan penyimpanan asesmen pasien terintegrasi akan memerlukan rancangan privasi tersendiri.
Jangan edit tab konfigurasi langsung karena itu melewati validasi aplikasi dan dapat merusak skema atau referensi. Batasi editor Spreadsheet ke pihak berwenang; audit Google Sheets bukan log tahan manipulasi oleh pemilik/editor spreadsheet. Backup sebelum perubahan produksi, jangan menghapus versi historis, dan rencanakan arsip saat mendekati batas data snapshot. Jangan mengunggah secret atau data pasien ke GitHub.
