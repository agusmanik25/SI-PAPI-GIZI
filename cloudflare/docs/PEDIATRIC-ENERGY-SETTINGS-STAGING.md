# Pengaturan kebutuhan gizi anak (staging)

> Arsip desain/UAT staging. Untuk kandidat produksi terkini gunakan PRODUCTION-RC-AUTOFILL-PEMANTAUAN.md; instruksi aktivasi staging historis di bawah tidak berlaku untuk produksi.
Baseline Autofill PES D1 v1.4.7, versi deployment staging yang dilaporkan 511ff93e-c679-4ad5-b973-568a99b43687.
- Tidak ada checkbox konfirmasi data fiktif berulang; marker internal uat:true dikirim hanya oleh mode anak staging yang terotorisasi. Label DATA FIKTIF STAGING tetap tampil; backend tetap menolak marker palsu/hilang, Worker dan WriteLock tetap dibatasi staging.
- Konfirmasi cakupan WHO dan Schofield tetap diperlukan. Tidak ada perubahan formula, tabel rujukan, parameter/kategori klinis, akses, data lama, NCP Care Pro, D1, atau konfigurasi.
- Target energi tetap dipilih dan didokumentasikan oleh petugas: total manual atau aritmetika kkal/kg/hari × BB aktual. Tidak ada faktor bawaan, BBI dewasa, aktivitas/stres dewasa, atau konversi otomatis BMR menjadi target terapi.
- Makronutrien dapat diatur dengan gram, persen, kkal; protein juga g/kg BB aktual. Karbohidrat dapat manual atau mengisi sisa target secara aritmetis. Tidak ada angka bawaan. Hasil preview otomatis, server menghitung kembali dari pengaturan dan menolak distribusi tidak seimbang; tanpa target, tiga gram manual tetap didukung sesuai kontrak lama. Cairan manual.
- Snapshot baru: field opsional targetSource dan macro dalam JSON estimasi anak yang sudah ada; tidak ada perubahan header spreadsheet, tabel, migrasi, pengeditan rekam lama, atau perhitungan ulang rekam lama. Laporan ADIME dan rekap membaca angka snapshot; rekam lama tetap menggunakan proyeksi lama.
- Ini UAT staging, bukan validasi klinis ataupun persetujuan penerapan produksi.
