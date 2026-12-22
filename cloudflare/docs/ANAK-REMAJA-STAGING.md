# Pemisahan pemantauan status gizi — v1.4.7, khusus staging

> Arsip desain/UAT staging. Untuk kandidat produksi terkini gunakan PRODUCTION-RC-AUTOFILL-PEMANTAUAN.md; instruksi aktivasi staging historis di bawah tidak berlaku untuk produksi.

Basis: ekspor 255 berkas sumber kandidat staging terakhir, sebelum production RC. Paket **bukan** patch main/production. Jangan menggabungkannya ke main atau menggunakannya untuk mengganti Worker produksi. Tidak ada migrasi, perubahan konfigurasi, aturan Firebase, kredensial, NCP Care Pro, rumus atau data lama.

## Batas penyimpanan

| Modul | Penyimpanan | Cakupan |
|---|---|---|
| Pemantauan Status Gizi Neonatus dan Balita | `SIPAPI_SHEET_ID`, tab Pasien dan Pengukuran lama | Pengukuran baru sebelum ulang tahun ke-5 ketika flag staging aktif |
| Pemantauan Status Gizi Anak dan Remaja | `SIPAPI_SHEET_ID`, tab baru `AnakRemaja_v1`; spreadsheet sama | Usia lengkap 60–215 bulan |
| Asuhan Gizi, ADIME Pediatrik | `INSTALASI_ASUHAN_SHEET_ID`, tab `Input_Anak_ADIME_v1` | Tidak dipindah, tidak digabung, tidak ditulis oleh pemantauan |
| Meal Plan | D1 `MEALPLAN_DB` | Tidak berubah |

Neonatus/Balita dan Anak/Remaja memakai tab terpisah. Flag staging juga membatasi rekap pengukuran periodik Neonatus/Balita berdasarkan usia di tanggal ukur; jumlah pengukuran yang dikecualikan disediakan di respons. Total pasien terdaftar masih mengikuti data historis. Riwayat lama tetap dapat dibaca; tidak ada penghapusan/migrasi. Form lama yang mencakup pengukuran usia 5+ tidak dapat disimpan ulang ketika flag aktif; jangan menghapus riwayat agar lolos. Flag nonaktif mengembalikan perilaku lama.

## Prasyarat dan alur otomatis

1. Gunakan folder kandidat staging terakhir yang terpisah dari Git/produksi. Verifikasi manifest dengan pemasang. Pemasang tidak mengubah file konfigurasi, tidak mengakses internet/database dan tidak melakukan deployment.
2. Konfigurasi staging yang sudah ada harus menunjukkan Worker `si-papi-gizi-staging`, origin `https://si-papi-gizi-staging.agusmanik25.workers.dev`, project Firebase `si-papi-gizi-staging`, D1 `si-papi-mealplan-staging`, bukan D1 produksi, tanpa route/custom domain produksi. Pastikan spreadsheet Status Gizi staging dan akun `sipapi-sheets-staging@si-papi-gizi-staging.iam.gserviceaccount.com` yang sudah ada **hanya memiliki akses ke spreadsheet uji**. Bandingkan ID secara hanya-baca dengan konfigurasi produksi dan backup sebelum aktivasi. Aplikasi memeriksa ID berbeda dari Asuhan/Suhu dan menolak ID produksi Status Gizi yang sebelumnya terverifikasi. Tidak ada secret spreadsheet atau service account baru.
3. Aktifkan `ANAK_REMAJA_STAGING_ENABLED=true` pada vars file config staging saja **setelah** review dan sebelum dry-run staging. Tidak menambahkan flag pada konfigurasi produksi. Flag mati/identitas salah → fitur terkunci. Menggunakan existing `accessApp2` dan `readOnlyApp2`; tidak ada perubahan peran atau security rules.
4. Pratinjau tidak menulis. Baca laporan sebelum tab ada mengembalikan daftar kosong; tidak membuat tab. Penyimpanan valid pertama dengan konfirmasi UAT melakukan satu `batchUpdate`: membuat `AnakRemaja_v1` (2502 baris, 18 kolom), mengisi header dan satu data fiktif. Ini atomik; bila salah satu subrequest tidak sah, seluruh perubahan gagal. Tab yang sudah tersedia digunakan ulang setelah validasi, tanpa rename atau overwrite. Header/ukuran yang tidak sesuai menolak penyimpanan; tidak diperbaiki otomatis. Setiap simpan tambahan menggunakan appendCells dengan sheetId tab baru.
5. Kunci penulisan memakai Durable Object Status Gizi yang sama, agar semua penulisan aplikasi ke spreadsheet tersebut terserialisasi. Jika hasil tulis belum pasti/validasi pasca-tulis gagal, kunci dipertahankan; periksa tab baru dan ID operasi sebelum pemulihan sesuai prosedur lock existing. Tidak pernah menghapus kunci atau data otomatis. Jangan mengedit struktur spreadsheet saat UAT. Batas 2500 pengukuran fiktif.
6. Jalankan `npm test` di cloudflare dengan file konfigurasi staging asli, kemudian dry-run menggunakan config staging yang terverifikasi. Jangan deploy sebelum persetujuan.

### Header otomatis (tidak perlu dibuat manual)
```tsv
UAT_RECORD_UUID	ID_FIKTIF	TGL_LAHIR	JK	TGL_UKUR	RUANGAN_FIKTIF	BB_KG	TB_CM	ELIGIBLE	USIA_BULAN	IMT_U_Z	IMT_U_KATEGORI	TB_U_Z	TB_U_KATEGORI	ACUAN	CATATAN_ACUAN	PETUGAS	WAKTU_UTC
```

## UAT setelah deployment staging disetujui

- Uji usia 59, 60, 61, 215, 216 bulan; 59 dan 216 ditolak pada modul baru. Reuse mesin antropometri existing tanpa perubahan klinis: WHO2006 pada bulan 60 (hasil kosong bila di luar domain), WHO2007 mulai bulan 61. TB/U WHO2007 informatif tanpa kategori yang tidak didukung.
- Pastikan baca/pratinjau/masukan tidak valid tidak membuat tab. Simpan satu data UAT-... yang valid; cek satu tab dan satu record baru saja, tab Pasien/Pengukuran, Asuhan dan Suhu tidak berubah. Simpan ulang ID operasi yang sama → tidak ada duplikasi. Data fiktif wajib dan tidak ada kolom nama/RM pasien. Petugas berasal dari session/registry server, waktu audit UTC ISO; tanggal ukur dan periode kalender WITA.
- Uji akses nonaktif/baca-saja/pencabutan sesi, label staging, filter tanggal harian/bulanan/tahunan, usia, jenis kelamin, ruangan, petugas, kode; rekap kategori menurut pengukuran, jumlah kode unik, tren numerik BB/TB (bukan kurva referensi), ekspor XLSX, cetak PDF browser. ADIME tetap menggunakan Asuhan Gizi, tidak ada transfer pasien/asesmen otomatis.
- Offline dan antrean sinkronisasi tidak ditambahkan untuk modul ini. Tidak ada penyimpanan klinis di IndexedDB baru.
- Rollback: nonaktifkan flag staging atau pulihkan versi Worker staging sebelumnya setelah review; tab UAT tetap utuh. Jangan rollback DB/Worker produksi.

Pengujian otomatis memakai transport dan data fiktif; tidak menghubungi Google Sheets, Firebase atau Cloudflare remote. Tidak membuktikan validasi klinis, keberhasilan API live, atau kecocokan konfigurasi staging sekarang. Review klinis dan UAT nyata diperlukan sebelum pertimbangan produksi.
