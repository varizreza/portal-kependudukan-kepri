# Changelog

Catatan perubahan Portal Data Kependudukan Kepri. Setiap pembaruan fitur, perbaikan, atau perubahan struktur dicatat di bagian paling atas.

## [2026-12-16] - LPP: deteksi periode otomatis dan grafik kombinasi tahunan

### Kolom LPP
- Tabel Admin, form edit, dan pengaturan visibilitas dibatasi pada tepat 11 field sumber Excel: KODE, WILAYAH, enam kolom jumlah penduduk untuk dua periode, LK_LPP, PR_LPP, dan JML_LPP.
- Kolom teknis ID, TAHUN, SEMESTER, PERIODE AWAL, dan PERIODE AKHIR tidak ditampilkan sebagai data; metadata dipakai internal untuk CRUD, filter, dan histori.
- Kolom metadata teknis disembunyikan pada sheet database agar sebelas kolom sumber tetap menjadi kolom data yang terlihat.
- Kolom virtual jumlah data tidak lagi ditambahkan karena duplikat dengan JML_LPP.
- Penambahan baris LPP manual disembunyikan; data baru dimasukkan melalui Excel/CSV agar pasangan periode terdeteksi dari header.

### Grafik Dashboard
- Grafik tahunan memakai batang jumlah penduduk periode akhir dan garis LPP pada sumbu kanan terpisah.
- Pilihan tingkat wilayah, wilayah, dan komponen Total/Laki-laki/Perempuan dipetakan langsung ke kolom sumber.
- Bila satu tahun memiliki beberapa snapshot, periode akhir terbaru dipakai sebagai titik tahun tersebut.

### Disempurnakan
- Import LPP membaca dua periode YYYYMM dari header Excel sebagai sumber utama, bukan meminta operator mengisi tahun/semester secara manual.
- Tahun dan semester laporan diisi otomatis dari periode akhir; contoh header 202502 dan 202601 menghasilkan laporan tahun 2026 / Semester I.
- Pemetaan kolom periode L/P/JML diperbaiki dan validasi bulan 01–12 diterapkan pada kedua periode.
- Antrean import bertahap diperkuat agar file dapat ditambahkan satu per satu dari folder berbeda, lalu diproses melalui satu tombol Import Semua.
- Tabel Admin dimuat ulang setelah import selesai.

### Grafik Dashboard
- Grafik LPP menggunakan kombinasi batang dan garis: batang menunjukkan jumlah penduduk pada setiap snapshot periode, sedangkan garis menunjukkan persentase LPP pada periode akhir.
- Jumlah penduduk menggunakan sumbu Y kiri dan persentase LPP menggunakan sumbu Y kanan.
- Disediakan filter tingkat wilayah, wilayah spesifik, serta komponen Total/Laki-laki/Perempuan.
- Grafik merangkai semua pasangan periode historis yang tersedia. Satu file contoh dengan dua periode akan menampilkan dua snapshot populasi dan satu nilai laju pada periode akhir; unggahan periode selanjutnya akan menambah riwayat.

### Pengujian dan distribusi
- Parser aktual diuji dengan contoh workbook Bintan: 202502 → 202601, tahun 2026 / Semester I, penduduk awal 184631, penduduk akhir 186644, dan JML_LPP 0,54%.
- Pemeriksaan sintaks backend dan JavaScript frontend serta integritas ZIP lulus.
- Paket Apps Script terbaru disediakan sebagai `PORTAL_KEPRI_APPS_SCRIPT_LPP_TREND_OTOMATIS_2026-12-16.zip`.
- Source backend lengkap tetap didistribusikan melalui paket Apps Script; repository ini berisi PWA shell/Report Studio dan catatan perubahan, bukan keseluruhan project Apps Script.
- Pengujian integrasi terhadap Spreadsheet dan deployment produksi masih perlu dilakukan.


---

## [2026-12-16] - Laju Pertumbuhan Penduduk (LPP)

### Ditambahkan
- Menambahkan kategori data **Laju Pertumbuhan Penduduk** pada paket backend Google Apps Script.
- Menyiapkan struktur penyimpanan tersendiri menggunakan sheet `Data_LajuPertumbuhan`.
- Menambahkan pemetaan kolom sumber Excel: `KODE`, `WILAYAH`, jumlah penduduk periode pembanding dan periode terbaru, serta `LK_LPP`, `PR_LPP`, dan `JML_LPP`.
- Menambahkan menu/dukungan pengelolaan LPP pada Admin melalui skema kategori.
- Menambahkan visualisasi grafik LPP pada Dashboard utama, dengan pilihan komponen laki-laki, perempuan, dan total serta tingkat wilayah.

### Catatan data
- Angka laju pertumbuhan diambil dari kolom LPP pada sumber; persentase tidak dijumlahkan antarwilayah.
- Untuk agregasi kecamatan/kabupaten, gunakan baris agregat pada sumber, bukan menjumlahkan persentase desa/kelurahan.
- Kode periode YYYYMM pada header sumber, seperti `202601`, dikenali sebagai Januari 2026 / Semester I.

### File dan distribusi
- Paket kode Apps Script awal disediakan sebagai `PORTAL_KEPRI_APPS_SCRIPT_LPP_TERBARU_2026-12-16.zip`.
- Perubahan backend Apps Script ini **belum disinkronkan sebagai source code penuh ke repository publik**; repository ini tetap memuat PWA shell dan Report Studio. Paket perlu dipasang dan diuji pada salinan project Apps Script sebelum deployment produksi.

### Pengujian
- Pemeriksaan sintaks source JavaScript/Apps Script dan skrip frontend.
- Pemeriksaan pemetaan header serta parsing angka desimal LPP.
- Validasi integritas arsip ZIP.
- Uji integrasi akhir dengan Spreadsheet dan deployment Apps Script produksi masih diperlukan.

---
