# Changelog

Catatan perubahan Portal Data Kependudukan Kepri. Setiap pembaruan fitur, perbaikan, atau perubahan struktur dicatat di bagian paling atas.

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
- Pola periode pada nama file seperti `_202601_` dikenali sebagai Januari 2026 / Semester I.

### File dan distribusi
- Paket kode Apps Script disediakan sebagai `PORTAL_KEPRI_APPS_SCRIPT_LPP_TERBARU_2026-12-16.zip`.
- Perubahan backend Apps Script ini **belum disinkronkan sebagai source code penuh ke repository publik**; repository ini tetap memuat PWA shell dan Report Studio. Paket perlu dipasang dan diuji pada salinan project Apps Script sebelum deployment produksi.

### Pengujian
- Pemeriksaan sintaks source JavaScript/Apps Script dan skrip frontend.
- Pemeriksaan pemetaan header serta parsing angka desimal LPP.
- Validasi integritas arsip ZIP.
- Uji integrasi akhir dengan Spreadsheet dan deployment Apps Script produksi masih diperlukan.

---

