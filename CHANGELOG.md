# Changelog

Catatan perubahan Portal Data Kependudukan Kepri. Setiap pembaruan fitur, perbaikan, atau perubahan struktur dicatat di bagian paling atas.

## [2026-12-16] - LPP: kolom Excel tepat 11 field dan grafik kombinasi tahunan

### Kolom Admin dan database
- Tabel Admin, form edit, dan pengaturan visibilitas dibatasi pada tepat 11 kolom sumber Excel: `KODE`, `WILAYAH`, enam kolom jumlah penduduk untuk dua periode, `LK_LPP`, `PR_LPP`, dan `JML_LPP`.
- Kolom virtual jumlah data tidak ditambahkan karena akan menduplikasi `JML_LPP`.
- Metadata teknis ID, tahun/semester laporan, serta pasangan periode tidak ditampilkan sebagai kolom data. Metadata digunakan internal untuk CRUD, filter, dan histori; kolom teknis disembunyikan pada sheet database.
- Penambahan baris LPP manual disembunyikan. Data baru dimasukkan melalui impor Excel/CSV agar periode dibaca langsung dari header.

### Import otomatis
- Import membaca dua periode `YYYYMM` dari header Excel, misalnya `202402` → `202501` atau `202502` → `202601`.
- Tahun dan semester laporan diisi otomatis dari periode akhir; contoh `202601` menghasilkan tahun 2026 / Semester I.
- Enam kolom jumlah penduduk dan tiga kolom LPP dipetakan ke 11 field sumber; nilai LPP digunakan apa adanya dan tidak dijumlahkan antarwilayah.
- Antrean impor memungkinkan file ditambahkan satu per satu dari folder berbeda, kemudian disimpan melalui satu tombol **Import Semua**.

### Grafik Dashboard
- Grafik tahunan memakai batang jumlah penduduk pada periode akhir dan garis persentase LPP dengan sumbu Y kiri/kanan terpisah.
- Filter tersedia untuk tingkat wilayah, wilayah spesifik, serta komponen Total/Laki-laki/Perempuan.
- Bila ada beberapa snapshot periode akhir dalam tahun yang sama, periode akhir terbaru dipakai untuk tahun tersebut.

### Pengujian dan distribusi
- Dua workbook Bintan diuji: pasangan periode `202402 → 202501` dan `202502 → 202601`; masing-masing berisi tepat 11 kolom.
- Parser, deteksi periode, pemetaan field, label dinamis kolom Admin, dan grafik kombinasi diperiksa secara lokal.
- Pemeriksaan sintaks seluruh file backend dan blok JavaScript HTML serta integritas ZIP lulus.
- Paket Apps Script terbaru: `PORTAL_KEPRI_APPS_SCRIPT_LPP_11_KOLOM_EXCEL_2026-12-16.zip`.
- Source backend Apps Script lengkap didistribusikan melalui ZIP dan belum disinkronkan ke source code penuh repository publik; integrasi produksi belum dilakukan.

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
