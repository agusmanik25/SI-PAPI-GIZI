# Audit 5 — Pencatatan, pengingat dan grafik suhu
SI-PAPI GIZI v1.4.7 | 18 Desember 2026 (WITA)

**Lingkup:** kode pengembangan lokal dan spreadsheet sintetis menggunakan mock adapter Google Sheets. Bukan audit terhadap isi spreadsheet produksi, bukan pengesahan SOP suhu atau alat ukur, dan bukan deployment. Tidak ada akses/penulisan ke data produksi.

## Temuan dan tindakan

| Temuan | Risiko | Koreksi lokal |
|---|---|---|
| PER_ROOM memeriksa jumlah kolom saja tanpa memeriksa makna posisi A–E | Suhu/petugas dapat salah kolom bila header tertukar | Validasi server urutan No, Tanggal, Jam, Suhu, Petugas, dengan alias nama kolom yang dikenali. Header salah/ambigu menolak write. |
| CENTRAL menggunakan kecocokan header pertama | Duplikat kolom suhu, petugas atau waktu dapat salah dipilih | Deteksi duplikat semantik; tidak menebak kolom. Tanggal/jam yang bertentangan tidak diam-diam diutamakan. |
| Kolom F opsional baru diketahui saat submit | Catatan tidak dapat disimpan; risiko mengulang submit | Kemampuan setiap ruangan dikirim dari schema aktual (writable/note); formulir memberi status sebelum submit. Catatan yang sudah ditulis tidak dihapus saat ganti ruangan. F tidak dibuat otomatis. |
| Koersi Number() untuk data historis | Hex, notasi ilmiah atau teks ambigu dapat masuk ke statistik | Angka finite dalam batas numerik lama dan teks desimal biasa diterima, termasuk negatif, nol, koma desimal tanpa pemisah ribuan. Nilai tidak valid tetap ada sebagai catatan tanpa nilai, bukan nol. |
| Header/tab ruangan hilang terlihat seperti belum dicatat | Pengingat dan rekap dapat memberi kesan palsu | Status tersendiri Data tidak tersedia, dihitung sebagai perlu perhatian; jumlah di luar batas tidak ditampilkan sebagai nol bila tab tidak tersedia. |
| Jam dengan detik tidak sah dapat disederhanakan menjadi jam valid | Pencatatan salah memenuhi slot | Periksa detik, format jam dan batas jam; hanya jam valid memenuhi slot. |
| Pengukuran berikutnya di masa depan dapat disimpan; tanggal dan jam dari dua instant | Jam tercatat tidak merepresentasikan waktu pengukuran aktual; rollover | Backend menolak pengukuran baru di masa depan terhadap server WITA, waktu hari dan jam diambil dari satu instant. Backdate tetap diizinkan. UI tanggal maksimal mengikuti tanggal WITA saat waktu dimuat. |
| Tombol submit saja disabled ketika menyimpan | Isian baru bisa terhapus oleh respons save yang lebih lama | Kunci ruangan, tanggal, jam, suhu dan catatan selama save; kontrol duplikasi klik tetap berlaku. |
| Jumlah catatan semua periode dihitung tidak konsisten dengan periode lain | Baris tanpa tanggal valid bisa ikut dihitung | Ringkasan seluruh periode menghitung catatan bertanggal valid sampai hari ini, seperti periode lainnya. Catatan valid tanggal tanpa nilai tetap merupakan catatan; bukan angka suhu untuk min/maks/rata-rata. |
| Filter grafik lima kontrol dengan empat kolom gaya lama | Layout turun baris tidak konsisten | Tata letak lokal grafik: 5 kontrol pada desktop, dua kolom pada layar menengah, satu kolom pada ponsel kecil. |
| Rekap vs data raw terbatas dapat membingungkan | Pengguna menyamakan grafik maksimal 3.000 nilai dengan keseluruhan rekap | Tegaskan grafik/riwayat/Excel raw memakai maksimal 3.000 catatan terbaru; rekap dihitung dari semua catatan terbaca sesuai filter, maksimal 3.000 kelompok rekap. |

