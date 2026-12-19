# SI-PAPI GIZI v1.4.7 — Penataan katalog referensi eNCPT

Pembaruan tampilan saja, untuk basis Revisi Terpadu Audit 1–8 (commit afa0133,
merge PR #4 f6dac25). Tidak menaikkan versi paket dan tidak mengubah database.

## Tampilan
- Di NCP Care Pro, langkah Diagnosis: panel referensi terminologi bawaan NCP
  dan panel Referensi eNCPT 2023 & PAGT.
- Di Asuhan Gizi Dewasa: kamus terminologi pada Diagnosis Gizi Format PES
  dan panel Referensi eNCPT 2023 & PAGT di atas formulir.
- Tombol filter Semua, NI (Asupan), NC (Klinis), NB (Perilaku dan lingkungan),
  NO (Situasi gizi); Lainnya hanya jika ada domain lain dalam katalog.
  Setiap tombol menampilkan total pada domain. Jumlah hasil dan daftar
  mengikuti kombinasi pencarian serta domain.
- Tabel dikelompokkan menurut subkategori dari sumber yang digunakan.
  Jika sumber tidak memiliki subkategori, kelompok diberi awalan kode yang
  tersedia, bukan diberi label klinis baru.
- Kode, istilah ID/EN jika tersedia, ANDUID, rincian status, sumber/edisi dan
  halaman arsip audit bila tersedia. Data yang tidak tersedia tidak diisi dengan
  perkiraan atau diambil dari kode lain. Katalog diagnosis bawaan NCP lebih
  ringkas dan tidak memiliki ANDUID; tampilkan tanda kosong (—).
- Tabel dapat digeser pada layar sempit, menggunakan elemen tabel semantik dan
  tombol dengan aria-pressed, serta mengikuti tema terang/gelap. Panel tidak dicetak.
- Pemilihan filter tidak memilih/mengubah diagnosis pada formulir.

## Batasan dan data
Katalog bawaan masing-masing modul tetap sama; tidak digabung otomatis atau
dipasangkan berdasarkan kode. Arsip audit 17 Desember 2026 tetap lokal,
memerlukan pernyataan izin pengguna, SHA-256 yang sama, dan validasi struktur
yang sama. Tidak ada impor ke database, pengiriman jaringan, teks klinis baru,
penyimpanan lokal, atau perubahan persetujuan klinis. Jangan masukkan arsip
audit ke ZIP patch, repository, Google Sheets atau aset Cloudflare.
Tidak ada perubahan terhadap Firebase, hak akses, API, sesi, perhitungan,
sumber data NCP/Asuhan, atau laporan klinis.

## Pengujian
Jalankan npm test dari cloudflare. Pengujian tambahan memeriksa domain,
subkategori, penghitung, literal teks, status/halaman, pemisahan data antar
modul, kegagalan renderer yang tidak mengganggu proses klinis, dan proteksi
arsip asli. Uji visual browser aktual dan pengujian produksi masih perlu
dilakukan oleh pengguna sebelum merge/deploy.
