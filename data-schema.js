/* Skema bidang portal — disalin dari SCHEMA_KEYS dan SCHEMA_HEADERS pada project Apps Script yang diunggah. */
(function (global) {
  "use strict";
  global.PORTAL_DATA_MODULES = {
    penduduk: {
      title: "Data Penduduk", description: "Agregat jumlah penduduk laki-laki, perempuan, dan kepala keluarga.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["laki","Laki-Laki"],["perempuan","Perempuan"],["kk","Jumlah KK"]],
      note: "Skema backend tidak menyimpan field total. Jumlah penduduk dapat dihitung dari Laki-Laki + Perempuan saat laporan dibuat."
    },
    ktp: {
      title: "Data KTP-el", description: "Agregat jumlah KK, jumlah penduduk, wajib KTP, dan kepemilikan KTP-el.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["jmlKk","Jumlah KK"],["jmlPenduduk","Jumlah Penduduk"],["wajibKtp","Wajib KTP"],["punyaKtp","Punya KTP-el"]]
    },
    kk: {
      title: "Data Kartu Keluarga", description: "Rekapitulasi jumlah kartu keluarga berdasarkan wilayah.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["jml_kk","Jumlah KK"]],
      note: "Nama field database adalah jml_kk. Kode frontend lama menggunakan jmlKk; penyamaan nama diperlukan saat migrasi."
    },
    kelahiran: {
      title: "Data Kelahiran", description: "Agregat anak laki-laki dan perempuan serta kepemilikan dokumen.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["anakLaki","Anak Laki-Laki"],["anakPerempuan","Anak Perempuan"],["memiliki","Sudah Memiliki"],["belum","Belum Memiliki"]]
    },
    kia: {
      title: "Data KIA", description: "Agregat kepemilikan Kartu Identitas Anak menurut jenis kelamin.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["punyaLaki","Sudah Memiliki (L)"],["punyaPrp","Sudah Memiliki (P)"],["blmLaki","Belum Memiliki (L)"],["blmPrp","Belum Memiliki (P)"]]
    },
    pendidikan: {
      title: "Data Pendidikan", description: "Distribusi penduduk berdasarkan jenjang pendidikan.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["tdkSekolah","Tidak/Belum Sekolah"],["blmSD","Belum Tamat SD"],["sd","Tamat SD"],["smp","SLTP"],["sma","SLTA"],["diploma12","Diploma I/II"],["akademiD3","Akademi/D3"],["sarjanaD4S1","Diploma IV/S1"],["strata2","Strata II"],["strata3","Strata III"],["jumlahTotal","Jumlah Total"]]
    },
    usiasekolah: {
      title: "Data Usia Sekolah", description: "Jumlah penduduk menurut kelompok usia sekolah dan jenis kelamin.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["sdL","SD (L)"],["sdP","SD (P)"],["smpL","SMP (L)"],["smpP","SMP (P)"],["smaL","SMA (L)"],["smaP","SMA (P)"],["ptL","Perguruan Tinggi (L)"],["ptP","Perguruan Tinggi (P)"]]
    },
    perkawinan: {
      title: "Data Perkawinan", description: "Distribusi status perkawinan menurut jenis kelamin.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["blmKawinL","Belum Kawin (L)"],["blmKawinP","Belum Kawin (P)"],["kawinL","Kawin (L)"],["kawinP","Kawin (P)"],["ceraiHL","Cerai Hidup (L)"],["ceraiHP","Cerai Hidup (P)"],["ceraiML","Cerai Mati (L)"],["ceraiMP","Cerai Mati (P)"]],
      note: "Backend menyimpan Cerai Hidup dan Cerai Mati terpisah menurut jenis kelamin. Frontend lama menggabungkan masing-masing menjadi satu field."
    },
    umur: {
      title: "Data Kelompok Umur", description: "Distribusi penduduk menurut kelompok umur lima tahunan dan jenis kelamin.",
      fields: [["tahun","Tahun"],["semester","Semester"],["kode","Kode Wilayah"],["wilayah","Wilayah"],["u0_4L","0–4 Tahun (L)"],["u0_4P","0–4 Tahun (P)"],["u5_9L","5–9 Tahun (L)"],["u5_9P","5–9 Tahun (P)"],["u10_14L","10–14 Tahun (L)"],["u10_14P","10–14 Tahun (P)"],["u15_19L","15–19 Tahun (L)"],["u15_19P","15–19 Tahun (P)"],["u20_24L","20–24 Tahun (L)"],["u20_24P","20–24 Tahun (P)"],["u25_29L","25–29 Tahun (L)"],["u25_29P","25–29 Tahun (P)"],["u30_34L","30–34 Tahun (L)"],["u30_34P","30–34 Tahun (P)"],["u35_39L","35–39 Tahun (L)"],["u35_39P","35–39 Tahun (P)"],["u40_44L","40–44 Tahun (L)"],["u40_44P","40–44 Tahun (P)"],["u45_49L","45–49 Tahun (L)"],["u45_49P","45–49 Tahun (P)"],["u50_54L","50–54 Tahun (L)"],["u50_54P","50–54 Tahun (P)"],["u55_59L","55–59 Tahun (L)"],["u55_59P","55–59 Tahun (P)"],["u60_64L","60–64 Tahun (L)"],["u60_64P","60–64 Tahun (P)"],["u65_69L","65–69 Tahun (L)"],["u65_69P","65–69 Tahun (P)"],["u70_74L","70–74 Tahun (L)"],["u70_74P","70–74 Tahun (P)"],["u75_plusL","75 Tahun ke Atas (L)"],["u75_plusP","75 Tahun ke Atas (P)"]]
    }
  };
})(window);
