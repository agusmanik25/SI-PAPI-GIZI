# Manifest Arsip Repository SI-PAPI GIZI — R3

**Tanggal:** 31 Desember 2026 (WITA).
**Repository:** `agusmanik25/SI-PAPI-GIZI` (Private pada waktu verifikasi).
**Branch:** `codespace-zany-fortnight-4q9q4jv9pr79cq97q`.
**Commit sumber (R2):** `a4f2fba2f647030a01a075775f1d2968a167fdb7`.
**Git tree sumber:** `1c8c89cfe363eeed3119f1bd8206dd959a01989d`.
**Commit main saat verifikasi:** `d7204920c48ede80cffe95d6bb097eb212c5081b`.

## Tujuan dan batas cakupan

Manifest ini mengunci identitas 39 file historis sebelum pembuatan atau verifikasi backup privat (R4) dan sebelum penataan fisik (R5). Source aktif tetap berada di `cloudflare/`. Semua arsip, direktori source historis, dan konfigurasi sementara wajib dipertahankan pada path asal sampai tindakan berikutnya disetujui.

Checksum dihitung pada byte asli masing-masing file yang dibaca dari commit sumber terkunci melalui GitHub dalam encoding Base64. Ukuran dan Git blob SHA-1 dihitung ulang dan dicocokkan dengan Git tree. SHA-256 dihitung atas byte file, bukan atas string Base64, path, atau hash Git. Mode adalah mode Git pada commit sumber; ukuran dalam byte.

## Ringkasan

| Kategori | Jumlah | Ukuran (byte) |
|---|---:|---:|
| Arsip ZIP historis | 17 | 29737161 |
| Source historis v1.0.0 | 21 | 5280541 |
| Konfigurasi Wrangler sementara (historis) | 1 | 1814 |
| **Total** | **39** | **35019516** |

**Hasil R3:** 39/39 ukuran, Git blob SHA-1, dan SHA-256 terverifikasi; 0 kegagalan baca atau mismatch. Uji vektor hash: 4/4 lulus. Tidak ada eksekusi isi arsip.

### Bukti audit arsip R1 (historis, bukan CRC baru pada R3)

Seluruh 17 hash blob dan ukuran ZIP pada saat R3 cocok dengan hasil R1. R1 memeriksa 1022 file di dalam ZIP; 0 kegagalan CRC, 0 file tidak terbaca, 0 path tidak aman, 0 entri terenkripsi. Sebanyak 290 isi unik tidak cocok dengan blob Git tree pada baseline R1; 184 di antaranya ditemukan hanya pada satu ZIP. Karena hash arsip identik, bukti R1 dipertahankan sebagai konteks, tetapi CRC dan isi setiap entri tidak dihitung ulang dalam R3.

## Inventaris per kategori

### Arsip ZIP historis

