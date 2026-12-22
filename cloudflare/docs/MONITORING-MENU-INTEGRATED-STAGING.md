# Pemantauan Status Gizi Bayi, Anak & Remaja

> Arsip desain/UAT staging. Untuk kandidat produksi terkini gunakan PRODUCTION-RC-AUTOFILL-PEMANTAUAN.md; instruksi aktivasi staging historis di bawah tidak berlaku untuk produksi.
Penggabungan navigasi portal dan header modul (khusus flag AnakRemaja staging yang sudah aktif). Satu nama menu tanpa penanda UAT; dua pilihan berbeda:
- Neonatus, Bayi & Balita (usia kurang dari 5 tahun): route /apps/status-gizi, alur lama.
- Anak & Remaja (usia 5 sampai kurang dari 18 tahun): route /apps/status-gizi-anak-remaja, laporan tab AnakRemaja_v1.
Tidak menggabungkan formulir, tab spreadsheet, angka rekap, atau rumus secara klinis. Bayi neonatal termasuk dalam pilihan usia kurang dari 5 tahun. Label laporan dan pembatas data uji staging tetap dipertahankan. Portal tetap meminta akses dari endpoint yang sudah ada; nama gabungan hanya tampil setelah izin terverifikasi. NCP tetap menggunakan navigasi semula dan flag nonaktif mempertahankan tampilan legacy. Tidak ada perubahan rute API, binding, hak akses, atau data lama.
Ini adalah bagian dalam patch pengaturan kebutuhan gizi anak terbaru, bukan patch lanjutan terpisah. Instal dari baseline Autofill PES D1 267 berkas (jika patch sebelumnya belum dipasang).
