# Audit 3 — NCP Care Pro dan Asuhan Gizi Dewasa
17 Desember 2026, WITA. Tahap revisi lokal v1.4.7 Healthcare Modern Hotfix Terpadu.

## Cakupan
Pemeriksaan algoritma, ketepatan satuan, pembulatan, batas kategori, input kosong
dan tidak valid, pemilihan faktor, sumber rujukan laboratorium, konsistensi hasil
tampilan/cetak/salin, dan batas penyimpanan. Pengujian memakai data sintetis,
tanpa membaca atau menulis data produksi.

## Temuan dan tindakan
| Komponen | Temuan | Keputusan revisi |
|---|---|---|
| IMT dewasa, Asuhan | Kondisi `<=18.4` mengategorikan nilai 18.400...–18.499... sebagai normal | Kurus sampai sebelum 18,5; gunakan nilai mentah. Pertahankan kategori Kemenkes historis 2014, bukan mengganti seluruh riwayat. |
| IMT dewasa, NCP | Nilai dibulatkan sebelum kategori | Gunakan angka mentah dan beri label Asia Pasifik (PNPK Obesitas 2025), tampilan 2 desimal. Jangan gunakan kategori dewasa bagi anak. |
| Broca modifikasi | BBI nol/negatif dapat muncul | Pertahankan persamaan lama termasuk cabang tinggi badan; hasil <=0 tidak tersedia. Label estimasi, bukan sasaran BB universal. |
| Mifflin–St Jeor | Koefisien sesuai persamaan ringkas artikel asli (1990); populasi penelitian 19–78 tahun | Pertahankan persamaan. Tambah keterangan bila usia dewasa di luar cakupan tersebut; REE adalah estimasi, UI/kolom lama menyebut BMR. |
| Harris–Benedict | Koefisien sesuai revisi Roza–Shizgal 1984, bukan persamaan 1919 | Pertahankan koefisien dan jelaskan revisinya. |
| Total energi NCP | BMR dibulatkan sebelum dikalikan faktor | Gunakan REE mentah hingga hasil akhir; tampilkan angka bulat. |
| Faktor aktivitas/stres | Default dan label diagnosis dapat dipahami sebagai faktor otomatis untuk semua pasien | Pilihan faktor harus ditetapkan petugas; nilai lama tetap tersedia, label penyakit yang menyamakan diagnosis dengan faktor dihapus. TEE tetap merupakan estimasi aritmetis, tidak diklaim sebagai skema SOP yang telah disahkan. |
| PERKENI lama | Perkalian BBI dengan faktor basal dan faktor umum tidak mewakili protokol lengkap DM. Pedoman 2021 mencakup koreksi tambahan; PNPK DM 2026 juga memberi prosedur khusus yang berbeda. | Tahan dari penyimpanan klinis (UI disabled + penolakan di server). Kunci metode historis/draf tetap dikenali; tidak ada penghapusan riwayat. Jangan mengganti dengan rumus PNPK baru tanpa workflow dan persetujuan institusi. |
| Target energi NCP | Target manual 1800 dapat tertimpa; target otomatis tertinggal setelah pengukuran dikosongkan | Lacak asal manual/estimasi, bersihkan target otomatis saat tidak valid, pertahankan target manual, sediakan tombol penggunaan estimasi dan laporkan asal. |
| Makronutrien NCP | Total bukan 100% masih menghasilkan gram; nilai negatif/kosong dianggap nol | Hitung gram hanya untuk persentase valid dan total 100% (toleransi floating point 1e-9); faktor konversi energi umum Atwater. |
| Makronutrien Asuhan | Pembagian 60/15/25 tetap, tanpa individualisasi | Pertahankan angka kompatibilitas hanya sebagai simulasi aritmetis berlabel; bukan target/preskripsi. Cairan legacy juga simulasi, bukan terapi cairan. |
| Adekuasi NCP | Data kosong dianggap nol, target nol disulap menjadi 1 | Nol yang benar bermakna; target nonpositif atau data hilang menghasilkan “-”. Rasio numerik, bar visual netral (bukan klasifikasi kecukupan yang belum disahkan). |
| Laboratorium NCP | Rentang tetap, termasuk hasil glukosa sewaktu dan Hb yang tidak universal | Enam jenis pemeriksaan tetap. Tambah 12 input min/maks opsional, memakai rujukan laporan lab & satuan sama. Status perbandingan angka dan tanpa pembulatan; tanpa rujukan tidak memberi label normal/abnormal. Rujukan satu sisi dimungkinkan, urutan rentang salah ditandai invalid. |
| Laboratorium Asuhan | Audit sebelumnya sudah memakai batas dari petugas | Pertahankan mekanisme; regresi perbandingan desimal dan draf tetap lulus. |
| Data contoh dan reset NCP | Umur, BB/TB, asupan, pembagian makro, target dan Monev contoh dapat terbawa ke ADIME pasien; reset sebelumnya tidak menghapus beberapa data | Form awal kosong kecuali pilihan metode, contoh hanya placeholder; reset seluruh input dan diagnosis aktif; faktor/jenis kelamin harus dipilih. Gejala tidak tercentang ditulis belum ada gejala tercatat, bukan menyatakan tidak ada. |
| ADIME dan cetak | Sumber estimasi, faktor, rujukan dan makna data kosong perlu konsisten | Renderer dan teks clipboard memuat metode/faktor, sumber target, rujukan aktual, rasio, nilai kosong dan nol. Cetak merekalkulasi dari input saat itu, secara lokal. |
| Validasi numerik | Input tak wajar secara teknis atau metode/faktor tidak sah dapat menjadi estimasi tidak valid | Validasi nilai finite/positif, usia bulat dewasa 18–130 untuk formula, batas teknis BB <=1000 kg dan TB <=300 cm (bukan batas klinis validitas), sex & pilihan metode/faktor. Tidak menciptakan batas kelayakan klinis baru dari batas teknis UI. |

