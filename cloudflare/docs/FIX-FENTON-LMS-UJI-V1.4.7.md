# Audit teknis lanjutan Fenton 2025 — v1.4.7
18 Desember 2026. Perubahan rancangan lokal, bukan deployment produksi.

## Perubahan
- Grafik pemantauan: filter titik Semua, BB, PB atau LK; tabel mempertahankan ukuran dan membedakan titik tersembunyi dari titik di luar cakupan. Grafik resmi Fenton 2025 kedua jenis kelamin tetap utuh seperti hasil audit sebelumnya.
- Memperbarui keterangan bahwa salinan LMS publik telah tersedia untuk audit privat, bukan sumber klinis yang disahkan.
- Mesin LMS untuk uji offline di tools/fenton-qa, dengan strict CSV schema, enam seri, cakupan harian yang lengkap, hash sumber tetap, satuan eksplisit, tidak ada ekstrapolasi, perlindungan L=0, restricted LMS BB di luar ±3 SD, normal CDF untuk persentil. Titik awal setengah hari dipertahankan dalam dataset namun tidak digunakan sebagai lookup PMA harian.
- Pratinjau HTML lokal: memuat sendiri file CSV yang telah diaudit; pilihan sex dan indikator; kurva −3 hingga +3 SD; tabel 4 pengukuran fiktif yang tetap; mode terang/gelap; grafik tetap putih dan dapat digulir pada ponsel. Tidak ada input identitas/data pasien, URL fetch, database, localStorage, atau koneksi keluar.
- Koefisien tidak ditanam dalam aset Worker/HTML produksi, ZIP QA, atau test runner. Tidak ada perubahan hak akses, skema spreadsheet, riwayat pasien, server score, klasifikasi lahir, aturan WHO, maupun penyimpanan. Hasil sebelumnya dipertahankan.

## Sumber
- Salinan CSV yang sudah diperiksa: https://github.com/zdenecek/perterm-percentiles-fenton/blob/main/data/fenton2025_lmsdata.csv
- SHA256 eb319fed8bbd4137c9249904d4e4aef579f7a074b605e5217dac0c5d347c7d26, 113311 byte. Data disimpan privat secara terpisah; notice repositori mengecualikan data LMS dari lisensi kode.
- https://peditools.org/sources/ : Fenton 2025 Growth, BB/LK 22+4–50+0; PB 23+4–50+0, restricted LMS untuk BB di luar ±3 SD; ukuran lahir menggunakan referensi terpisah.
- https://fentongrowth.ca/Index : pembanding manual resmi, Growth Monitoring, API Software Version 2.1.3.0.
- Fenton TR, Elmrayed S, Alshaikh BN. Paediatr Perinat Epidemiol. 2025;39(6):543–555. DOI 10.1111/ppe.70035.
- https://ucalgary.ca/resource/preterm-growth-chart/calculators-apps : hubungi pemegang hak untuk dataset resmi/ketentuan penggunaan.

## Pembandingan manual
Input fiktif, GA lahir 28+0. Kalkulator resmi dipilih mode Growth Monitoring, tanpa nama/tanggal lahir pasien. PMA 30+3: BB 1400 g, PB 40 cm, LK 28 cm. PMA 50+0: BB 5100 g, PB 56 cm, LK 39 cm.
Nilai z/persentil (pembulatan persentil bilangan bulat).

| PMA | Sex | Indikator | Z lokal | Z resmi | P lokal | P resmi |
|---|---|---|---:|---:|---:|---:|
|30+3|M|BB|-0.513|-0.513|30|30|
|30+3|M|PB|-0.053|-0.053|48|48|
|30+3|M|LK|-0.103|-0.103|46|46|
|30+3|F|BB|-0.169|-0.169|43|43|
|30+3|F|PB|0.243|0.243|60|60|
|30+3|F|LK|0.216|0.216|59|59|
|50+0|M|BB|-0.945|-0.945|17|17|
|50+0|M|PB|-1.496|-1.496|7|7|
|50+0|M|LK|-0.342|-0.342|37|37|
|50+0|F|BB|-0.258|-0.258|40|40|
|50+0|F|PB|-0.780|-0.780|22|22|
|50+0|F|LK|0.391|0.391|65|65|

12/12 indikator cocok pada presisi tampilan resmi. Hasil tersebut adalah pembandingan sampel terbatas, bukan kesetaraan seluruh koefisien atau validasi klinis.

## Pengujian
- npm test: 212 tes lulus (termasuk 6 tes tambahan). Dataset untuk tes rutin sepenuhnya fiktif.
- CLI offline dengan CSV publik asli: hash/struktur 1.150 baris, 8.826 pemeriksaan konsistensi matematika (median dan inversi z −3…+3 setiap baris termasuk titik setengah hari, metode ekor BB), 12 pembanding resmi.
- Smoke test pratinjau: DOM/Canvas mock dengan CSV asli, hash, sex, indikator, 4 titik, tema, file berubah, dan hasil pemuatan terlambat. Browser rendering lokal belum dapat diverifikasi karena executable Chromium tidak tersedia.
- Validasi klinis belum selesai: perlu kesetaraan tabel resmi, izin penggunaan, review aturan umur/transisi, uji kasus batas/ekstrem terhadap kalkulator penulis dan persetujuan unit sebelum aktivasi.
- Tidak menggunakan Fenton Growth untuk menghitung ukuran lahir (BirthSize), tidak menggantikan WHO pada PMA 40–50 dalam alur produksi yang lama.

## Pengujian lokal
Buka pratinjau HTML yang dihasilkan dengan Chrome/Edge; pilih CSV audit publik dari penyimpanan privat. Jangan unggah CSV ke repo, aset, atau deployment. Bila SHA tidak cocok, pratinjau menolak file.
Untuk pengembang dari folder cloudflare:
```bash
node tools/fenton-qa/audit.mjs /path/ke/dataset-audit.csv
node tools/fenton-qa/test-preview.mjs /path/ke/dataset-audit.csv
node tools/fenton-qa/build-preview.mjs /tmp/pratinjau-fenton.html
npm test
```
