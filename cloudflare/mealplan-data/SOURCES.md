# SI-PAPI GIZI — Meal Plan v0.1.5 | TKPI, BDD, URT dan hasil masak
**Paket staging/uji internal, 19 Desember 2026. Bukan database lengkap atau rilis produksi.** Jangan langsung impor ke produksi. Tidak ada perubahan aplikasi SI-PAPI GIZI yang berjalan.

## Hasil audit
| Ukuran | v0.1.4 | v0.1.5 |
|---|---:|---:|
| Kode katalog Panganku unik | 5.288 | 5.288 |
| Profil gizi aktif | 830 | 1.029 |
| Makro empat lengkap | 829 | 1.027 |
| BDD aktif | 723 | 896 |
| Pilihan URT | 80 | 149 |
| Pangan dengan URT | 36 | 84 |
| Halaman buku foto dengan URT | 37 | 86 |
| Referensi faktor masak | 0 | 280 |
| Pasangan kode matang/mentah | 0 | 28 |

4.259 profil gizi belum tersedia, 4.261 kode belum lengkap empat makro, 4.392 belum memiliki BDD, 5.204 belum memiliki URT. Ada 125 kode TKPI ditahan (41 memiliki flag otomatis, 6 tidak ditemukan di katalog), 153 halaman indeks buku foto belum memiliki URT aktif, 4 baris faktor ambigu. Angka 280 adalah referensi faktor, bukan 280 bahan unik atau faktor universal.

## Sumber
1. TKPI Kemenkes 2020, PDF unggahan pengguna, hal. PDF 15–83, 1.146 kode, 21 komponen + BDD. SHA256 7ccae72e36440f7c764a0cc0343eed2f6340bce1fd19dc669acbfe472d8afdbe. XLSX pendamping 1.124 kode: 283 baris beda nilai, 14 beda nama; PDF diutamakan. Kode sumber 3 digit diselaraskan ke 4 digit katalog. 199 pasangan nama/sinonim tanpa flag ditinjau ulang dan diaktifkan, tidak mengubah kode/nama katalog. Tidak mengisi komponen yang tidak tersedia. Flag merupakan heuristik, bukan validasi klinis.
2. Buku Foto Makanan, Kemenkes/Balitbangkes 2014, PDF unggahan, petunjuk PDF hal.6/cetak 4. SHA256 09063a726331c61cb77f408615a76a47f53b352b822bc9712eac53415ca31543. 69 pilihan tambahan dari 49 halaman ditinjau visual. Berat bersih rujukan; “5 buah” berarti 1 URT = 5 buah. Daftar tinjauan OCR hanyalah petunjuk, tidak digunakan untuk kalkulasi.
3. Kementerian Kesehatan RI, Pedoman Konversi Berat Matang-Mentah, Berat Dapat Dimakan (BDD) dan Resep Makanan Siap Saji dan Jajanan (2014), https://eprints.poltekkesadisutjipto.ac.id/id/eprint/1985/ . PDF 27 halaman, SHA256 b00c4e8000bb3d78dbf19b645180101f9627ff77da069850233d2ad9106705bd. Tabel faktor cetak hal.5–16 (PDF 6–12), BDD terpilih cetak hal.28–31. 280 faktor ditranskripsi dari tabel; pengulangan identik tahu putih tebal cina tidak digandakan. Dua pasang nama/metode sama dan faktor berbeda dipertahankan namun diblokir dari kalkulator otomatis: kacang jogo kering rebus dan kacang Bogor rebus. Penomoran sumber memiliki celah/duplikasi; ID mengandung halaman dan urutan yang ditranskripsi, bukan kode pangan. Faktor 0,1 disimpan sesuai cetakan; perlu verifikasi. 12 BDD terpilih yang sebelumnya kosong ditambahkan; tidak menimpa yang lama. Tabel BDD lain belum ditinjau secara visual seluruhnya. Pedoman edisi 2020 perlu diperoleh untuk pengecekan silang.
4. Panganku, https://panganku.org/id-ID/semua_nutrisi : snapshot sebelumnya 17 Desember 2026, 5.288 identitas dan 22 profil detail. Pada tahap ini akses baru menampilkan penghalang situs; tidak dilewati dan tidak ada detail atau izin bulk baru yang terverifikasi. Sebelum publikasi/produksi, konfirmasi izin penggunaan dan redistribusi serta akses data resmi dengan pengelola. Tidak disertakan ulang PDF atau foto sumber.