| Path asal (root repository) | Ukuran (byte) | Mode | Git blob SHA-1 |
|---|---:|---|---|
| `SI-PAPI-GIZI-v1.4.5-Pembaruan-Lengkap-Patch.zip` | 3102295 | `100644` | `17d6bc6fdf30619ca310eadf53d8e26c81cf0270` |
| `SI-PAPI-GIZI-v1.4.5-Pembaruan-Lengkap-Revisi-Patch.zip` | 3103533 | `100644` | `cae6bfe8860be260d9de7f2fdc19c230ea509b50` |
| `SI-PAPI-GIZI-v1.4.6-Stabilisasi-Patch.zip` | 3052647 | `100644` | `7b7ffdaf12169b20486beaf260010b067f07bfc2` |
| `SI-PAPI-GIZI-v1.4.7-Baseline-11044b9.zip` | 1823686 | `100644` | `0bc7d7dc9c0a58711a89be561aa22da212be6126` |
| `SI-PAPI-GIZI-v1.4.7-Navigasi-Terpadu-Revisi-Patch.zip` | 3030082 | `100644` | `7847bd7bfe8759687f0abb04d9738448b5bdeefa` |
| `SI-PAPI-GIZI-v1.4.7-Patch-Korektif-Clinical-Label-Release-Safety.zip` | 783888 | `100644` | `3bbb83abb35466512a4d7bb8742e50c36968067a` |
| `SI-PAPI-GIZI-v1.4.7-Pratinjau-Lokal.zip` | 6417 | `100644` | `06f0dd633b9bb79ad98b505214deab7ef1253f68` |
| `SI-PAPI-GIZI-v1.4.7-Production-RC-Terpadu-Aktif.zip` | 3904890 | `100644` | `f05ac6c5ee4f345479c60224b944c6a650ef1f43` |
| `SI-PAPI-GIZI-v1.4.7-PWA-Hybrid-IndexedDB-Terpadu-Patch.zip` | 924266 | `100644` | `bb0ecf3857031f0bdad0f0a3ca0dcc793172264e` |
| `SI-PAPI-GIZI-v1.4.7-PWA-QA-Staging.zip` | 36463 | `100644` | `a42e3f87d91a7dd979ec0aeba4d471348c3eb96f` |
| `SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Cetak-Patch.zip` | 3213322 | `100644` | `8d45d9fef64576d71c6b94d2531176e70f82bdd6` |
| `SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Kompatibilitas-Patch.zip` | 1174727 | `100644` | `df31101dd1dd7844ea42552b8250bdf3995d27b0` |
| `SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Patch.zip` | 1169378 | `100644` | `7a775af6640a9a419ef765fbc2320694c3f31d09` |
| `SI-PAPI-GIZI-v1.4.7-Staging-Source-For-Production-RC.zip` | 4257265 | `100644` | `5d03f2e7837ea076ab10f6c0bfd8bbb586d8faeb` |
| `SI-PAPI-GIZI-v1.4.7-Status-Gizi-AnakRemaja-Auto-Tab-Staging-Patch.zip` | 106783 | `100644` | `0ca03671c7237824842b5d86a5a88148c9a26532` |
| `SI-PAPI-GIZI-v147-Basis-Kompatibilitas.zip` | 14411 | `100644` | `f2201380dc6fe59564f998ad586d6972ab1cceb1` |
| `SI-PAPI-GIZI-v147-Production-UI-Settings-Candidate.zip` | 33108 | `100644` | `881f407899f9f0c5f3c5c1a084ce3976aa5a41da` |

### Source historis v1.0.0