## Perilaku yang dipertahankan
- Jadwal baku 06:00, 14:00, 22:00 WITA, dapat diubah administrator menjadi 1–6 jam unik per hari per ruangan, tanpa mengganti pengaturan yang telah tersimpan.
- Satu baris/kartu pengingat per ruangan atau alat untuk hari ini, semua slot terpisah. Slot memakai interval [mulai, mulai berikutnya), slot terakhir berakhir pada 24:00. Nilai nol valid; nilai kosong bukan nol. Pengukuran hari lain atau jam yang belum terjadi tidak memenuhi jadwal hari ini.
- Tanggal tanpa jam tetap dapat muncul di riwayat/rekap jika tanggal dan nilai sah; tidak memenuhi slot. Baris tanggal/ruangan gagal dipahami dilewati dan dihitung sebagai peringatan. Catatan historis tidak ditulis ulang.
- Status suhu memakai minimum/maksimum saat ini (inklusif), bukan standar atau batas otomatis yang baru. Jika belum ada batas administrator, tampil Batas belum diatur. Di luar batas tetap dapat dicatat sesuai pengukuran nyata dan aplikasi menampilkan arahan mengikuti SOP instansi. Batas lama untuk riwayat tidak direkonstruksi; tidak ada perubahan data historis.
- Petugas hanya berasal dari profil pengguna yang telah diverifikasi server. Bukan dari pilihan master atau body permintaan. Izin akses modul, admin, read-only, private write lock, CSRF, autentikasi, atomic batch append dan audit UID/username tetap.
- Mode penyimpanan PER_ROOM dan CENTRAL tetap. Tidak ada migrasi sheet, penggantian header, penambahan kolom, penghapusan baris, pengubahan jadwal, batas atau kredensial. Nilai suhu historis tidak diubah.
- Laporan raw dan rekap harian/bulanan, ekspor XLSX, cetak, filter ruangan/petugas/tanggal, seri grafik terpisah per ruangan, plot nilai valid termasuk nol/minus. Sumbu X tetap kategorikal (jarak waktu tidak proporsional), diberi keterangan; bukan plot posisi waktu kontinu.

## Bukti pengujian
Perintah: `npm test` dari folder cloudflare. Build 8 template lokal; keseluruhan **236 tes lulus, 0 gagal** (221 sebelumnya + 15 tes khusus audit 5). Tes tambahan meliputi:
- Header PER_ROOM salah urutan, aliases benar, kolom F tidak ada dan tidak kehilangan note, identitas server.
- Header CENTRAL duplikat, tanggal/jam bertentangan, fallback tanggal dari kolom terpisah jika timestamp kosong, schema historis read-only.
- Angka historis nol, minus, koma; heksadesimal, notasi ilmiah teks, kosong, boolean, angka di luar batas numerik; jam tidak valid; tanggal tidak valid; agregat min/maks/rata-rata.
- Pengukuran masa depan dan detik tidak valid ditolak; backdate tetap berfungsi.
- 3.001 catatan: 3.000 raw tetapi rekap memakai semua data valid.
- Pergantian hari WITA, mulai slot tepat, jadwal berbeda per alat, catatan masa depan dan jam invalid tidak memenuhi slot, status data tidak tersedia.
- Nilai tepat di batas minimum/maksimum, suhu negatif/0, tanpa batas; mock DOM kontrol form dan pengingat, grafik seri terpisah.
Regresi v1.4.7 sebelumnya, termasuk modul WHO, Fenton, eNCPT, antropometri, asuhan dan keamanan, juga lulus.

## Uji yang masih diwajibkan sebelum deployment
1. Backup dan periksa schema asli di salinan spreadsheet suhu. Khusus PER_ROOM, pastikan A–E sesuai urutan terdokumentasi dan label F dikenali jika dipakai. Untuk header di luar alias, tinjau satu per satu; sistem sekarang sengaja menolak header yang tidak dikenali daripada menebak. Jangan mengganti header produksi tanpa backup dan persetujuan pengelola.
2. Konfirmasi jam WITA, jadwal peralatan dan batas minimum/maksimum yang sudah disahkan instansi, tanpa mengasumsikan semua alat memiliki batas sama.
3. Uji browser Chrome desktop/ponsel (mode terang/gelap), akun baca saja serta petugas normal dan admin, dengan data fiktif; cek tab, form, chart, XLSX dan hasil cetak. Tes DOM mock tidak menggantikan uji visual browser.
4. Uji transaksi nyata di spreadsheet staging: catat nilai fiktif, cek satu append per pengukuran, tipe sel, UID/username audit, kegagalan jaringan dan riwayat, konfirmasi tidak ada write ke sheet lain. Jangan mengulang simpan secara otomatis jika hasil penulisan belum dapat dipastikan; periksa riwayat.
5. Audit keamanan/sesi, integritas Google Sheets, agregat lain, laporan ekspor/cetak, performa dan end-to-end dijadwalkan pada audit berikutnya. Tidak ada klaim seluruh kasus produksi sudah diverifikasi.

## Status
Perbaikan kode dan pengujian otomatis audit 5 selesai pada tahap pengembangan lokal. Semua perubahan akan masuk paket ZIP revisi v1.4.7 terpadu bersama audit sebelumnya; belum ada commit, push atau deployment ke Cloudflare pada tahap ini.