## Rumus & keputusan keamanan data
- Gizi per porsi = nilai per 100 g edibel × berat edibel / 100. Null berarti tidak tersedia (Excel dan CSV kosong; JSON null; SQL NULL); nilai sumber 0 tetap nol. BDD dan hasil masak bukan konversi zat gizi.
- FK matang ke mentah = berat mentah bersih / berat matang bersih; yield mentah ke matang = 1/FK. Contoh FK 0,4 dan 100 g matang -> 40 g mentah bersih, BDD mentah 80% -> 50 g mentah kotor. Jika BDD tidak diketahui, berat kotor kosong. Jika FK tidak diketahui, konversi kosong; tidak otomatis diasumsikan 1.
- 28 pasangan kode katalog ditautkan berdasarkan identitas bahan dan metode eksplisit. Tidak menyamakan nasi generik dengan nasi liwet, tidak menerapkan faktor untuk masakan campuran tanpa resep. Pasangan berstatus rujukan uji; perlu penimbangan lokal sebelum pengadaan final. Pemetaan belum menghasilkan total pengadaan lengkap. Tabel kebutuhan lama hanya berat kotor bentuk pangan katalog, bukan otomatis bahan mentah.
- Retensi zat gizi berbeda dari faktor hasil masak; tidak menghitung retensi gizi, penyerapan minyak, komponen resep atau perubahan gizi berdasarkan FK saja.
- URT dari foto bukan gram yang berlaku universal. Gunakan hasil penimbangan alat/varietas setempat untuk menambah URT. Tidak ada master harga baru.

## Berkas dan pengujian
- HTML uji offline: master konversi, kalkulator dua arah dengan BDD opsional, estimasi kebutuhan mentah, ekspor PDF/Excel, data lama v0.1.4, dan URT tambahan. Penyimpanan browser dipertahankan hanya jika origin sama; cadangkan data lama sebelum membuka HTML baru.
- Excel: ringkasan, katalog, TKPI, master URT, audit, indeks, faktor, mapping, BDD rujukan dan antrian. CSV dan JSON memuat tabel identik. SQL: 10 tabel baru namespace mp015_, INSERT OR IGNORE tanpa DROP, diuji SQLite dua kali, belum diuji pada D1 aktual.
- Uji logika JavaScript: 15 tampilan, seluruh fungsi lama yang diperiksa, penanganan kosong, BDD, gram, resep, kebutuhan mentah, konversi 2 arah, ekspor dan penyimpanan. Excel dan PDF keluaran uji terbuka/dibaca kembali. Uji klik langsung di Chrome/Edge belum dilakukan (executable Chromium lokal tidak tersedia).
- Checklist sebelum integrasi: peroleh ekspor Panganku resmi dan izin, selesaikan 125 audit TKPI, tinjau 153 halaman indeks foto, selesaikan BDD lain dan sumber 2020, timbang URT/hasil masak di instalasi, tinjau ahli gizi, uji klik dan aksesibilitas, uji D1 staging dan rollback. Jangan jadikan paket ini acuan klinis final atau pembelian tanpa validasi setempat.

- Cakupan tambahan per kolom: cakupan_kolom.csv/json berisi jumlah terisi, kosong, nol sumber dan persentase untuk tiap zat gizi dan BDD; laporan audit tambahan, bukan tabel SQL. Pemeriksaan perubahan memastikan seluruh nilai angka dan identitas yang telah tersedia sebelumnya serta 80 URT lama tetap sama.