| Path asal (root repository) | Ukuran (byte) | Mode | Git blob SHA-1 |
|---|---:|---|---|
| `SI-PAPI-GIZI-Cloudflare/cloudflare/.dev.vars.example` | 209 | `100644` | `bddf90c4e2568c2531f8f35671d6d725d8ae9c27` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/.gitignore` | 183 | `100644` | `9aa0438650c2bfb571d5b8f42b5b610ad552f5a1` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/assets/index.html` | 35847 | `100644` | `63614ca84ad2bc2ca583d808c886a15bf1d274a1` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/assets/private/ncp.html` | 99810 | `100644` | `040aec39f25ec43904b748c6f76693160f24f5ad` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/assets/private/status-gizi.html` | 4983844 | `100644` | `ee061f8975843b0081bd7c1c9fb16579dd04aaca` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/docs/header-Pasien.tsv` | 340 | `100644` | `ce02eb32e9b43606bfd2e4f5ca95453bf5442798` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/docs/header-Pengukuran.tsv` | 168 | `100644` | `8771427375321d110069298a818aec033b67a660` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/docs/LICENSE-status-gizi.txt` | 35149 | `100644` | `f288702d2fa16d3cdf0035b15a9fcbc552cd88e7` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/docs/PENGUJIAN.md` | 4761 | `100644` | `f725f681755984f2064a48f7131fe377f225240a` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/package-lock.json` | 70207 | `100644` | `3b7c664e45e3fc853760b4078ac4bfaf03a8ba62` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/package.json` | 315 | `100644` | `b1d690f05abf9da63a3100ca39e3a887690d7465` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/README.md` | 13113 | `100644` | `17341dc2aad31fd6fd9662815c98fb8e039e0ccc` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/auth.js` | 5356 | `100644` | `e2ff865f0a0388a0f82c434e53b33eccaa902206` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/errors.js` | 468 | `100644` | `b375d5bb73b71b97b40244299a396c78865af002` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/google.js` | 2992 | `100644` | `c8048753dad4c0974ef3a8bacc714f5b8849952a` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/schema.js` | 846 | `100644` | `82b66bf3751a76e740d9c7d1ca1fb1667586b4ab` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/sheets.js` | 7359 | `100644` | `aadfd99cc0b9b578ec027ae3dad036a937b42ee6` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/src/worker.js` | 7950 | `100644` | `1dccddf498690feb1a30ef8f5ae5b63f48d01627` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/tests/security.test.js` | 7878 | `100644` | `d34d154e0eb86538409ca7d29910ed30e4a2d70f` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/tests/sheets.test.js` | 2902 | `100644` | `292809b52b92985ab9e793f5d6bd823675983838` |
| `SI-PAPI-GIZI-Cloudflare/cloudflare/wrangler.jsonc` | 844 | `100644` | `d14a9326631761340847b28504f1a8588ade4569` |

### Konfigurasi Wrangler sementara (historis)

| Path asal (root repository) | Ukuran (byte) | Mode | Git blob SHA-1 |
|---|---:|---|---|
| `cloudflare/.wrangler-diagnosis-production-rc-1797936072.jsonc` | 1814 | `100644` | `df7b448a17426c10b8a0c3c24d1c11f3461c9541` |

## SHA-256 (format kompatibel dengan sha256sum)

Daftar di bawah berisi tepat 39 checksum. Pada R4 yang disetujui, gunakan daftar ini dalam salinan backup privat yang menjaga path relatif asal. Salin hanya isi blok `text` ke file checksum pada lokasi pemeriksaan terisolasi; `sha256sum --check` dapat digunakan dari root salinan tersebut. Jangan menjalankan file atau script dari arsip. Ketidakcocokan checksum merupakan STOP; jangan menghapus atau memindahkan sumber.

```text
5f45734156eddcbbafc875d3af4f3d7c862fa02c3fa3375994d4728ccef031a4  SI-PAPI-GIZI-v1.4.5-Pembaruan-Lengkap-Patch.zip
23a79829be2f921669aa4abaa5bd8d049fd882e3cd791eab0ef8cf578fd1722d  SI-PAPI-GIZI-v1.4.5-Pembaruan-Lengkap-Revisi-Patch.zip
d336c94db894bf93f4a6c19edb5fd3f3b429d61eb654d8df2c87a15e38121842  SI-PAPI-GIZI-v1.4.6-Stabilisasi-Patch.zip
b675e20039e4610c6792b748732b7d9c07b4417bb203307736889387602342c3  SI-PAPI-GIZI-v1.4.7-Baseline-11044b9.zip
b933c5f4157825e0493c72e6c33d7d3ca8c412f68bf662a02fdda87953faf9d0  SI-PAPI-GIZI-v1.4.7-Navigasi-Terpadu-Revisi-Patch.zip
53d3bc622a529fbb6dec0d0aa67e2e8e530cbef7f0fc6b12e357d9c5542b2b87  SI-PAPI-GIZI-v1.4.7-Patch-Korektif-Clinical-Label-Release-Safety.zip
b197678dfb722051845aff8d032b18afc03375a1696d25ff68991e139241c36c  SI-PAPI-GIZI-v1.4.7-Pratinjau-Lokal.zip
6d422ccc9ce2265c8a68166b353479a36cb070f1dfb601da1ef60403200aa159  SI-PAPI-GIZI-v1.4.7-Production-RC-Terpadu-Aktif.zip
8e1ab5fb5a260d14546cfb12ae817c6749da17731f2da6300d9b62d0034d14b3  SI-PAPI-GIZI-v1.4.7-PWA-Hybrid-IndexedDB-Terpadu-Patch.zip
8d59d779f69b9dc13c048a8aef38c30573fc5d316dba188075f5c3aaac1f0290  SI-PAPI-GIZI-v1.4.7-PWA-QA-Staging.zip
a9262cd164d6c95316650416c67731e336cb0e2bdf115b21cd805f83a1150743  SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Cetak-Patch.zip
07b6436c3085700f4b6c9c8959302c79e0107a5145592819b5096b747c40690d  SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Kompatibilitas-Patch.zip
db76e635db056ba500baea4ebad8ebd452de13d4bc3712ab36c0d01746422def  SI-PAPI-GIZI-v1.4.7-Revisi-Terpadu-Patch.zip
0c78a3bbcd7cd0cb246785f9d06dd9c36f289156d8fb39afc00ef46df57c19cf  SI-PAPI-GIZI-v1.4.7-Staging-Source-For-Production-RC.zip
16f1f2d8204cebfa36d966a3e55c5c08af932405155523de3abee229a0c63df7  SI-PAPI-GIZI-v1.4.7-Status-Gizi-AnakRemaja-Auto-Tab-Staging-Patch.zip
5ae3cac2a89b08edbaee3b29dad14d41c0c191ba983f9c9611347a5ea09c7d22  SI-PAPI-GIZI-v147-Basis-Kompatibilitas.zip
b1de1ca130bafec7fa5f23266ffdd822104efc75dc4fbee8d4e9c0179f059fa0  SI-PAPI-GIZI-v147-Production-UI-Settings-Candidate.zip
7d73249bd698e2e502d53f891d74edd39da78efbb3202f7641acdd97f2180ce3  SI-PAPI-GIZI-Cloudflare/cloudflare/.dev.vars.example
8a5c571e97fe5da76048d7fd86f5abd19408b4e2e88b99f3d77bd2a8b0dac965  SI-PAPI-GIZI-Cloudflare/cloudflare/.gitignore
ad839aed1ba2f1d9e201b55898b39b4c6bb5edd9e8b606cd1806b44699a6d6b9  SI-PAPI-GIZI-Cloudflare/cloudflare/assets/index.html
9decbe115790c5f5dffc293e39c37977a515ddd1ebb9d8518bc5bb96fccaa386  SI-PAPI-GIZI-Cloudflare/cloudflare/assets/private/ncp.html
83f271c1479f441c17a381840a2d16f90909924552c713ae78dbc9bdeb55b3a7  SI-PAPI-GIZI-Cloudflare/cloudflare/assets/private/status-gizi.html
43346a522f7ad914a7691d3b47707fe50bd2f4e0bea9c02cde7647080ad6597a  SI-PAPI-GIZI-Cloudflare/cloudflare/docs/header-Pasien.tsv
c5f65d57418dc3fd86fcd14eb560d7655ceb81c3ab0caa14765838ae18ed1945  SI-PAPI-GIZI-Cloudflare/cloudflare/docs/header-Pengukuran.tsv
3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986  SI-PAPI-GIZI-Cloudflare/cloudflare/docs/LICENSE-status-gizi.txt
7e52b0fad151392a630bc16e646c49ec0b58fa912ff70d6e23685a80436113df  SI-PAPI-GIZI-Cloudflare/cloudflare/docs/PENGUJIAN.md
f4009cbf02af597632e2c503bb728135426a8a280a328459fd653ec81fe9aa12  SI-PAPI-GIZI-Cloudflare/cloudflare/package-lock.json
f9407f9f0e4843c56dcf1f1dfc97691c9f8cd366dea4d760bd9bb0e0d61af06e  SI-PAPI-GIZI-Cloudflare/cloudflare/package.json
51f5400a767a926a9e848b537973a6e2428ef8716f55f9aed1e5b678cf907f42  SI-PAPI-GIZI-Cloudflare/cloudflare/README.md
6c3950522913665979da6096f94ad3eb951fd254d92b69a34fde127b2a53e319  SI-PAPI-GIZI-Cloudflare/cloudflare/src/auth.js
89dacf23fd3893f4f05fa5e2c5725f5dbd65b7e71fd6aed4652e9567f1166841  SI-PAPI-GIZI-Cloudflare/cloudflare/src/errors.js
d78dd10622325876a965f8f858acff8c2bd24d8241f033214b7d1f793aa2980f  SI-PAPI-GIZI-Cloudflare/cloudflare/src/google.js
3b571ddb781a2b89e6418b01531cd614ad5a3df59c13e491e91b30b51490599b  SI-PAPI-GIZI-Cloudflare/cloudflare/src/schema.js
7915cc657763b7651ed2c28667d39336600adfdc8bce948d16bb8bfebbee2172  SI-PAPI-GIZI-Cloudflare/cloudflare/src/sheets.js
82e5dd4bd4e6654d9229c697ae3075420714764b41d0b431983db5630d4417da  SI-PAPI-GIZI-Cloudflare/cloudflare/src/worker.js
e4e648c4c56ca4d9766f1c651f12d5d75f5006278741af6bcd6f693ae97007d3  SI-PAPI-GIZI-Cloudflare/cloudflare/tests/security.test.js
0341b53bdb4d465391b96e7d81e2734d6a07429b781454dc6b75c97ff8ac3f92  SI-PAPI-GIZI-Cloudflare/cloudflare/tests/sheets.test.js
8633c274b2c6bbf1f478cddfca71db24be028cd751dc1fe34339de6e141fd444  SI-PAPI-GIZI-Cloudflare/cloudflare/wrangler.jsonc
7debde5620c4d90e4b08dbe84db6fd56b7f3690f26b313279d04d61b4632662f  cloudflare/.wrangler-diagnosis-production-rc-1797936072.jsonc
```

## Ketentuan R4/R5 dan risiko residual

- R3 hanya mencatat byte historis yang sudah tracked. Manifest bukan backup fisik terpisah, bukan bukti restore, dan bukan izin pemindahan/penghapusan. R4 harus memverifikasi semua 39 file pada salinan privat yang disetujui, ukuran, SHA-256, path, dan akses yang sesuai.
- Direktori `SI-PAPI-GIZI-Cloudflare/cloudflare/` adalah snapshot historis; jangan digunakan untuk menimpa source kanonik.
- Konfigurasi Wrangler sementara mengarah ke identitas Worker produksi; hanya untuk bukti historis. Jangan digunakan pada deploy, dry-run, atau perubahan binding/flags.
- Arsip pratinjau dan dokumentasi historis memiliki referensi path existing. Sebelum R5, evaluasi ulang referensi dan siapkan rencana pemulihan. Jangan mengubah riwayat Git atau menghapus arsip hanya karena ada isi yang identik.
- Tidak memuat nilai credential, token, private key, data pasien, isi konfigurasi produksi, atau isi file klinis. Manifest tidak memvalidasi ulang keamanan seluruh isi arsip, runtime, atau perhitungan klinis.
- Scope commit R3 adalah satu file manifest ini. Tidak ada perubahan yang diizinkan pada file existing, produksi/staging, database, formula, validasi klinis, workflow CI, konfigurasi keamanan, atau branch main. Tidak ada pengujian aplikasi, deployment, atau merge yang diizinkan.

## Gate penerimaan R3

- [x] Identitas branch/commit sumber dan Git tree diverifikasi.
- [x] 17 ZIP + 21 source historis + 1 konfigurasi sementara tercatat.
- [x] Semua byte terverifikasi terhadap ukuran dan hash blob; SHA-256 lengkap.
- [ ] Backup privat fisik diverifikasi pada R4 (belum dilakukan).
- [ ] Penataan fisik pada R5 (belum dilakukan).
