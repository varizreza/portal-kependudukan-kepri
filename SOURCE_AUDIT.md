# Audit Source Apps Script — ZIP yang benar

Tanggal pemeriksaan: 3 Desember 2026  
Sumber: `PROJECT PORTAL DATA AGREGAT(1).zip`

## Ringkasan

ZIP ini adalah project portal yang jauh lebih lengkap daripada source yang diperiksa sebelumnya. Ada 18 file: Apps Script server (`.gs`), halaman HTML, CSS, JavaScript, dan manifest Apps Script. Pemeriksaan menemukan 220 deklarasi fungsi server dengan 220 nama unik; tidak ditemukan deklarasi fungsi server duplikat.

Aplikasi utamanya dirender oleh `doGet()` melalui `Index.html`, dan sudah mengaktifkan `ALLOWALL` untuk framing. Ini memungkinkan PWA GitHub menjadi pintu masuk dengan memuat aplikasi Apps Script yang sama di iframe, sehingga `google.script.run` dan fungsi-fungsi lama tetap bekerja tanpa dibuat ulang melalui API bridge.

## Sembilan kategori dan struktur sebenarnya

| Kategori | Sheet | Jumlah field | Struktur penting |
|---|---|---:|---|
| Penduduk | Data_Penduduk | 8 | Tahun, semester, kode, wilayah, laki-laki, perempuan, KK |
| KTP-el | Data_KTP | 20 | WKTP, rekam, belum rekam, KTP, belum KTP; masing-masing L/P/total |
| Kepala Keluarga | Data_KK | 8 | KK laki-laki, KK perempuan, total KK |
| Akta Kelahiran | Data_Kelahiran | 16 | Rentang usia, sasaran L/P/JML, memiliki dan belum memiliki akta, persentase |
| KIA | Data_KIA | 15 | Sasaran L/P/JML, memiliki dan belum memiliki KIA, persentase |
| Pendidikan | Data_Pendidikan | 35 | 10 jenjang pendidikan, masing-masing L/P/JML |
| Usia Sekolah | Data_UsiaSekolah | 17 | SD, SMP, SMA, PT; masing-masing L/P/JML |
| Status Kawin | Data_Perkawinan | 13 | Belum kawin, kawin, cerai hidup, cerai mati; L/P |
| Struktur Umur | Data_Umur | 53 | 16 kelompok umur; masing-masing L/P/JML |

Catatan: KTP-el, KK, kelahiran, KIA, pendidikan, usia sekolah, perkawinan, dan umur pada ZIP ini memiliki struktur yang berbeda dari pemetaan yang dibuat berdasarkan ZIP sebelumnya. Pemetaan lama tidak boleh digunakan untuk impor atau penulisan data ke Spreadsheet.

## Modul yang memang sudah ada

- Dashboard dengan pemuatan data bertahap, filter periode, ringkasan, grafik, dan tabel.
- Pengaturan tema, tipe grafik, visibilitas tabel, serta visibilitas kolom.
- Panel administrator, login/session, CRUD, impor Excel, dan penghapusan massal.
- Kategori khusus yang dibuat dari header Excel.
- GIS tematik pada level kabupaten/kota dan kecamatan menggunakan master wilayah.
- Permintaan data publik, upload surat ke Drive, pelacakan permintaan, status permintaan, upload hasil, dan email hasil.
- Statistik pengunjung dan log kunjungan.
- Export database Excel, PDF kategori, export tabel yang sedang ditampilkan, export log, dan backup cache sementara.
- Normalisasi untuk beberapa kategori, termasuk perhitungan total L/P dan persentase dokumen.

## Temuan yang perlu ditangani sebelum operasional

### Kritis — jangan jalankan setupDatabase() di database produksi

Pada `Setup.gs`:

- `setupDatabase()` memanggil `createAdminSheet()` dan `createDataSheets()`.
- `createAdminSheet()` menjalankan `sheet.clear()` pada `AdminAuth` dan membuat akun awal `admin / admin123`.
- `createDataSheets()` memanggil `createOneSheet()`, yang menjalankan `sheet.clear()` pada setiap sheet kategori.
- `upgradeDatabaseSchema()` juga menjalankan `sheet.clear()` lalu menulis ulang skema. Walaupun mencoba memetakan data lama, tetap perlu backup dan uji pada salinan Spreadsheet terlebih dahulu.

