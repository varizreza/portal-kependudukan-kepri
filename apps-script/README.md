# Apps Script backend v2 (template)

Folder ini berisi backend pengganti yang disiapkan untuk dihubungkan ke PWA GitHub Pages. Backend ini **belum dipasang atau dideploy** ke project Apps Script produksi.

## Mengapa dibuat sebagai project terpisah

Project lama masih memiliki password bawaan di backend/frontend dan ada fungsi saveDataToServer yang dideklarasikan dua kali. Jangan menimpa deployment lama sebelum backend baru diuji. Buat project Apps Script baru atau salinan project lama untuk tahap uji.

## File

- Code.gs: skema database asli, baca agregat publik, login admin, sesi, CRUD, dan bulk import.
- Bridge.html: iframe bridge yang hanya menerima pesan dari origin https://varizreza.github.io.

## Konfigurasi Script Properties

Di Apps Script → Project Settings → Script Properties, tambahkan:

| Property | Isi |
|---|---|
| PORTAL_SPREADSHEET_ID | ID Spreadsheet yang saat ini dipakai oleh portal lama |
| PORTAL_ADMIN_USERNAME | Username admin baru |
| PORTAL_ADMIN_SETUP_PASSWORD | Password admin baru, minimal 12 karakter |

Jangan letakkan nilai-nilai tersebut di source code atau repository GitHub.

## Setup awal

1. Buat project Apps Script baru.
2. Salin Code.gs sebagai file script dan Bridge.html sebagai file HTML bernama persis Bridge.
3. Tambahkan ketiga Script Properties di atas.
4. Jalankan verifyPortalSheets() dari Apps Script Editor terlebih dahulu. Fungsi ini hanya membaca header dan tidak mengubah data. Pastikan semua kategori berstatus OK.
5. Jika ada sheet berstatus MISSING, jalankan setupPortalSheets(). Fungsi ini hanya membuat sheet kategori yang belum ada; tidak menghapus atau menulis ulang sheet yang sudah ada. Setelah itu jalankan kembali verifyPortalSheets().
6. Jika ada HEADER_MISMATCH, jangan lanjutkan integrasi atau impor. Cocokkan header dengan skema asli dan audit dahulu sebelum mengubah sheet operasional.
7. Jalankan initializePortalAdmin() sekali. Fungsi ini membuat salt dan hash password di Script Properties, lalu menghapus property password sementara PORTAL_ADMIN_SETUP_PASSWORD.
8. Simpan project dan deploy sebagai **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
9. Buat deployment baru dan salin URL Web App yang berakhiran /exec.
10. Buka PWA → Pengaturan → Integrasi Google Apps Script, masukkan URL tersebut, lalu tekan **Simpan & tes koneksi** dan **Uji baca data**.

PWA akan menambahkan parameter bridge=1 secara otomatis.

## Perilaku keamanan

- Endpoint publik hanya mengembalikan field agregat yang didefinisikan pada PORTAL_SCHEMA; sheet AdminAuth dan kolom lain tidak ikut dikirim.
- Kolom id tidak disajikan pada endpoint publik.
- Login diperiksa di server, memakai salt + SHA-256 hash. Password tidak disimpan pada frontend.
- Token admin disimpan sementara di Script Cache (maksimal 4 jam) dan hanya di memori tab browser.
- Save, delete, dan bulk import wajib menyertakan token yang valid.
- Bulk import dibatasi 250 baris per batch.
- Bridge memvalidasi origin parent secara tepat ke https://varizreza.github.io.
- File Excel/CSV untuk Report Studio tetap diproses lokal di browser; bridge tidak menerima file sumber laporan.

## Catatan transisi

- Backend baru tidak membaca sheet AdminAuth lama. Sheet tersebut boleh tetap ada sementara untuk menjaga project lama, tetapi setelah cutover dan verifikasi, hapus kredensial lama admin/admin sesuai prosedur internal.
- Jangan menyalin HASHED_SECRET, password bawaan, atau kode login lama ke PWA publik.
- Sheet sumber harus berisi data agregat. Jangan simpan NIK, nama lengkap, nomor KK, alamat rinci, atau data pribadi individu dalam sheet yang dibuka melalui endpoint publik.
- Project lama dan Google Sites tidak berubah oleh file template ini. Cutover dilakukan setelah URL bridge berhasil diuji dan fitur admin baru siap.


## Verifikasi struktur Spreadsheet

verifyPortalSheets() membandingkan header seluruh sembilan sheet dengan header yang digunakan backend lama. Endpoint baca, tambah, edit, hapus, dan impor juga memeriksa header sebelum menyentuh baris. Pemeriksaan ini mencegah data dibaca dari susunan kolom yang salah. Fungsi verifikasi tidak menulis atau menghapus data.
