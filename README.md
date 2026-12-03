# Portal Kependudukan Kepri

Progressive Web App untuk pengelolaan dan penyajian data agregat kependudukan Provinsi Kepulauan Riau.

## Fitur frontend

- Dashboard portal dan sembilan modul: Penduduk, KTP-el, Kartu Keluarga, Kelahiran, KIA, Pendidikan, Usia Sekolah, Perkawinan, dan Kelompok Umur.
- Tampilan detail bidang mengikuti skema Apps Script yang diunggah.
- Viewer data agregat dengan filter tahun, semester, wilayah, ringkasan, grafik, dan ekspor CSV.
- Report Studio untuk file Excel/CSV lokal atau data agregat dari modul:
  - Preview tabel mentah atau rekap.
  - Filter teks dan angka.
  - SUM, COUNT, AVERAGE, MIN, MAX, persentase dari total.
  - Urutan hasil, grafik, ringkasan, logo, judul, periode, sumber, dan identitas instansi.
  - Pengaturan kertas A4/A3/Legal, portrait/landscape dan warna header.
  - Cetak / Save as PDF melalui dialog browser dan ekspor Excel.
- Panel administrator untuk login server-side, CRUD, filter data, ekspor Excel, dan impor massal.
- PWA manifest, service worker, cache app shell, dan workflow GitHub Pages.

## Status integrasi

- Frontend PWA dan workflow publikasi sudah tersedia.
- Data viewer dan panel admin sudah disiapkan untuk berkomunikasi melalui Apps Script Bridge.
- Template backend v2 tersedia di `apps-script/`, tetapi **belum dipasang atau dideploy ke project Apps Script**.
- Dashboard tidak memuat angka contoh sebagai data resmi. Data produksi baru muncul setelah backend diatur dan koneksi berhasil diuji.
- Google Sites dan deployment Apps Script lama tidak diubah oleh repository ini.

## Publikasi GitHub Pages

Workflow ada di `.github/workflows/pages.yml`.

1. Repository Settings → Pages.
2. Build and deployment → Source: GitHub Actions.
3. Setelah workflow selesai, portal tersedia di:
   https://varizreza.github.io/portal-kependudukan-kepri/

## Setup Apps Script Bridge

Baca panduan lengkap di [apps-script/README.md](apps-script/README.md).

Garis besar:
1. Buat project Apps Script uji yang terpisah dari deployment lama.
2. Salin `apps-script/Code.gs` dan `apps-script/Bridge.html`.
3. Isi Script Properties di Apps Script: Spreadsheet ID, username admin, dan password setup sementara.
4. Jalankan `verifyPortalSheets()`. Pastikan sembilan sheet berstatus OK.
5. Jalankan `setupPortalSheets()` hanya bila ada sheet kategori yang hilang, lalu verifikasi ulang.
6. Jalankan `initializePortalAdmin()`.
7. Deploy Web App (Execute as Me; akses Anyone) lalu masukkan URL `/exec` di PWA → Pengaturan → Integrasi Google Apps Script.

Jangan lakukan cutover pada aplikasi lama sebelum backend uji dan seluruh fitur yang diperlukan tervalidasi.

## Keamanan dan privasi

- Repository ini publik. Jangan commit NIK, nomor KK, nama lengkap, alamat rinci, nomor telepon, data mentah, hasil ekspor, password, token, atau Spreadsheet ID privat.
- File Excel/CSV di Report Studio dan impor admin dibaca di browser. Report Studio tidak mengunggah file sumber.
- Endpoint publik backend hanya ditujukan untuk data agregat dan hanya mengembalikan field yang di-whitelist. Pastikan sheet yang dipakai memang tidak berisi data pribadi individu.
- Operasi admin harus memakai sesi yang divalidasi di server. Menyembunyikan tombol frontend bukan kontrol keamanan.
- Jangan menimpa atau menghapus project Apps Script lama sebelum backup, verifikasi skema, dan uji cutover.

## Struktur penting

- `index.html`, `styles.css`, `enhancements.css`, `admin.css`, `bridge.css`: antarmuka.
- `app.js`, `modules.js`, `data-schema.js`: navigasi dan modul data.
- `report-studio.js`: pengolahan laporan lokal dan data modul.
- `admin-panel.js`: panel administrator.
- `bridge-client.js`: client Apps Script Bridge.
- `manifest.webmanifest`, `sw.js`, `icon.svg`: PWA.
- `apps-script/`: template backend dan iframe bridge.

