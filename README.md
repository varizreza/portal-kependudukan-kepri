# Portal Kependudukan Kepri

Frontend Progressive Web App untuk Portal Kependudukan Provinsi Kepulauan Riau.

## Fitur versi 0.2.0

- Sembilan modul data kependudukan dipetakan berdasarkan skema Apps Script sumber.
- Detail modul menampilkan daftar bidang dan catatan perbedaan skema frontend/backend lama.
- Report Studio menyediakan filter, SUM/COUNT/AVERAGE/MIN/MAX, pengurutan, logo opsional, pilihan kertas, warna header, ekspor Excel, dan cetak PDF.
- File sumber tetap diproses secara lokal di browser.

## Isi fondasi

- Antarmuka responsif untuk desktop dan perangkat mobile.
- Manifest dan service worker untuk instalasi PWA serta cache app shell.
- Report Generator untuk impor CSV dan Excel.
- Pembacaan, pemilihan kolom, pratinjau, agregasi, dan grafik sederhana dilakukan di browser.
- Cetak / simpan hasil laporan melalui dialog print browser (pilih "Save as PDF").
- Tidak ada data produksi atau kredensial backend di repository ini.

## Mengaktifkan GitHub Pages

Workflow ada di `.github/workflows/pages.yml`.

1. Buka repository Settings → Pages.
2. Pada Build and deployment, pilih Source: GitHub Actions.
3. Setelah workflow berhasil, portal tersedia di:
   https://varizreza.github.io/portal-kependudukan-kepri/

## Keamanan dan batasan

- Jangan commit data penduduk, spreadsheet mentah, hasil ekspor, password, token, Spreadsheet ID privat, atau URL backend yang tidak untuk publik.
- File yang dipilih pada Report Generator diproses lokal pada browser dan tidak diunggah.
- Data pada dashboard merupakan placeholder modul, bukan angka resmi.
- Integrasi Apps Script belum diaktifkan. Sebelum integrasi, seluruh operasi baca/tulis wajib memeriksa otorisasi di server.
- Library SheetJS dimuat dari CDN untuk membaca file Excel; koneksi internet dibutuhkan untuk memuat library tersebut. CSV dapat diproses langsung.

## Tahap berikutnya

1. Audit dan amankan Apps Script yang lama.
2. Siapkan API/bridge terautentikasi untuk PWA.
3. Hubungkan dashboard ke data agregat yang telah disetujui untuk ditampilkan.
4. Tambahkan template laporan resmi, validasi skema dan opsi ekspor.
5. Uji keamanan, hasil agregasi, dan akses sebelum dipakai operasional.


## Deployment

GitHub Pages deployment uses the GitHub Actions workflow in `.github/workflows/pages.yml`.


## Integrasi Google Apps Script v2

Template backend yang aman disiapkan di folder `apps-script/`:
- `Code.gs`: skema asli spreadsheet, data agregat publik, sesi admin, CRUD, dan bulk import.
- `Bridge.html`: bridge iframe dengan pemeriksaan origin.
- `README.md`: langkah setup dan deploy project Apps Script terpisah.

Backend ini belum dipasang ke project produksi. Jangan menimpa Apps Script lama sampai project uji berhasil terhubung dari menu Pengaturan PWA. Kredensial dan Spreadsheet ID wajib berada di Script Properties, bukan di repository.
