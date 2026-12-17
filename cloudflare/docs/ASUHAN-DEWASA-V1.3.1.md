# SI-PAPI GIZI v1.3.1 — Asuhan Gizi Dewasa
Perubahan sesuai permintaan pemilik: modul Instalasi Gizi yang diintegrasikan pada v1.3.0 tidak lagi menyediakan asesmen anak dan remaja. Aplikasi Status Gizi Neonatus dan Balita, NCP Care Pro, suhu, autentikasi Firebase, hak akses, serta Durable Object lama tidak diubah.

## Perilaku baru
- Portal dan Manajemen Pengguna menggunakan label Asuhan Gizi Dewasa; hak akses tetap accessAsuhan, tidak membutuhkan migrasi profil.
- Form, pencarian No RM, perhitungan dan riwayat dewasa, eNCPT/PES, serta filter riwayat tetap tersedia. Validasi usia dewasa yang sudah ada (minimal 18 tahun) dan rumus dewasa tidak diubah. Tinjau rumus klinis dengan penanggung jawab sesuai SOP.
- API anak lama getRiwayatAnak, cariPasienAnakByRM, simpanDanHitung dan getDaftarReferensiPESAnak ditolak 404, termasuk bagi admin. Referensi PES dewasa menggunakan nama getDaftarReferensiPESDewasa; default saran historis tetap nonaktif.
- Ringkasan dan diagnostik asuhan hanya menargetkan Ruangan, Nama_Nutrisionis, Input_Dewasa. Tidak membaca isi tab anak/WHO.
- Tidak ada migrasi atau penghapusan data. Arsip Input_0_s_d_60_Bln, Input_5_s_d_18_Thn, dan referensi WHO tetap utuh di spreadsheet. Akses terhadap arsip harus mengikuti kebijakan institusi. Pasien usia di antara cakupan aplikasi Neonatus/Balita dan usia dewasa tidak otomatis dialihkan ke aplikasi lain.
- Pembaruan koneksi meliputi perbaikan pemanggilan fetch serta diagnostik aman per tahap OAuth, API dan pembacaan metadata/tab tanpa menampilkan detail error mentah, credential, atau data pasien. Tidak mengubah secret, spreadsheet ID atau izin.

## Uji
Jalankan npm test dan npm run dry-run dari cloudflare. 64 pengujian lulus pada salinan sumber dengan mock database. Pengujian akses live masih diperlukan dengan akun dan data sintetis, termasuk diagnostik kedua database, baca master, penyimpanan dewasa, pencarian, riwayat, suhu dan regresi kedua aplikasi lama. Jangan gunakan data produksi sampai uji selesai dan disetujui.
