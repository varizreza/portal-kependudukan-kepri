# Changelog

Catatan perubahan Portal Data Kependudukan Kepri. Setiap pembaruan fitur, perbaikan, atau perubahan struktur dicatat di bagian paling atas.

## [2026-12-17] - Konsolidasi CSS dan optimasi startup Service Worker v30

### PWA / GitHub Pages
- Menggabungkan stylesheet shell PWA ke satu aset `app.css`; `index.html` hanya memuat file tersebut.
- Menghapus file CSS lama `styles.css`, `enhancements.css`, dan `portal-frame.css` setelah memastikan tidak ada referensi aktif pada HTML, JavaScript, README, atau workflow repository.
- Preconnect ke `script.google.com` dan `script.googleusercontent.com` dipertahankan tanpa atribut `crossorigin`; entri `dns-prefetch` ganda dihapus.
- Service Worker dinaikkan menjadi `portal-kepri-shell-v30` dan precache menggunakan `app.css`, bukan tiga stylesheet lama.
- Registrasi Service Worker dipindahkan dari event `window.load` ke `DOMContentLoaded` agar tidak menunggu iframe Apps Script selesai dimuat.
- Entri root `./` yang menduplikasi `./index.html` di daftar precache dihapus.
- Strategi navigasi tetap menyajikan shell cache terlebih dahulu, lalu memperbarui cache di latar belakang.

### Pemeriksaan
- Referensi stylesheet aktif diverifikasi: hanya `./app.css` dari `index.html`.
- Ketiga stylesheet lama tidak lagi direferensikan sebelum dihapus.
- Commit optimasi terbaru: `a83bb0e4`; deployment GitHub Pages perlu dipastikan melalui GitHub Actions.

---

## [2026-12-17] - Optimasi startup PWA dan Apps Script (v5.8)

### PWA / GitHub Pages
- Service Worker dinaikkan ke `portal-kepri-shell-v28`; navigasi menyajikan `index.html` dari cache lebih dahulu, lalu memperbarui salinan cache dari jaringan di latar belakang.
- Shell tetap menggunakan cache-first untuk aset statis same-origin.
- `index.html` menambahkan preconnect/dns-prefetch ke origin Google Apps Script untuk mempercepat pembukaan iframe aplikasi sumber.
- GitHub Actions deployment Pages berhasil untuk commit `04474c89`.

### Google Apps Script
- `Index.html`: menunda pemuatan jQuery/Bootstrap dengan `defer`; menghapus Chart.js, SweetAlert2, XLSX, DataTables, dan Leaflet dari jalur blocking awal.
- `Script.html`: menambahkan lazy loader pustaka opsional dengan Promise bersama. Chart.js dimuat setelah tabel/first paint, XLSX ketika impor Excel dipakai, Leaflet saat GIS dibuka, dan DataTables saat tabel diperlukan.
- Menambahkan helper asynchronous `parseExcelFile()` untuk membaca XLSX saat diperlukan.
- Startup pertama hanya mengambil data kategori Dashboard yang aktif melalui `getDashboardPrimaryData()`; ringkasan KK/KTP/KIA dimuat setelah tabel utama tampil melalui `getDashboardSummaryFilteredData()`.
- Pengambilan opsi tahun/semester kategori digabung, sedangkan sinkronisasi jam server, validasi sesi yang hanya diperlukan saat token tersimpan, dan pelacakan pengunjung ditunda.
- `code.gs`: menambahkan endpoint slice data utama dan slice kartu ringkasan; memo versi cache per eksekusi mengurangi pembacaan Script Properties berulang.
- `Utils.gs`: invalidasi cache mereset memo versi data. `Config.gs` dinaikkan ke `5.8 Startup Performance Optimization`.
- Login tetap menangani kondisi tombol ditekan sebelum SweetAlert selesai dimuat.

### Pengujian dan distribusi
- Syntax check: 10 file `.gs` dan blok JavaScript HTML yang diperiksa lulus.
- Smoke test: helper periode membaca range B:C sekali (cache hit tidak membaca ulang); endpoint data utama hanya mengambil kategori aktif; endpoint ringkasan hanya mengambil KK/KTP/KIA.
- Pemeriksaan statis memastikan pustaka berat tidak lagi berada di jalur awal Index.
- Source Apps Script lengkap disediakan terpisah melalui paket `PORTAL_KEPRI_APPS_SCRIPT_OPTIMASI_STARTUP_2026-12-17.zip`; kode backend belum otomatis disinkronkan ke repository publik ini.
- Pengujian dilakukan secara lokal. Waktu buka nyata pada jaringan dan Spreadsheet produksi belum diukur.

---

## [2026-12-16] - LPP: histori per semester dan pembanding rentang periode

