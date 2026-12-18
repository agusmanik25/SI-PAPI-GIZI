# Audit 1 — Tampilan, mode gelap dan ponsel SI-PAPI GIZI v1.4.7
Tanggal: 17 Desember 2026 (WITA).

## Lingkup dan metode
Audit kode sumber tampilan pada revisi Healthcare Modern Hotfix Terpadu sebelum deployment.
Semua 7 rute Instalasi (Dashboard, Asuhan Dewasa, Kalkulator Antropometri,
Pencatatan Suhu, Grafik Suhu, Administrasi, Manajemen Antropometri), Portal
(login dan manajemen pengguna), NCP Care Pro dan Pemantauan Status Gizi
Neonatus dan Balita diperiksa. Pemeriksaan meliputi aturan warna, latar,
tipografi, navigasi, kontrol formulir, tabel, grafik dan media cetak.

Audit otomatis menguji markup hasil render server, sinkronisasi CSS, target sentuh,
aturan media responsif dan 15 pasangan warna representatif (kontras minimal
4,5:1). Ini bukan pengukuran kontras semua piksel atau seluruh status UI yang
mungkin. CSS diperiksa untuk target layar ponsel, tetapi browser visual lokal
tidak tersedia sehingga tidak ada klaim pengujian screenshot/perangkat fisik.

## Temuan dan perbaikan
| Modul | Temuan | Perbaikan |
|---|---|---|
| Portal dan manajemen pengguna | Teks sekunder, badge akses, peringatan dan kontrol dialog berpotensi rendah kontras; kontrol sempit pada ponsel | Warna semantik, aksi dialog dapat membungkus, kontrol utama 44 px, statistik responsif |
| Navigasi lintas modul | Kontrol tema, nama pengguna dan menu submenu memiliki tinggi tidak seragam | Tinggi minimum 44 px pada layar <= 900 px, lebar dropdown dibatasi viewport; tidak mengubah toggle atau hak akses |
| Dashboard | Angka/label berwarna teal gelap pada latar gelap; grid ringkasan sempit | Kontras label, angka, grid fleksibel; pengingat satu baris per ruangan/day tetap |
| NCP Care Pro | Tab tahapan sticky berpotensi menutupi navigasi; tombol bawah menutupi isi; badge hasil dan diagnosis memiliki latar/warna yang bertentangan; tabel/kolom laporan sempit | Tahapan dan tindakan bawah mengikuti alur dokumen, warna hasil dan diagnosis, tabel geser lokal, label laporan bertumpuk pada ponsel |
| Pemantauan Neonatus dan Balita | Variabel teks sekunder legacy tetap gelap; panel notifikasi/hasil dan riwayat perlu warna sesuai tema; pencarian sempit | Warna variabel lokal, panel, riwayat, kontrol, pencarian dan baris fleksibel; plot pertumbuhan dipertahankan putih |
| Asuhan Gizi Dewasa | Ringkasan hasil dan label semantik butuh kontras; tiga masukan lab sempit | Warna hasil, label grup input, tombol outline; hasil lab satu baris penuh di atas batas min/maks, vital satu kolom <= 360 px |
| Kalkulator Antropometri dan Katalog | Persamaan, label simulasi dan link bagian lanjut berpotensi sulit dibaca | Warna label dan persamaan, teks panjang membungkus, kontrol minimum 44 px pada ponsel |
| Pencatatan dan Grafik Suhu | Warna status dan legenda/label kanvas; tabel riwayat sempit | Kontras status, riwayat bergulir lokal, legenda/tooltip gelap dengan bidang grafik putih |
| Administrasi dan Manajemen Antropometri | Editor/hasil simulasi berpotensi melebihi lebar viewport | Grid fleksibel, textarea dan tabel dibatasi lebar, fokus keyboard jelas |

Laporan ADIME tetap berupa lembar putih dengan teks gelap pada layar dan saat
dicetak. Grafik ilmiah menggunakan kanvas putih dari palet plot yang sudah ada,
bukan mengubah warna seri yang bermakna. Perubahan baru dibatasi media layar.

## Batasan perubahan
CSS saja pada markup aplikasi/tema/navigasi. Isi semua tag script pada 8 berkas
HTML yang diverifikasi tetap identik secara SHA-256 terhadap sebelum Audit 1.
Tidak ada perubahan pada logika kalkulasi, metode publikasi, data, skema Sheets,
endpoint, autentikasi, sesi, peran/hak akses atau mekanisme menu. Source navigasi
hanya ditambah CSS; aturan JavaScript yang ada dipertahankan. Template hasil
build dibuat ulang. Tidak ada perubahan data produksi, commit, deployment
atau migrasi.

## Verifikasi
- 178/178 tes regresi dan audit otomatis lulus; 7 tes tambahan mencakup sinkronisasi
  tema, pasangan kontras, portal ponsel, NCP, pemantauan, navigasi/form dan kanvas/cetak.
- Uji visual manual tetap diperlukan menggunakan data fiktif di Chrome desktop
  dan DevTools Device Toolbar. Uji kedua tema di lebar 320, 360, 390, 430, 768
  dan desktop 1280+. Periksa keyboard/fokus, menu dan dialog, scroll tabel,
  navigasi NCP, grafik, input angka/ukuran, cetak ADIME serta laporan yang dapat
  dicetak, perbedaan hak akses admin/pengguna biasa, dan tidak ada overflow
  horizontal pada seluruh halaman (tabel boleh mempunyai scroll lokal).
- Tidak ada klaim semua kondisi di atas telah diuji secara visual langsung.