Klasifikasi Indonesia 2014 dan Asia Pasifik 2025 **sengaja tidak disamakan**:
masing-masing adalah standar yang diwarisi oleh modul yang bersangkutan.
Kategori hasil pengukuran baru ditentukan sebelum pembulatan, sehingga contoh
sintetis IMT 18.499 dapat tampil 18.50 dengan kategori dari nilai asli.
Riwayat lama tidak diubah atau dihitung ulang.

## Sumber ilmiah yang ditelaah
1. Mifflin MD et al. A new predictive equation for resting energy expenditure
   in healthy individuals. Am J Clin Nutr 1990;51:241–247.
   DOI 10.1093/ajcn/51.2.241; https://pubmed.ncbi.nlm.nih.gov/2305711/
   (persamaan ringkas, satuan kg/cm/tahun; usia sampel 19–78).
2. Roza AM, Shizgal HM. The Harris Benedict equation reevaluated:
   resting energy requirements and the body cell mass. Am J Clin Nutr
   1984;40:168–182. DOI 10.1093/ajcn/40.1.168;
   https://pubmed.ncbi.nlm.nih.gov/6741850/
   (persamaan revisi dan keterbatasan estimasi).
3. Permenkes RI No. 41/2014, Pedoman Gizi Seimbang, hal. 22.
   https://jdih.kemkes.go.id/storage/documents/pdfs/2014permenkes041.pdf
   (ambang kategori historis yang dipakai Asuhan Dewasa).
4. KMK HK.01.07/MENKES/509/2025, PNPK Tata Laksana Obesitas Dewasa,
   tabel 3.1 hal. 13 (IMT Asia Pasifik).
   https://keslan.kemkes.go.id/unduhan/KMK%20No.%20HK.01.07-MENKES-509-2025.pdf
