# Panduan patch Apps Script — PWA full-screen dan Admin

PWA GitHub Pages sudah diperbarui dengan tampilan penuh tanpa sidebar kiri. Agar tombol Login Admin, menu Report Studio, dan Pengaturan Aplikasi muncul di dalam aplikasi Apps Script, terapkan patch HTML/JavaScript yang ada dalam paket ZIP terbaru.

## File yang diperbarui pada Apps Script

- `Index.html`: menambah tombol Login Admin pada navbar aplikasi sumber.
- `Admin.html`: menambah Report Studio dan Pengaturan Aplikasi PWA di dalam `adminPanel`, yang hanya ditampilkan setelah login admin berhasil. Petunjuk password default yang sudah tidak berlaku dihapus.
- `Script.html`: menyembunyikan tombol Login Admin ketika sesi valid dan menambahkan pesan navigasi UI ke PWA. Pesan ini tidak membawa token, password, atau data.

## Alur penggunaan yang dihasilkan

1. Pengunjung membuka PWA; aplikasi Apps Script mengisi layar tanpa sidebar PWA.
2. Pengunjung dapat melihat dashboard publik.
3. Saat ingin mengakses administrasi/pengaturan, klik **Login Admin** pada navbar aplikasi.
4. Login diperiksa oleh Apps Script melalui `verifyLogin()` dan sesi server.
5. Setelah berhasil, buka **Admin → Menu Admin**.
6. Gunakan **Report Studio** untuk pengolahan Excel/CSV dan PDF.
7. Gunakan **Pengaturan Aplikasi** untuk mengganti URL Apps Script PWA pada perangkat tersebut.
8. Pengaturan tema, grafik, tabel, kolom, permintaan data, dan kunjungan tetap berada dalam Admin Panel Apps Script.

## Menerapkan

1. Backup project Apps Script dan Spreadsheet.
2. Unduh paket `PROJECT_PORTAL_DATA_AGREGAT_PWA_LOGIN.zip` yang dilampirkan dalam percakapan.
3. Pada project Apps Script aktif, ganti isi file dengan versi pada paket ZIP. Pertahankan nama file.
4. Jangan jalankan `setupDatabase_()` atau `upgradeDatabaseSchema_()` pada Spreadsheet produksi.
5. Uji Login Admin, perubahan tema/grafik/tabel, CRUD, impor, GIS, permintaan data, ekspor, Report Studio, dan penggantian URL PWA pada salinan/test deployment.
6. Deploy sebagai versi baru. Jangan hapus deployment lama sebelum hasil pengujian diterima.

## Keamanan

Menu Pengaturan Aplikasi dan Report Studio disembunyikan dari area publik PWA dan hanya mempunyai entry point di Admin Panel setelah login. Ini adalah pembatasan navigasi; seluruh operasi yang mengubah data/configuration harus tetap dilindungi oleh validasi token/session pada server Apps Script.
