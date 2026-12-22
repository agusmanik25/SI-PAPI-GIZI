# Perbaikan kolom status gizi anak — staging only

Temuan UAT: pada Input_Anak_ADIME_v1, N (Status Gizi Terdokumentasi) dan O (Sumber Status Gizi) sebelumnya hanya menyimpan catatan manual. Hasil otomatis berada pada snapshot JSON U, bila penilaian tersedia. N/O kosong tidak membuktikan bahwa penilaian otomatis tersedia; periksa snapshot asli secara read-only.

Perbaikan hanya untuk pencatatan baru:
- Kolom N: ringkasan indeks dan Z-score dari snapshot server yang sudah dihitung, kategori hanya jika tersedia; catatan manual tetap dicantumkan bila ada.
- Kolom O: acuan versi, catatan acuan otomatis yang sudah dihasilkan mesin, serta sumber manual bila ada.
- Jika otomatis tidak tersedia, status manual yang sah dipertahankan; bila catatan manual juga kosong, tulis "Belum tersedia" beserta alasan. Tidak mengarang kategori atau menghilangkan flag ekstrem.
- Kolom U tetap menyimpan angka presisi, flag, acuan dan snapshot asli; pasangan dokumentasi manual baru disimpan secara terpisah dalam JSON agar riwayat, laporan ADIME, PDF dan Excel tetap menampilkan catatan manual sebagai manual dan indeks otomatis sebagai otomatis.
- Header dan pemetaan 23 kolom identik. Tidak ada migrasi, backfill, penulisan terhadap baris lama, perubahan rumus, validasi klinis dewasa/pediatrik, grafik Fenton/WHO, NCP Care Pro, aturan akses atau konfigurasi.

## UAT staging dengan data fiktif
1. Buka Asuhan Gizi Anak, pastikan input usia/jenis kelamin/BB/PB atau TB dan konfirmasi cakupan antropometri yang sudah ada.
2. Simpan asesmen baru usia empat tahun dengan PB/TB sesuai acuan, tanpa catatan manual. Periksa N: indeks BB/U, TB/U, BB/TB dan IMT/U apabila tersedia; O: sumber snapshot WHO 2006 dan Permenkes 2/2020 yang sudah ada.
3. Simpan asesmen baru usia delapan tahun. Periksa IMT/U serta TB/U sesuai hasil snapshot WHO 2007; jangan menambahkan kategori yang tidak ditetapkan mesin.
4. Tambahkan catatan manual dan sumbernya. Pastikan N/O berisi manual dan otomatis secara terpisah jika hasil otomatis tersedia. PDF/Excel dan riwayat tetap memisahkan keduanya.
5. Jangan konfirmasi cakupan atau gunakan posisi ukur tidak sesuai pada data fiktif. N/O harus menunjukkan hasil tidak tersedia jika catatan manual kosong; tidak boleh muncul status gizi hasil rekaan.
6. Pastikan baris lama dan Input_Dewasa tetap identik. Periksa pengulangan ID tidak membuat duplikasi.

Tidak melakukan backfill pada data lama. Jika nanti diperlukan, audit snapshot lama dan ajukan konfirmasi tersendiri; tidak menghitung ulang status historis menggunakan rumus terkini secara diam-diam.