5. PERKENI. Pedoman Pengelolaan dan Pencegahan Diabetes Melitus Tipe 2
   Dewasa di Indonesia 2021, hal. 20–21.
   https://pbperkeni.or.id/wp-content/uploads/2021/11/22-10-21-Website-Pedoman-Pengelolaan-dan-Pencegahan-DMT2-Ebook.pdf
6. KMK HK.01.07/MENKES/302/2026, PNPK Tata Laksana Diabetes Melitus Tipe 2
   Dewasa, 17 April 2026, hal. 20–22. Penghitungan BB ideal Broca, dasar
   pemilihan BB aktual/ideal pada DM, pilihan metode estimasi total energi,
   dan skema Harris dengan faktor khusus. Metode praktis berbasis BB dalam
   PNPK tersebut tidak dikalikan lagi dengan faktor aktivitas maupun stres.
   https://keslan.kemkes.go.id/unduhan/fileunduhan1777518085_672976.pdf
7. FAO. Food energy—Methods of analysis and conversion factors (2003).
   https://www.fao.org/fileadmin/templates/food_composition/images/Fenergymethods.pdf
   (konversi energi Atwater umum; bukan anjuran komposisi diet).
8. MedlinePlus. How to Understand Your Lab Results.
   https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/
   (rujukan laboratorium dapat berbeda; angka saja bukan diagnosis).
9. ESPEN guideline on nutritional support for polymorbid medical inpatients
   (2023). https://espencongress.espen.org/files/ESPEN-Guidelines/ESPEN_guideline_on_nutritional_support_for_polymorbid_medical_in_patients.pdf
   (pentingnya penilaian kondisi klinis; persamaan prediksi mempunyai batasan).

## Pengujian
- 188/188 tes lulus, 0 gagal; 10 tes audit baru (9 tes modul/DOM simulasi dan
  1 tes RPC/Sheets mock), di atas 178 tes sebelumnya.
- Empat vektor REE/TEE independen (dua metode, dua jenis kelamin) dihitung
  memakai aritmetika desimal Python lalu dicocokkan di kedua mesin JavaScript.
- Uji ambang IMT, cabang Broca, usia, input invalid, metode dan faktor berbeda,
  kesetaraan energi makro, nol vs kosong, rujukan per laboratorium, reset,
  target manual/otomatis, renderer ADIME dan clipboard menggunakan DOM tiruan.
- RPC "perkeni" dan input tidak valid tidak membuat write; record yang sah
  tetap memakai 20 kolom. Tidak ada perubahan autentikasi, peran, aturan
  Firestore, endpoint, format sheet atau data produksi.

## Batasan, keputusan dan tindak lanjut
Tes aritmetika bukan pengesahan klinis atau bukti efektivitas persamaan pada
seluruh pasien rumah sakit. Faktor aktivitas/stres, komposisi makro dan cairan,
pemilihan BB (aktual/ideal/berat kering), kondisi khusus (mis. kehamilan, edema,
asites, kritis, ginjal dan risiko refeeding) perlu kajian petugas dan SOP.
Metode PERKENI lama ditahan sebagai satu-satunya pengecualian fungsi klinis yang
sengaja direstriksi; metode DM sesuai PNPK terbaru memerlukan peninjauan khusus.
Tidak ada perubahan pada data referensi eNCPT/PES atau kode diagnosis; audit
terminologi merupakan lingkup terpisah.
Skema Asuhan Dewasa 20 kolom tetap; FA, REE, total energi, makro, cairan dan
catatan estimasi tidak tersimpan pada sheet lama, hanya di hasil/print sesi.
UI/cetak kini menjelaskan hal ini. Penyimpanan reproduktif dan skema baru
dipertimbangkan pada audit integritas data, bukan migrasi diam-diam.
Uji Chrome secara visual, alur kasus sintetis dengan petugas, validasi
institusi terhadap SOP, backup, dan persetujuan sebelum ZIP/deployment.
