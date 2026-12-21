# SI-PAPI GIZI v1.4.7 — Revisi lanjutan ADIME & WHO (staging)
Basis: Revisi Terpadu Cetak yang sudah terpasang, dengan atau tanpa patch IMT-BBI-Otomatis. Paket ini menghimpun revisi setelah pengujian staging, bukan pengganti patch Cetak untuk basis 11044b9 yang belum diperbarui.

## Perubahan
- Usia dalam tahun dan bulan langsung muncul setelah tanggal lahir serta tanggal asesmen valid. Tanggal invalid, belum lengkap, dan usia di luar cakupan dewasa ditandai. Tidak mengubah validasi penyimpanan.
- IMT, BBI Broca (jika jenis kelamin dan tinggi valid), serta kategori IMT dewasa ditampilkan otomatis. Kategori dihitung dari IMT sebelum pembulatan dan setelah usia dewasa diketahui. Pratinjau tidak menyimpan data. Hasil akhir tetap dihitung oleh server dengan rumus dan kategori sebelumnya.
- Intervensi dan monitoring/evaluasi: saran topik berdasarkan histori kolom Diagnosis/Diet yang sudah ada, urutan frekuensi tanpa menampilkan jumlah. Riwayat dibaca melalui RPC dewasa yang sudah berizin. Yang dikirim sebagai saran intervensi hanya label topik dari daftar tetap, tidak mengirim narasi bebas, nilai target, atau identitas pasien lain. Penggunaan saran memerlukan tindakan pengguna, dapat diedit, bukan rekomendasi klinis otomatis.
- Rencana pemberian diet (bentuk, rute, jadwal, frekuensi), edukasi, serta empat kelompok pemantauan (antropometri, biokimia, fisik/klinis dan asupan). Isian bantuan digabungkan ke lima kolom ringkasan yang sudah ada; isian belum dimasukkan tidak boleh hilang saat penyimpanan draf/hasil.
- Ringkasan hasil ADIME: A (identitas, antropometri, biokimia, fisik/klinis termasuk riwayat asupan), D (PES), I (energi/makro, rencana diet), M-E (indikator dan tindak lanjut), serta identitas petugas. Hasil berasal dari respons simpan yang terkonfirmasi. Jika ringkasan terstruktur tidak cocok dengan data tersimpan, tampilkan narasi tersimpan secara utuh. Tidak mengarang bagian kosong. Fungsi cetak dan ekspor terdahulu tetap dipertahankan.
- Bagan WHO asli dipertahankan saat menambahkan titik, satu canvas gambar+overlay, garis proses pertumbuhan kronologis, titik lahir lingkaran kosong, indikator dan jenis kelamin sesuai pilihan. Gambar gagal dimuat atau di luar domain tidak diekstrapolasi; skor tetap bersumber dari LMS yang sudah ada. Lihat UPDATE-V1.4.7-WHO-OVERLAY.md untuk sumber, kalibrasi, batasan visual dan pengujian.

## Batasan perubahan
- NCP Care Pro identik byte per byte dengan basis Cetak, termasuk setelah build. Hanya halaman Instalasi 'asuhan' yang berbeda dari keluaran build halaman Instalasi sebelumnya. PWA memperoleh ID rilis baru melalui build normal.
- Pemeriksaan sumber membandingkan seluruh tree terhadap basis Cetak: tidak ada perubahan pada Firestore Rules, wrangler.jsonc, auth, worker, session-policy, routes, mesin LMS WHO, mesin Fenton, modul suhu/Meal Plan, paket dependensi, atau data pasien. Kode nutrition.js merefaktor aritmetika IMT/Broca menjadi helper bersama; rumus, batas klinis dewasa dan validasi tetap.
- Tidak ada migrasi, penghapusan data, perubahan hak akses, secrets, project ID atau deployment. Konfigurasi staging harus tetap terpisah dari produksi.
- Pengujian otomatis: 388/388 lulus pada Node.js 24.24.0. Ini termasuk tes DOM/canvas sintetis dan regresi keamanan, bukan persetujuan klinis atau UAT perangkat nyata. Staging dry-run dan UAT masih harus dijalankan oleh operator.

## Checklist UAT staging (data fiktif saja)
1. Verifikasi Worker staging, project Firebase staging, D1 staging dan tiga ID spreadsheet staging. Jangan memakai kredensial/ID produksi; jangan deploy dari root konfigurasi produksi.
2. Login admin, user berizin dan read-only; user tanpa akses dewasa/balita tetap ditolak, sesi habis kembali ke login. Verifikasi hak akses Meal Plan/PWA tidak berubah.
3. Asuhan dewasa: BB/TB kosong atau berubah memperbarui IMT/BBI; BBI memerlukan jenis kelamin. Cek tanggal lahir, asesmen sebelum lahir, batas usia dewasa, perubahan tanggal, draf/reset. Cek status IMT menggunakan rumus sebelumnya.
4. Intervensi: riwayat kosong, daftar pilihan tersedia, pilihan dimasukkan eksplisit serta dapat diedit, tidak menimpa isi yang sudah ada. Buat rencana pemberian dan monitoring contoh; cek draf, validasi isian sementara, penyimpanan, pembukaan riwayat, dan pembatasan read-only.
5. ADIME: setelah simpan cek identitas, ringkasan semua bagian, data lama dengan kolom kosong, riwayat/cetak per pasien/ekspor. Pastikan hasil lama tidak digunakan setelah form berubah.
6. Neonatus: grafik WHO laki-laki/perempuan pada semua indikator, titik lahir, 0–6 bulan dan 0–5 tahun, titik di luar skala, prematur serta batas posisi PB/TB. Uji ganti pasien dan grafik dengan cepat, zoom, mode gelap, cetak PDF; Fenton serta z-score numerik harus tetap sama.
7. Smoke test NCP Care Pro, Antropometri, Dashboard, Pencatatan/Grafik Suhu, Manajemen Pengguna dan Meal Plan. Uji desktop, iPad dan ponsel termasuk Safari; periksa service worker baru dan sinkronisasi data staging.
8. Jangan merge/deploy produksi sebelum dry-run, UAT fungsi, review klinis/instansi yang diperlukan, dan persetujuan pengguna.
