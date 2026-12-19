# SI-PAPI GIZI v1.4.7 — Simulasi makronutrien terpadu dan basis BB/BBI

## Tampilan
- Asuhan Gizi Dewasa: setelah pengaturan sumber/target energi, Protein, Lemak, Karbohidrat disusun vertikal. Input dan satuan berdampingan; gram, kkal, persen langsung tampil di bawah setiap input.
- NCP Care Pro: Intervensi (I), panel Rencana Target Energi Utama. Susunan yang sama, dengan bar komposisi lama tetap ada. Mode awal lama NCP adalah seluruh persen manual.
- Protein: urutan %, gram, kkal, g/kg BB, g/kg BBI. Lemak/KH tetap %, gram, kkal. Centang karbohidrat otomatis untuk menggunakan sisa energi; tidak dicentang untuk memilih jumlah/satuan sendiri.
- Satuan tertulis g/kg BB (berat aktual) dan g/kg BBI (estimasi Broca yang sudah ada); keterangannya muncul ketika hasil tersedia. Nilai faktor diisi petugas, bukan dipilih aplikasi. Tidak menambah rekomendasi faktor atau ambang klinis.
- Pergantian satuan mengonversi dari hasil terakhir jika dasar baru tersedia. Edit BB/TB/usia/jenis kelamin menghitung ulang dengan faktor yang dimasukkan. Dasar tidak tersedia tidak diganti dengan dasar lain. Tidak ada nilai klinis baru yang dipaksakan.
- Hasil aritmetis menggunakan 4 kkal/g protein, 9 kkal/g lemak, 4 kkal/g KH seperti sebelumnya. Basis dan perhitungan mentah disimpan sebelum pembulatan tampilan. Ketidakseimbangan ditandai; hasil tidak dikonfirmasi sebagai target dalam ADIME/adeKuasi jika tidak valid. Semua persen manual pada NCP tetap menggunakan syarat lama total 100%.

## Penyimpanan dan keamanan
- Asuhan Dewasa: server menghitung dari BB aktual asesmen atau BBI Broca yang sama dengan modul lama. Klien hanya mengirim mode dan faktor. Snapshot versi 3 untuk pilihan berbasis berat, dengan mode, faktor, berat dasar, sumber, hasil gram/kkal/persen. Riwayat, cetak, Excel memuat dasar tersebut.
- Snapshot versi 1/2 serta rekam tanpa snapshot tetap terbaca; tidak dihitung ulang menggunakan berat terbaru.
- Header U SI_PAPI_ESTIMASI_DEWASA_V1 tetap sama. Jika memasang langsung dari revisi terpadu audit 1–8 yang belum punya header U, perilaku kumulatif patch sebelumnya tetap: header hanya dibuat bila kolom aman/kosong, dan tidak menimpa A:T maupun data/hak akses.
- NCP Care Pro: hasil dinamis masuk laporan ADIME dan salinan teks, termasuk dasar protein. Tidak ditambahkan penyimpanan pasien baru ke database NCP karena modul lama menggunakan laporan lokal.
- Validasi dewasa dan rumus BMR otomatis, validasi energi manual/rumus khusus, aturan akses, sesi, pencatat terverifikasi, lock/audit, data WHO/Fenton, suhu, eNCPT tidak dilonggarkan.
- Tidak ada deployment, perubahan produksi, atau migrasi data lama. Backup sebelum deployment. Jika perlu rollback setelah menyimpan versi 3, gunakan versi yang mampu membaca snapshot versi 3; build lama mungkin tidak menampilkan metadata estimasi versi 3, meskipun tidak menghapus selnya.

## Uji aritmetis sintetis, bukan anjuran klinis
Target 2.000 kkal, BB 60 kg, BBI 58,5 kg (contoh TB 165 cm), faktor uji protein 1,25, lemak 25%, KH otomatis:
- g/kg BB: gram protein 75; energi 300; 15%; sisa energi KH 1.200 kkal.
- g/kg BBI: gram protein 73,125; energi 292,5; 14,625%; sisa energi KH 1.207,5 kkal.
- Jika memilih basis lain saat hasil valid, angka faktor dikonversi agar gram awal tetap; ubah faktor secara eksplisit untuk membandingkan 1,25 pada kedua basis.
- Uji BBI kosong/tidak positif, BB kosong/usia nondewasa, distribusi melebihi target, reset, mode manual, foto tampilan mode terang/gelap dan ponsel.

Pengujian otomatis menggunakan data sintetis dan VM JavaScript/layanan tiruan. Render layar aktual tidak dapat diselesaikan di lingkungan paket karena binary Chromium tidak tersedia; lakukan pemeriksaan visual dan dry-run Wrangler di Codespaces sebelum merge/produksi.
