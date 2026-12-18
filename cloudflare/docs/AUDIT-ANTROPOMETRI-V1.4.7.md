# Audit teknis Kalkulator Antropometri — v1.4.7 Hotfix Terpadu
## Ruang lingkup
Audit kode revisi lokal setelah desain kartu kalkulator; tidak mengakses spreadsheet produksi, tidak mengubah bobot/koefisien, metode, referensi ilmiah, atau status publikasi yang tercatat. Tidak membuktikan akurasi klinis sumber primer. Browser lokal tidak tersedia (Chromium launcher ada, binari tidak ada); uji DOM dan alur permintaan dilakukan dengan fixture.
## Temuan dan tindakan
| Temuan | Tindakan |
|---|---|
| Filter usia lama mengonversi batas ke bilangan bulat sehingga metode untuk usia desimal (contoh 17,6) dapat tersembunyi dari kelompok 13–17 tahun penuh. | Metadata ageInterval mempertahankan batas desimal dan inklusif/eksklusif; rentang usia penuh diperlakukan sebagai [awal, akhir+1), dengan label cakupan sebagian. Metadata ageRange lama tetap tersedia. Usia aktual dan syarat metode tetap diperiksa mesin server. |
| Definisi rusak dalam riwayat yang masih dapat dibaca dapat menggagalkan seluruh katalog klinis atau simulasi. | Isolasi versi yang tidak valid, tampilkan jumlah yang tidak tersedia; metode sah lain tetap dapat digunakan. Kerusakan struktur riwayat/header tetap ditolak seluruhnya. Versi aktif lama yang sah tetap berjalan walau draf terbaru rusak. |
| Status draf simulasi tidak selalu mencerminkan pembatas publikasi. | Katalog simulasi dan katalog rumus memakai perhitungan metadata bersama. Draf yang terblokir tetapi definisinya valid masih dapat disimulasikan dengan data fiktif. |
| Pengukuran dan perbandingan dapat terbawa ketika filter demografis/kategori berubah. | Bersihkan isian, hasil, perbandingan dan cache pengukuran saat filter berubah. Tombol Mulai pengukuran baru tetap berada pada kategori saat ini. |
| Respons katalog yang terlambat dapat mengganti keadaan mode lain. | Abaikan respons setelah token/mode berubah; verifikasi ID dan versi pada hasil kalkulasi dan simulasi. |
| Perbandingan sebelumnya hanya menampilkan angka; pembulatan bisa membuat kategori tampak tidak sesuai. | Tampilkan kategori/status sesuai hasil mesin dan keterangan klasifikasi sebelum pembulatan; referensi cetak mencakup tautan jika tersedia. Tidak membuat klasifikasi baru. |
| Parameter tambahan pada RPC klinis dapat menyertakan data di luar kebutuhan kalkulator. | Batasi parameter metode, versi, dan pengukuran. Validasi input dan izin lama tetap berlaku. |
## Uji data lokal
Enam paket impor lokal (bukan snapshot konfigurasi produksi, tanpa menulis ke Google Sheets):
| Paket | Definisi | Kasus sesuai |
|---|---:|---:|
| 01-AZURA-Pembaruan-4-Metode | 4 | 8/8 |
| 02-AZURA-BB-TB-Sumber-Pembanding | 7 | 14/14 |
| 03-AZURA-TB-MUST-BAPEN | 8 | 16/16 |
| 04-AZURA-Status-Gizi | 3 | 11/11 |
| 05-AZURA-KHUSUS-SIMULASI-Belum-Terverifikasi | 8 | 16/16 |
| 06-Parasvita-2025-Estimasi-BB | 7 | 42/42 |
| Total | 37 | 107/107 |
Tidak ada ID ganda di enam paket dan semua definisi lolos pemeriksaan struktur. Hasil dihitung dengan input dan nilai harapan yang tercantum dalam paket; bukan pengujian independen terhadap hasil pasien ataupun verifikasi jurnal. Jika seluruh 37 metode diasumsikan baru diimpor sebagai draf versi 1 ke spreadsheet tiruan, pratinjau publikasi mendeteksi 4 memenuhi pemeriksaan awal dan 33 terblokir (pembatas referensi dan/atau khusus simulasi). Tidak otomatis memublikasikan empat tersebut, tidak menghapus pembatas 33, dan tidak menyimpulkan jumlah versi aktif pada produksi.
## Verifikasi
- Regresi aplikasi: 171 tes lulus, nol gagal (enam tes baru meliputi interval usia, otorisasi parameter, isolasi definisi, reset pengukuran, dan race respons).
- Belum ada deployment atau paket ZIP baru. Lakukan uji visual di Chrome desktop dan ponsel serta verifikasi klinis terpisah sebelum penggunaan klinis.
