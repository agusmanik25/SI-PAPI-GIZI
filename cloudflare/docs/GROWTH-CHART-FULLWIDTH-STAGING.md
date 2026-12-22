# Lebar grafik pemantauan Neonatus dan Balita

> Arsip desain/UAT staging. Untuk kandidat produksi terkini gunakan PRODUCTION-RC-AUTOFILL-PEMANTAUAN.md; instruksi aktivasi staging historis di bawah tidak berlaku untuk produksi.
Temuan UAT: pada desktop pemilih grafik dan panel grafik menempati kolom grid yang berbeda. Lebar panel hanya separuh area konten. Fix: aturan tampilan screen membuat pemilih grafik dan panel Fenton 2025, WHO 0–6 bulan dan WHO 0–60 bulan membentang kedua kolom. Pada layar sempit tetap satu kolom; kanvas mengikuti lebar dalam panel, tinggi otomatis mempertahankan rasio asli. Zoom memperbesar hingga paling sedikit 140% dari panel dan minimal 900px, dengan geser horizontal di dalam panel; mode cetak tetap 100%.
Tidak mengubah dimensi kanvas asli, data referensi/gambar/kurva, logika hitung, JS, API, schema, hak akses, kredensial maupun data. Ukuran maksimal konten aplikasi dan padding standar tetap; margin internal gambar resmi tidak dipotong. Fenton yang berorientasi potret akan lebih tinggi secara proporsional.
## UAT staging setelah deployment disetujui
1. Pada desktop buka Status Gizi Neonatus dan Balita, pilih Fenton 2025, WHO 0–6 bulan dan WHO 0–60 bulan. Pastikan masing-masing panel memenuhi lebar konten dan panel lain tersembunyi.
2. Ulangi pada layar ponsel/portrait, pastikan tidak ada scroll horizontal seluruh halaman pada ukuran normal.
3. Gunakan "Perbesar grafik": bagan membesar dan bisa digeser dalam panel; kembalikan ukuran, periksa posisi dan label. Pratinjau cetak tetap memuat seluruh gambar.
4. Gunakan hanya data fiktif, hitung tanpa simpan, pastikan titik plot dan hasil sama dengan baseline. Ulangi uji autofill PES anak dan dewasa.
## Batas tes
Tes otomatis memeriksa aturan layout, zoom, mode cetak dan checksum semua script HTML. UAT visual browser/perangkat setelah deployment staging masih diperlukan.