Selain berisiko menghapus data, fungsi-fungsi setup tersebut bernama global dan project memakai akses web app `ANYONE_ANONYMOUS`. Fungsi global yang tidak diakhiri underscore dapat dipanggil dari browser melalui `google.script.run`. Karena itu fungsi setup, migrasi, repair, dan otorisasi manual harus diubah menjadi helper privat (akhiran underscore) atau diberi otorisasi server yang tepat. Jangan mengandalkan tombol yang disembunyikan di UI.

### Tinggi — fungsi repair wilayah tidak memiliki pemeriksaan token

`repairKodeDanNamaWilayahDiSheet()` dan alias `repairNamaWilayahDiSheet()` menulis ulang kode dan nama wilayah di seluruh kategori dan tidak meminta token administrator pada implementasinya. Keduanya tidak dipakai sebagai tombol publik pada UI yang diperiksa. Fungsi tersebut harus dibuat privat dengan akhiran underscore sebelum deployment publik dipakai.

### Penting — konfigurasi Spreadsheet pada ZIP adalah placeholder

`APP_CONFIG.spreadsheetId` berisi teks placeholder `MASUKKAN_ID_SPREADSHEET_ANDA`, bukan ID Spreadsheet produksi. Ini terlihat sudah disamarkan di ZIP. ID yang benar harus dikonfigurasi secara privat dalam project Apps Script dan tidak dimasukkan ke repository publik.

### Penting — fungsi publik dan data

Manifest memakai `executeAs: USER_DEPLOYING` dan `access: ANYONE_ANONYMOUS`. Dashboard dan beberapa endpoint memang dimaksudkan untuk membaca agregat secara publik. Pastikan sheet yang dapat dibaca publik hanya berisi statistik agregat dan tidak memiliki NIK, nama lengkap, nomor KK individual, alamat rinci, atau data personal lainnya.

`trackDataRequestByEmail()` mengembalikan status permintaan dan, untuk permintaan selesai yang aksesnya masih berlaku, URL hasil berdasarkan kecocokan email. Perlu uji rate-limit dan risiko enumerasi email sebelum produksi.

Pengaturan `allowedExportEmailDomains` masih berupa array kosong, sehingga kode menerima domain email apa pun yang valid. Isi daftar domain jika pengiriman hasil harus dibatasi.

### Privasi pencatatan pengunjung

Client meminta geolokasi IP ke layanan pihak ketiga `ipapi.co` dan `ipwho.is`, lalu mengirim informasi kunjungan seperti IP, negara/provinsi/kota, perangkat, user agent, dan URL ke Apps Script. Pastikan mekanisme pemberitahuan dan kebijakan retensi sesuai kebutuhan instansi.

## Keputusan migrasi

- Pertahankan Apps Script yang sekarang sebagai aplikasi utama dan backend.
- Gunakan GitHub Pages sebagai shell PWA yang dapat dipasang, lalu tampilkan Web App Apps Script di iframe.
- Tidak perlu membuat backend v2 generik atau mengganti skema database. Template `apps-script/Code.gs` dan bridge dari percobaan ZIP sebelumnya telah dikeluarkan dari rencana migrasi.
- Report Studio tetap menjadi modul tambahan terpisah yang membaca file lokal pada browser.
- Perubahan pada aplikasi Apps Script tetap perlu diterapkan dan dideploy pada project Apps Script; perubahan PWA/Report Studio dapat dipush melalui GitHub.



## Patch keamanan yang disiapkan

Patch lokal (belum diterapkan ke deployment Apps Script produksi) mengubah helper setup, upgrade skema, repair wilayah, accessor Spreadsheet, dan helper autentikasi menjadi fungsi privat berakhiran underscore. `setupDatabase_()` menolak berjalan bila menemukan baris data pada sheet kategori, AdminAuth, atau sheet permintaan data; password awal untuk database baru dibuat acak. `upgradeDatabaseSchema_()` kini memerlukan konfirmasi eksplisit setelah backup. Lihat file `SECURITY_PATCH_NOTES.md` dalam paket ZIP hasil patch.