### Perubahan struktur Spreadsheet
- Mengubah penyimpanan LPP dari satu baris berisi PERIODE AWAL/PERIODE AKHIR menjadi histori panjang: satu baris per kombinasi KODE + PERIODE (YYYYMM).
- Saat Excel dua-periode diimpor, setiap wilayah dipecah menjadi dua snapshot. Jumlah penduduk dicatat pada periode masing-masing; LK_LPP, PR_LPP, dan JML_LPP dari sumber dilekatkan pada periode akhir pasangan.
- Jika periode yang sama diimpor kembali sebagai periode awal pada file berikutnya, data jumlah penduduk diperbarui tetapi nilai LPP yang sudah ada tetap dipertahankan.
- Impor memakai upsert KODE + PERIODE agar pengunggahan ulang tidak membuat baris ganda.
- Migrasi otomatis disiapkan untuk sheet lama dengan format PERIODE AWAL/PERIODE AKHIR. Data lama dipetakan dahulu sebelum sheet ditulis ulang; nilai LPP lama tetap pada periode akhir.
- Kolom teknis ID, TAHUN, dan SEMESTER tetap internal dan disembunyikan. PERIODE adalah kode waktu yang dibaca dari suffix header Excel, bukan indikator demografi tambahan.

### Dashboard
- Selector Periode awal dan Periode akhir menyediakan pembanding histori lintas semester/periode.
- Grafik merender semua snapshot dalam rentang terpilih: batang untuk jumlah penduduk dan garis untuk LPP sumber, memakai sumbu kiri/kanan terpisah.
- Titik LPP yang belum tersedia tetap kosong/null, bukan disajikan sebagai nol.

### Performa dan cache
- Cache endpoint histori dinaikkan ke V4 untuk menghindari data format lama.
- Migrasi otomatis menginvalidasi cache data aplikasi.
- Fallback migrasi untuk data lama yang sudah menyerupai format histori diperbaiki.

### Pengujian dan distribusi
- Kedua workbook Bintan diuji dan masing-masing menghasilkan 124 snapshot (62 wilayah × 2 periode).
- Uji migrasi format lama, upsert, re-import tanpa duplikasi, pelestarian nilai LPP pada periode yang kembali menjadi periode awal, dan endpoint/cache lulus.
- Semua file Apps Script dan blok JavaScript HTML yang diperiksa lulus syntax check; integritas ZIP lulus.
- Paket Apps Script: `PORTAL_KEPRI_APPS_SCRIPT_LPP_HISTORI_PER_SEMESTER_2026-12-16.zip`.
- Pengujian menggunakan mock Sheet/Cache lokal; deployment dan migrasi Spreadsheet produksi belum dilakukan.

---

## [2026-12-16] - Performa grafik LPP Dashboard

### Perbaikan
- Endpoint `getLajuPertumbuhanDashboardData()` tidak lagi memanggil `getCategoryData()` / `fetchAllData()` yang dapat membaca seluruh kategori kependudukan.
- Backend membaca langsung sheet `Data_LajuPertumbuhan` dalam satu operasi batch dan mengirim hanya field yang diperlukan grafik.
- Data grafik diringkas menjadi satu snapshot periode akhir terbaru per kode wilayah per tahun.
- Hasil ringkas disimpan di Script Cache selama 10 menit dengan key berdasarkan versi cache data agar perubahan CRUD/impor tidak memakai hasil lama.
- Frontend mencegah request histori ganda yang sedang berjalan dan tidak memuat ulang data hanya karena filter tahun/semester Dashboard umum berubah.
- Chart.js tidak dihancurkan/dibuat ulang jika data, wilayah, dan komponen grafik tidak berubah.
- Menambahkan tombol **Muat Ulang** dan informasi jumlah titik, jumlah baris sumber, serta waktu baca server.
- Versi konfigurasi Apps Script dinaikkan menjadi 5.5.

### Pengujian dan distribusi
- Simulasi backend memastikan sheet hanya dibaca sekali pada request awal, request berikutnya mendapat cache hit, dan force refresh membaca ulang.
- Simulasi frontend memastikan request paralel identik dideduplikasi.
- Seluruh file `.gs` dan seluruh blok JavaScript inline yang diperiksa lulus `node --check`; integritas ZIP lulus.
- Paket Apps Script: `PORTAL_KEPRI_APPS_SCRIPT_LPP_PERFORMA_FIX_2026-12-16.zip`.
- Source backend lengkap tetap disediakan melalui paket Apps Script; repository publik ini mencatat perubahan pada `CHANGELOG.md`, sedangkan pengujian Spreadsheet/deployment produksi masih diperlukan.

---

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
