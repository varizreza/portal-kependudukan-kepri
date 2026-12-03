(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const state = { rows: [], headers: [], file: null, importFiles: [], workbooks: [], reportRows: [], reportHeaders: [], logo: "", activeDatasetKey: "", adminSource: null, adminSourcePending: null, reportHierarchy: null, layout: { header: [], footer: [] } };
  const nf = new Intl.NumberFormat("id-ID");
  let toastTimer;
  let xlsxLoaderPromise = null;
  const XLSX_CDN_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  const SAVED_DB_NAME = "portal-kepri-report-studio";
  const SAVED_DB_VERSION = 2;
  const SAVED_STORE_NAME = "districtFiles";
  const SAVED_BLOB_STORE_NAME = "originalFiles";
  const LAST_DATASET_KEY = "portal_kepri_report_last_dataset_v1";
  let savedDbPromise = null;
  let savedRecordsCache = [];

  function openSavedDatabase() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("Browser ini tidak mendukung penyimpanan lokal IndexedDB."));
    if (savedDbPromise) return savedDbPromise;

    savedDbPromise = new Promise(function (resolve, reject) {
      const request = indexedDB.open(SAVED_DB_NAME, SAVED_DB_VERSION);
      request.onupgradeneeded = function (event) {
        const db = request.result;
        let store;
        if (!db.objectStoreNames.contains(SAVED_STORE_NAME)) {
          store = db.createObjectStore(SAVED_STORE_NAME, { keyPath: "id" });
          store.createIndex("datasetKey", "datasetKey", { unique: false });
          store.createIndex("importedAt", "importedAt", { unique: false });
        } else {
          store = request.transaction.objectStore(SAVED_STORE_NAME);
        }
        let blobStore;
        if (!db.objectStoreNames.contains(SAVED_BLOB_STORE_NAME)) {
          blobStore = db.createObjectStore(SAVED_BLOB_STORE_NAME, { keyPath: "id" });
        } else {
          blobStore = request.transaction.objectStore(SAVED_BLOB_STORE_NAME);
        }

        // Migrasi aman untuk record versi lama yang menyimpan Blob pada satu object store.
        if (event.oldVersion > 0 && event.oldVersion < 2) {
          const cursorRequest = store.openCursor();
          cursorRequest.onsuccess = function () {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const value = cursor.value;
            if (value && value.originalBlob) {
              blobStore.put({ id: value.id, blob: value.originalBlob, sourceFileName: value.sourceFileName });
              delete value.originalBlob;
              cursor.update(value);
            }
            cursor.continue();
          };
        }
      };
      request.onsuccess = function () {
        const db = request.result;
        db.onversionchange = function () { db.close(); savedDbPromise = null; };
        resolve(db);
      };
      request.onerror = function () {
        savedDbPromise = null;
        reject(request.error || new Error("Penyimpanan lokal gagal dibuka."));
      };
      request.onblocked = function () {
        savedDbPromise = null;
        reject(new Error("Penyimpanan lokal sedang dipakai tab lain. Tutup tab Portal lainnya lalu coba lagi."));
      };
    });
    return savedDbPromise;
  }

  function transactionDone(transaction) {
    return new Promise(function (resolve, reject) {
      transaction.oncomplete = function () { resolve(true); };
      transaction.onerror = function () { reject(transaction.error || new Error("Transaksi penyimpanan gagal.")); };
      transaction.onabort = function () { reject(transaction.error || new Error("Penyimpanan dibatalkan browser.")); };
    });
  }

  async function getAllSavedRecords() {
    const db = await openSavedDatabase();
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(SAVED_STORE_NAME, "readonly");
      const request = transaction.objectStore(SAVED_STORE_NAME).getAll();
      request.onsuccess = function () { resolve(request.result || []); };
      request.onerror = function () { reject(request.error || new Error("Daftar file tersimpan gagal dibaca.")); };
    });
  }

  function deriveDatasetInfo(fileName) {
    const base = String(fileName || "").replace(/\.[^.]+$/, "");
    const suffix = base.match(/_(\d{4})_([A-Za-z][A-Za-z0-9-]*)$/i);
    const automaticLabel = suffix ? base.slice(0, suffix.index) : base;
    const manualLabel = $("datasetLabelInput") ? $("datasetLabelInput").value.trim() : "";
    const label = manualLabel || automaticLabel || base || "Dataset Kependudukan";
    return { key: normalizeHeader(label), label: label };
  }

  function makeSavedRecord(entry, datasetInfo) {
    const regionIdentity = entry.regionCode || entry.regionName || entry.file.name;
    const safeRegionKey = normalizeHeader(regionIdentity) || normalizeHeader(entry.file.name);
    return {
      id: datasetInfo.key + "::" + safeRegionKey,
      datasetKey: datasetInfo.key,
      datasetLabel: datasetInfo.label,
      sourceFileName: entry.file.name,
      regionName: entry.regionName || "",
      regionCode: entry.regionCode || "",
      headers: entry.headers.slice(),
      rows: entry.rows,
      rowCount: entry.rows.length,
      fileSize: entry.file.size || 0,
      fileType: entry.file.type || "application/octet-stream",
      originalBlob: entry.file.slice(0, entry.file.size, entry.file.type || "application/octet-stream"),
      importedAt: Date.now()
    };
  }

  async function saveImportedRecords(records) {
    const db = await openSavedDatabase();
    const transaction = db.transaction([SAVED_STORE_NAME, SAVED_BLOB_STORE_NAME], "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(SAVED_STORE_NAME);
    const blobStore = transaction.objectStore(SAVED_BLOB_STORE_NAME);
    records.forEach(function (record) {
      const metadata = Object.assign({}, record);
      delete metadata.originalBlob;
      store.put(metadata);
      blobStore.put({
        id: record.id,
        blob: record.originalBlob,
        sourceFileName: record.sourceFileName
      });
    });
    await done;

    try {
      if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
    } catch (error) {
      // IndexedDB tetap tersimpan walau browser tidak memberikan status persistent.
    }
  }

  async function deleteSavedRecordsByDataset(datasetKey) {
    const db = await openSavedDatabase();
    const transaction = db.transaction([SAVED_STORE_NAME, SAVED_BLOB_STORE_NAME], "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(SAVED_STORE_NAME);
    const blobStore = transaction.objectStore(SAVED_BLOB_STORE_NAME);
    const request = store.index("datasetKey").openCursor(IDBKeyRange.only(datasetKey));
    request.onsuccess = function () {
      const cursor = request.result;
      if (cursor) {
        blobStore.delete(cursor.value.id);
        cursor.delete();
        cursor.continue();
      }
    };
    await done;
  }

  async function deleteSavedRecord(id) {
    const db = await openSavedDatabase();
    const transaction = db.transaction([SAVED_STORE_NAME, SAVED_BLOB_STORE_NAME], "readwrite");
    const done = transactionDone(transaction);
    transaction.objectStore(SAVED_STORE_NAME).delete(id);
    transaction.objectStore(SAVED_BLOB_STORE_NAME).delete(id);
    await done;
  }

  async function getSavedOriginalBlob(id) {
    const db = await openSavedDatabase();
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(SAVED_BLOB_STORE_NAME, "readonly");
      const request = transaction.objectStore(SAVED_BLOB_STORE_NAME).get(id);
      request.onsuccess = function () {
        resolve(request.result ? request.result.blob : null);
      };
      request.onerror = function () {
        reject(request.error || new Error("File asli gagal dibaca dari penyimpanan."));
      };
    });
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(0) + " KB";
    return (value / 1024 / 1024).toFixed(1) + " MB";
  }

  function formatStoredDate(value) {
    if (!value) return "Tanggal tidak diketahui";
    return new Date(value).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  }

  function groupSavedRecords(records) {
    const groups = new Map();
    records.forEach(function (record) {
      if (!groups.has(record.datasetKey)) {
        groups.set(record.datasetKey, {
          key: record.datasetKey,
          label: record.datasetLabel || record.datasetKey,
          records: [],
          latest: 0,
          rowCount: 0,
          bytes: 0
        });
      }
      const group = groups.get(record.datasetKey);
      group.records.push(record);
      group.latest = Math.max(group.latest, Number(record.importedAt) || 0);
      group.rowCount += Number(record.rowCount) || 0;
      group.bytes += Number(record.fileSize) || 0;
    });
    return Array.from(groups.values()).sort(function (a, b) { return b.latest - a.latest; });
  }

  function renderSavedFileList(datasetKey) {
    const target = $("savedDatasetFiles");
    if (!target) return;
    const records = savedRecordsCache.filter(function (record) { return record.datasetKey === datasetKey; })
      .sort(function (a, b) { return String(a.regionName || a.sourceFileName).localeCompare(String(b.regionName || b.sourceFileName), "id"); });

    if (!records.length) {
      target.innerHTML = '<p class="saved-empty">Belum ada file tersimpan dalam kelompok ini.</p>';
      return;
    }
    target.innerHTML = records.map(function (record) {
      const region = record.regionName || record.regionCode || "Wilayah belum terdeteksi";
      return '<div class="saved-file-row">' +
        '<div class="saved-file-main"><b>' + esc(region) + '</b><span>' + esc(record.sourceFileName) + '</span><small>' +
        nf.format(record.rowCount || 0) + ' baris · ' + formatBytes(record.fileSize) + ' · ' + esc(formatStoredDate(record.importedAt)) +
        '</small></div><div class="saved-file-actions">' +
        '<button type="button" class="btn btn-outline btn-small" data-download-file="' + esc(record.id) + '">Unduh asli</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-delete-file="' + esc(record.id) + '" aria-label="Hapus file">Hapus</button>' +
        '</div></div>';
    }).join("");
  }

  async function updateStorageStatus() {
    const target = $("storageStatus");
    if (!target) return;
    try {
      if (!navigator.storage || !navigator.storage.estimate) {
        target.textContent = "File tersimpan di IndexedDB browser ini. Informasi kapasitas tidak tersedia.";
        return;
      }
      const estimate = await navigator.storage.estimate();
      const usage = formatBytes(estimate.usage || 0);
      const quota = estimate.quota ? formatBytes(estimate.quota) : "tidak diketahui";
      let persistence = "";
      if (navigator.storage.persisted) {
        const persisted = await navigator.storage.persisted();
        persistence = persisted ? " · penyimpanan dipertahankan browser" : " · browser masih dapat menghapus data lokal saat ruang sangat terbatas";
      }
      target.textContent = "Penyimpanan browser terpakai " + usage + " dari perkiraan " + quota + persistence + ".";
    } catch (error) {
      target.textContent = "Data disimpan di browser ini. Status kapasitas tidak dapat dibaca.";
    }
  }

  async function refreshSavedDatasets(preferredKey) {
    const select = $("savedDatasetSelect");
    if (!select) return;
    try {
      savedRecordsCache = await getAllSavedRecords();
      const groups = groupSavedRecords(savedRecordsCache);
      select.innerHTML = '<option value="">Pilih kelompok data tersimpan...</option>' + groups.map(function (group) {
        const label = group.label.replace(/[_-]+/g, " ");
        return '<option value="' + esc(group.key) + '">' + esc(label) + ' · ' +
          group.records.length + ' file · ' + nf.format(group.rowCount) + ' baris</option>';
      }).join("");

      const targetKey = preferredKey || state.activeDatasetKey || "";
      if (targetKey && groups.some(function (group) { return group.key === targetKey; })) {
        select.value = targetKey;
      } else if (groups.length) {
        select.value = groups[0].key;
      }
      const selectedKey = select.value;
      renderSavedFileList(selectedKey);

      const info = $("savedDatasetInfo");
      if (info) {
        const selected = groups.find(function (group) { return group.key === selectedKey; });
        info.textContent = selected
          ? selected.records.length + " file tersimpan · " + nf.format(selected.rowCount) + " baris · " + formatBytes(selected.bytes) + " · terakhir diperbarui " + formatStoredDate(selected.latest)
          : savedRecordsCache.length ? savedRecordsCache.length + " file tersimpan. Pilih kelompok data untuk menggunakannya." : "Belum ada dataset tersimpan. File yang diunggah akan disimpan otomatis pada perangkat ini.";
      }
      const loadButton = $("loadSavedDatasetBtn");
      const deleteButton = $("deleteSavedDatasetBtn");
      if (loadButton) loadButton.disabled = !selectedKey;
      if (deleteButton) deleteButton.disabled = !selectedKey;
      await updateStorageStatus();
    } catch (error) {
      const info = $("savedDatasetInfo");
      if (info) info.textContent = error.message || "Penyimpanan lokal tidak dapat dibuka.";
      const status = $("storageStatus");
      if (status) status.textContent = "Penyimpanan lokal tidak tersedia di browser ini.";
    }
  }

  function applySavedRecords(records, quiet) {
    if (!records || !records.length) throw new Error("Tidak ada file tersimpan pada kelompok data ini.");
    const allHeaders = [];
    records.forEach(function (record) {
      (record.headers || []).forEach(function (header) {
        if (allHeaders.indexOf(header) === -1) allHeaders.push(header);
      });
    });
    ["Kabupaten/Kota (Sumber)", "Kode Kab/Kota (Sumber)", "Tingkat Wilayah", "File Sumber", "Wilayah Lengkap"].forEach(function (header) {
      if (allHeaders.indexOf(header) === -1) allHeaders.push(header);
    });

    state.headers = allHeaders;
    state.reportHierarchy = null;
    state.rows = records.reduce(function (result, record) {
      (record.rows || []).forEach(function (row) {
        const aligned = {};
        allHeaders.forEach(function (header) { aligned[header] = row[header] == null ? "" : row[header]; });
        result.push(aligned);
      });
      return result;
    }, []);
    state.importFiles = records.map(function (record) { return record.sourceFileName; });
    state.file = {
      name: records.length + " file tersimpan",
      files: records.map(function (record) { return record.sourceFileName; })
    };
    state.activeDatasetKey = records[0].datasetKey;
    $("fileInfo").hidden = false;
    $("fileInfo").textContent = records.length + " file kabupaten/kota dipulihkan dari penyimpanan browser · " +
      nf.format(state.rows.length) + " baris data.";
    $("sheetArea").hidden = true;
    $("headerArea").hidden = true;
    if ($("datasetLabelInput")) $("datasetLabelInput").value = records[0].datasetLabel || "";
    updateColumnMappings();
    $("previewPanel").hidden = true;
    $("previewBtn").disabled = !state.rows.length;
    try { localStorage.setItem(LAST_DATASET_KEY, state.activeDatasetKey); } catch (error) {}
    if (!quiet) notify("Dataset tersimpan berhasil dimuat kembali.");
  }

  async function loadSavedDataset(datasetKey, quiet) {
    const all = await getAllSavedRecords();
    const records = all.filter(function (record) { return record.datasetKey === datasetKey; });
    applySavedRecords(records, quiet);
    await refreshSavedDatasets(datasetKey);
  }

  async function initializeSavedDatasets() {
    await refreshSavedDatasets();
    if (window.__PORTAL_ADMIN_SOURCE_CONTEXT) return;
    let lastKey = "";
    try { lastKey = localStorage.getItem(LAST_DATASET_KEY) || ""; } catch (error) {}
    const groups = groupSavedRecords(savedRecordsCache);
    const chosen = groups.find(function (group) { return group.key === lastKey; }) || groups[0];
    if (chosen) {
      try {
        await loadSavedDataset(chosen.key, true);
        if ($("savedDatasetSelect")) $("savedDatasetSelect").value = chosen.key;
      } catch (error) {
        const info = $("savedDatasetInfo");
        if (info) info.textContent = error.message || "Dataset tersimpan gagal dipulihkan.";
      }
    }
  }

  async function downloadOriginalFile(recordId) {
    const record = savedRecordsCache.find(function (item) { return item.id === recordId; });
    if (!record) return;
    try {
      const blob = await getSavedOriginalBlob(recordId);
      if (!blob) throw new Error("File asli tidak ditemukan. Data terstruktur masih dapat digunakan untuk laporan.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = record.sourceFileName || "data-kependudukan.xlsx";
      link.click();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    } catch (error) {
      notify(error.message || "File asli gagal diunduh.");
    }
  }

  function setAdminSourceStatus(message, isError) {
    const node = $("adminSourceStatus");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("error", !!isError);
    node.classList.toggle("notice-success", !isError && !!message);
  }

  function fillSelectOptions(select, items, placeholder, selected) {
    if (!select) return;
    const options = ['<option value="">' + esc(placeholder || "Pilih...") + '</option>'];
    (items || []).forEach(function (item) {
      const value = typeof item === "object" ? item.key : item;
      const label = typeof item === "object" ? (item.title || item.label || item.key) : item;
      options.push('<option value="' + esc(value) + '">' + esc(label) + '</option>');
    });
    select.innerHTML = options.join("");
    if (selected && Array.from(select.options).some(function (option) { return option.value === String(selected); })) {
      select.value = String(selected);
    }
  }

  function getAdminSourceFiltersFromUI() {
    return {
      category: $("adminSourceCategory") ? $("adminSourceCategory").value : "",
      tahun: $("adminSourceYear") ? $("adminSourceYear").value : "",
      semester: $("adminSourceSemester") ? $("adminSourceSemester").value : "",
      rentangUsiaAkta: $("adminSourceAgeRange") ? $("adminSourceAgeRange").value : ""
    };
  }

  function updateAdminSourceAgeVisibility() {
    const wrapper = $("adminSourceAgeRangeWrap");
    const category = $("adminSourceCategory") ? $("adminSourceCategory").value : "";
    if (wrapper) wrapper.hidden = category !== "kelahiran";
  }

  function deriveAdminRegionRows(sourceRows) {
    const rootNames = Object.create(null);
    const districtNames = Object.create(null);
    (sourceRows || []).forEach(function (row) {
      const code = String(row.kode || row.kode_wilayah || "").replace(/\D/g, "");
      const areaName = String(row.wilayah || row.nama_wilayah || "").trim();
      if (code.length === 4) rootNames[code] = areaName;
      if (code.length === 6) districtNames[code] = areaName;
    });

    return (sourceRows || []).map(function (sourceRow) {
      const row = Object.assign({}, sourceRow || {});
      const code = String(row.kode || row.kode_wilayah || "").replace(/\D/g, "");
      const rootCode = code.length >= 4 ? code.slice(0, 4) : "";
      const districtCode = code.length >= 6 ? code.slice(0, 6) : "";
      let level = "Lainnya";
      if (code.length === 4) level = "Kabupaten/Kota";
      else if (code.length === 6) level = "Kecamatan";
      else if (code.length > 6) level = "Desa/Kelurahan";

      const areaName = String(row.wilayah || row.nama_wilayah || "").trim();
      const rootName = rootNames[rootCode] || (level === "Kabupaten/Kota" ? areaName : "");
      const districtName = level === "Kecamatan" ? areaName :
        (level === "Desa/Kelurahan" ? (districtNames[districtCode] || "") : "");
      row["Kabupaten/Kota (Sumber)"] = rootName;
      row["Kode Kab/Kota (Sumber)"] = rootCode;
      row["Kecamatan (Induk)"] = districtName;
      row["Kode Kecamatan (Induk)"] = districtCode;
      row["Tingkat Wilayah"] = level;
      row["Wilayah Lengkap"] = areaName && rootName && areaName.toLocaleUpperCase("id") !== rootName.toLocaleUpperCase("id")
        ? areaName + " — " + rootName
        : (areaName || rootName || "");
      row["File Sumber"] = "Spreadsheet Admin";

      const laki = parseNumber(row.laki);
      const perempuan = parseNumber(row.perempuan);
      if (laki !== null && perempuan !== null) row["Jumlah Penduduk"] = laki + perempuan;
      return row;
    });
  }

  function preferredAdminMeasure(category, numericHeaders) {
    const preferences = {
      penduduk: ["jumlahpenduduk", "kk"],
      kk: ["jmlkk", "kk_laki"],
      ktp: ["wktp", "rekam", "ktp"],
      kia: ["jml", "mmlk"],
      kelahiran: ["jml", "mmlk"],
      pendidikan: ["tdkblmsekolahjml", "sltpjml", "slta_jml"],
      usiasekolah: ["sdjml", "smpjml", "smajml", "ptjml"],
      perkawinan: ["kawinl", "blmkawinl"],
      umur: ["u0_4jml", "u5_9jml"]
    };
    const preferred = (preferences[category] || []).map(normalizeHeader);
    for (let i = 0; i < preferred.length; i++) {
      const match = numericHeaders.find(function (header) {
        return normalizeHeader(header) === preferred[i];
      });
      if (match) return match;
    }
    return "";
  }

  function applyAdminSourceData(payload) {
    const sourceRows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!sourceRows.length) {
      clearCurrentDatasetView();
      setAdminSourceStatus("Tidak ditemukan data pada kategori dan periode yang dipilih di Spreadsheet Admin.", true);
      throw new Error("Tidak ada baris data untuk kategori dan periode tersebut.");
    }

    const category = payload.category || state.adminSource.filters.category;
    const filters = payload.filters || state.adminSource.filters;
    const rows = deriveAdminRegionRows(sourceRows);
    const headers = [];
    rows.forEach(function (row) {
      Object.keys(row).forEach(function (header) {
        if (headers.indexOf(header) === -1) headers.push(header);
      });
    });

    state.rows = rows;
    state.headers = headers;
    state.file = {
      name: "Data Admin — " + (payload.categoryTitle || category) + " — " + filters.tahun + " " + filters.semester
    };
    state.importFiles = [];
    state.workbooks = [];
    state.reportRows = [];
    state.reportHeaders = [];
    state.activeDatasetKey = "";
    state.adminSource.filters = filters;
    state.reportHierarchy = null;

    $("fileInfo").hidden = false;
    $("fileInfo").textContent = nf.format(rows.length) + " baris dibaca langsung dari Spreadsheet Admin · " +
      (payload.categoryTitle || category) + " · " + filters.tahun + " " + filters.semester +
      ". Data tidak disalin ke penyimpanan lokal.";
    $("sheetArea").hidden = true;
    $("headerArea").hidden = true;
    if ($("datasetLabelInput")) $("datasetLabelInput").value = "";
    updateColumnMappings();

    const numericHeaders = state.headers.filter(function (header) {
      return !["id", "tahun", "semester", "kode", "wilayah"].includes(normalizeHeader(header)) &&
        state.rows.some(function (row) { return parseNumber(row[header]) !== null; });
    });
    const measure = preferredAdminMeasure(category, numericHeaders);
    if (measure && $("measureBy")) $("measureBy").value = measure;

    if ($("levelFilter")) {
      $("levelFilter").value = rows.some(function (row) { return row["Tingkat Wilayah"] === "Kabupaten/Kota"; })
        ? "Kabupaten/Kota"
        : (rows.some(function (row) { return row["Tingkat Wilayah"] === "Kecamatan"; }) ? "Kecamatan" : "semua");
    }
    if ($("groupBy") && state.headers.indexOf("Kabupaten/Kota (Sumber)") !== -1) {
      $("groupBy").value = $("levelFilter") && $("levelFilter").value === "Kabupaten/Kota"
        ? "Kabupaten/Kota (Sumber)"
        : "Wilayah Lengkap";
    }

    $("previewPanel").hidden = true;
    $("previewBtn").disabled = false;
    $("reportMode").value = "aggregate";
    $("reportTitle").value = "DATA " + String(payload.categoryTitle || category).toUpperCase() + " PROVINSI KEPULAUAN RIAU";
    $("period").value = filters.semester + " Tahun " + filters.tahun;
    $("sourceNote").value = "Sumber: Database Portal Kependudukan Kepri (Spreadsheet Admin)";
    setAdminSourceStatus(
      "Terhubung · " + (payload.categoryTitle || category) + " · " + filters.tahun + " " + filters.semester +
      " · " + nf.format(rows.length) + " baris. Data dibaca langsung dari Spreadsheet, tidak diunggah atau disimpan ulang.",
      false
    );
  }

  function receiveAdminSourceResponse(payload) {
    const pending = state.adminSourcePending;
    if (!pending) return false;
    if (payload && payload.requestId && payload.requestId !== pending.requestId) return false;

    clearTimeout(pending.timeout);
    if (pending.script && pending.script.parentNode) pending.script.parentNode.removeChild(pending.script);
    state.adminSourcePending = null;

    if (!payload || payload.status !== "success") {
      const error = new Error(payload && payload.message ? payload.message : "Data dari Admin gagal dibaca.");
      setAdminSourceStatus(error.message, true);
      pending.reject(error);
      return false;
    }

    try {
      applyAdminSourceData(payload);
      pending.resolve(payload);
      notify("Data dari Admin berhasil dimuat.");
      return true;
    } catch (error) {
      setAdminSourceStatus(error.message, true);
      pending.reject(error);
      return false;
    }
  }

  function requestAdminSourceData(filters) {
    if (!state.adminSource || !state.adminSource.apiUrl || !state.adminSource.sessionKey) {
      return Promise.reject(new Error("Belum ada sesi baca data Admin. Buka Report Studio melalui Menu Admin."));
    }
    if (!filters.tahun || !filters.semester) {
      return Promise.reject(new Error("Pilih tahun dan semester data terlebih dahulu."));
    }

    if (state.adminSourcePending) {
      const old = state.adminSourcePending;
      clearTimeout(old.timeout);
      if (old.script && old.script.parentNode) old.script.parentNode.removeChild(old.script);
      old.reject(new Error("Permintaan sebelumnya digantikan oleh pilihan filter terbaru."));
      state.adminSourcePending = null;
    }

    const requestId = "rs_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
    const script = document.createElement("script");
    script.async = true;

    const endpoint = new URL(state.adminSource.apiUrl);
    endpoint.searchParams.set("action", "reportStudioData");
    endpoint.searchParams.set("session", state.adminSource.sessionKey);
    endpoint.searchParams.set("requestId", requestId);
    endpoint.searchParams.set("category", filters.category || "penduduk");
    endpoint.searchParams.set("tahun", filters.tahun);
    endpoint.searchParams.set("semester", filters.semester);
    if (filters.rentangUsiaAkta) endpoint.searchParams.set("rentangUsiaAkta", filters.rentangUsiaAkta);
    endpoint.searchParams.set("_", String(Date.now()));
    script.src = endpoint.toString();

    return new Promise(function (resolve, reject) {
      const timeout = window.setTimeout(function () {
        if (state.adminSourcePending && state.adminSourcePending.requestId === requestId) {
          state.adminSourcePending = null;
          if (script.parentNode) script.parentNode.removeChild(script);
          const error = new Error("Server Admin tidak membalas permintaan data. Periksa deployment Apps Script dan coba lagi.");
          setAdminSourceStatus(error.message, true);
          reject(error);
        }
      }, 35000);

      state.adminSourcePending = {
        requestId: requestId,
        script: script,
        timeout: timeout,
        resolve: resolve,
        reject: reject
      };
      script.onerror = function () {
        if (!state.adminSourcePending || state.adminSourcePending.requestId !== requestId) return;
        clearTimeout(timeout);
        state.adminSourcePending = null;
        const error = new Error("Koneksi ke Web App Apps Script gagal. Pastikan deployment terbaru sudah diterbitkan.");
        setAdminSourceStatus(error.message, true);
        reject(error);
      };
      document.head.appendChild(script);
    });
  }

  function loadAdminSourceFromUI() {
    const filters = getAdminSourceFiltersFromUI();
    const button = $("loadAdminSourceBtn");
    if (button) {
      button.disabled = true;
      button.textContent = "Mengambil data...";
    }
    setAdminSourceStatus("Membaca data dari Spreadsheet Admin...", false);

    return requestAdminSourceData(filters)
      .catch(function (error) {
        setAdminSourceStatus(error.message || "Pengambilan data gagal.", true);
      })
      .finally(function () {
        if (button) {
          button.disabled = !state.adminSource;
          button.textContent = "Ambil data dari Admin";
        }
      });
  }

  function connectAdminSource(context) {
    if (!context || !context.apiUrl || !context.sessionKey) {
      setAdminSourceStatus("Sesi data Admin tidak ditemukan. Kembali ke menu Admin dan buka Report Studio lagi.", true);
      return Promise.resolve(false);
    }

    let apiUrl;
    try {
      apiUrl = new URL(context.apiUrl).toString();
      const parsed = new URL(apiUrl);
      if (parsed.protocol !== "https:" || parsed.hostname !== "script.google.com" ||
          !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(parsed.pathname)) {
        throw new Error("URL Web App Apps Script tidak valid.");
      }
      if (!/^[A-Fa-f0-9]{64}$/.test(String(context.sessionKey))) {
        throw new Error("Kunci sesi data Admin tidak valid.");
      }
    } catch (error) {
      setAdminSourceStatus(error.message || "Koneksi Admin tidak valid.", true);
      return Promise.resolve(false);
    }

    state.adminSource = {
      apiUrl: apiUrl,
      sessionKey: String(context.sessionKey),
      meta: context.meta || {},
      filters: {}
    };

    const meta = context.meta || {};
    const selected = meta.selectedFilters || {};
    fillSelectOptions($("adminSourceCategory"), meta.categories || [], "Pilih kategori", selected.category || "penduduk");
    fillSelectOptions($("adminSourceYear"), meta.years || [], "Pilih tahun", selected.tahun || "");
    fillSelectOptions($("adminSourceSemester"), meta.semesters || [], "Pilih semester", selected.semester || "");
    updateAdminSourceAgeVisibility();
    if ($("adminSourceAgeRange")) $("adminSourceAgeRange").value = selected.rentangUsiaAkta || "";

    const button = $("loadAdminSourceBtn");
    if (button) button.disabled = false;
    setAdminSourceStatus("Sesi baca-saja Admin aktif selama kurang lebih " +
      Math.round((meta.expiresIn || 1800) / 60) + " menit.", false);

    const filters = getAdminSourceFiltersFromUI();
    if (!filters.tahun && meta.years && meta.years.length) {
      filters.tahun = String(meta.years[meta.years.length - 1]);
      if ($("adminSourceYear")) $("adminSourceYear").value = filters.tahun;
    }
    if (!filters.semester && meta.semesters && meta.semesters.length) {
      const semesterTwo = meta.semesters.find(function (semester) { return /ii|2/i.test(String(semester)); });
      filters.semester = String(semesterTwo || meta.semesters[meta.semesters.length - 1]);
      if ($("adminSourceSemester")) $("adminSourceSemester").value = filters.semester;
    }
    if (!filters.category) filters.category = "penduduk";
    return requestAdminSourceData(filters).then(function () { return true; }).catch(function (error) {
      setAdminSourceStatus(error.message || "Data Admin gagal dimuat.", true);
      return false;
    });
  }

  function clearCurrentDatasetView() {
    state.reportHierarchy = null;
    state.rows = [];
    state.headers = [];
    state.file = null;
    state.importFiles = [];
    state.reportRows = [];
    state.reportHeaders = [];
    state.activeDatasetKey = "";
    $("fileInfo").hidden = true;
    $("previewPanel").hidden = true;
    $("previewBtn").disabled = true;
    $("columnChecks").innerHTML = '<small>Unggah file untuk memilih kolom.</small>';
    $("groupBy").innerHTML = '<option value="">Unggah data dahulu</option>';
    $("measureBy").innerHTML = '<option value="">Unggah data dahulu</option>';
    $("groupBy").disabled = true;
    $("measureBy").disabled = true;
  }

  function ensureXlsxLoaded() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxLoaderPromise) return xlsxLoaderPromise;

    xlsxLoaderPromise = new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = XLSX_CDN_URL;
      script.async = true;
      script.crossOrigin = "anonymous";
      script.onload = function () {
        if (window.XLSX) resolve(window.XLSX);
        else {
          xlsxLoaderPromise = null;
          reject(new Error("Library Excel gagal diinisialisasi."));
        }
      };
      script.onerror = function () {
        xlsxLoaderPromise = null;
        reject(new Error("Library Excel tidak dapat dimuat. Periksa koneksi internet lalu coba lagi."));
      };
      document.head.appendChild(script);
    });

    return xlsxLoaderPromise;
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function notify(message) {
    const target = $("toast");
    if (!target) return;
    target.textContent = message;
    target.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { target.classList.remove("show"); }, 2800);
  }
  function parseNumber(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    let text = String(value == null ? "" : value).trim().replace(/\s/g, "");
    if (!text) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replace(/\./g, "").replace(",", ".");
    else if (/^-?\d+,\d+$/.test(text)) text = text.replace(",", ".");
    else if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }
  function formatMetric(value, operation) {
    const formatter = operation === "average" || operation === "share"
      ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 })
      : nf;
    return formatter.format(value) + (operation === "share" ? "%" : "");
  }
  function detectDelimiter(text) {
    const line = (text.replace(/^\uFEFF/, "").split(/\r?\n/).find(function (s) { return s.trim(); }) || "");
    const candidates = [",", ";", "\t"];
    let selected = ",", best = -1;
    candidates.forEach(function (delimiter) {
      let count = 0, quoted = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"' && line[i + 1] === '"') i++;
        else if (line[i] === '"') quoted = !quoted;
        else if (line[i] === delimiter && !quoted) count++;
      }
      if (count > best) { best = count; selected = delimiter; }
    });
    return selected;
  }
  function parseDelimited(text) {
    const delimiter = detectDelimiter(text);
    const input = text.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < input.length; i++) {
      const c = input[i], next = input[i + 1];
      if (quoted) {
        if (c === '"' && next === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === delimiter) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
    return rows.filter(function (item) { return item.some(function (v) { return String(v).trim() !== ""; }); });
  }
  function makeUniqueHeaders(values) {
    const seen = {};
    return values.map(function (value, index) {
      const label = String(value == null ? "" : value).trim() || ("Kolom " + (index + 1));
      seen[label] = (seen[label] || 0) + 1;
      return seen[label] > 1 ? label + " (" + seen[label] + ")" : label;
    });
  }
  function normalizeHeader(value) {
    return String(value == null ? "" : value).toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function getAdministrativeLevel(code) {
    const value = String(code == null ? "" : code).trim();
    if (!/^\d{2}\.\d{2}(?:\.\d{2})?(?:\.\d{4})?$/.test(value)) return "Lainnya";
    const parts = value.split(".");
    if (parts.length === 2) return "Kabupaten/Kota";
    if (parts.length === 3) return "Kecamatan";
    if (parts.length === 4) return "Desa/Kelurahan";
    return "Lainnya";
  }

  function getRegionFromFileName(fileName) {
    const base = String(fileName || "").replace(/\.[^.]+$/, "");
    const match = base.match(/_(\d{4})_([A-Za-z][A-Za-z0-9-]*)$/i);
    if (!match) return { code: "", name: "" };
    return {
      code: match[1].slice(0, 2) + "." + match[1].slice(2),
      name: match[2].replace(/-/g, " ").toUpperCase()
    };
  }

  function matrixToImportedFile(matrix, file) {
    const headerIndex = Math.max(0, (Number($("headerRow").value) || 1) - 1);
    if (!matrix || !matrix.length || !matrix[headerIndex]) {
      throw new Error(file.name + ": baris header tidak ditemukan atau file kosong.");
    }

    const headers = makeUniqueHeaders(matrix[headerIndex]);
    const rawRows = matrix.slice(headerIndex + 1).filter(function (line) {
      return line.some(function (value) { return String(value == null ? "" : value).trim() !== ""; });
    });
    if (!rawRows.length) throw new Error(file.name + ": tidak ada baris data setelah header.");

    const codeIndex = headers.findIndex(function (header) {
      return ["kode", "kodewilayah", "kodeadm", "kodeadministrasi"].includes(normalizeHeader(header));
    });
    const nameIndex = headers.findIndex(function (header) {
      return ["wilayah", "namawilayah", "namadaerah"].includes(normalizeHeader(header));
    });

    const rootRow = codeIndex >= 0
      ? rawRows.find(function (line) { return getAdministrativeLevel(line[codeIndex]) === "Kabupaten/Kota"; })
      : null;
    const filenameRegion = getRegionFromFileName(file.name);
    const regionCode = rootRow && rootRow[codeIndex] != null
      ? String(rootRow[codeIndex]).trim()
      : filenameRegion.code;
    const regionName = rootRow && nameIndex >= 0 && rootRow[nameIndex]
      ? String(rootRow[nameIndex]).trim()
      : filenameRegion.name;

    const importedRows = rawRows.map(function (line) {
      const item = {};
      headers.forEach(function (header, index) {
        item[header] = line[index] == null ? "" : line[index];
      });
      const level = codeIndex >= 0 ? getAdministrativeLevel(line[codeIndex]) : "Lainnya";
      const areaName = nameIndex >= 0 ? String(line[nameIndex] == null ? "" : line[nameIndex]).trim() : "";
      item["Kabupaten/Kota (Sumber)"] = regionName || "";
      item["Kode Kab/Kota (Sumber)"] = regionCode || "";
      item["Tingkat Wilayah"] = level;
      item["File Sumber"] = file.name;
      item["Wilayah Lengkap"] = areaName && regionName && areaName.toLocaleUpperCase("id") !== regionName.toLocaleUpperCase("id")
        ? areaName + " — " + regionName
        : (areaName || regionName || "");
      return item;
    });

    return {
      file: file,
      headers: headers,
      rows: importedRows,
      regionName: regionName,
      regionCode: regionCode
    };
  }

  async function loadSelectedFile() {
    const fileList = $("fileInput").files;
    const files = fileList ? Array.from(fileList) : [];
    if (!files.length) return;

    $("fileError").textContent = "";
    if (files.length > 20) {
      $("fileError").textContent = "Maksimal 20 file dapat diproses sekaligus.";
      return;
    }
    const totalBytes = files.reduce(function (sum, file) { return sum + file.size; }, 0);
    if (files.some(function (file) { return file.size > 20 * 1024 * 1024; })) {
      $("fileError").textContent = "Ukuran setiap file maksimal 20 MB.";
      return;
    }
    if (totalBytes > 100 * 1024 * 1024) {
      $("fileError").textContent = "Total ukuran file maksimal 100 MB untuk satu proses.";
      return;
    }

    const imported = [];
    try {
      let XLSXLib = window.XLSX || null;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const extension = file.name.split(".").pop().toLowerCase();
        let matrix;

        if (extension === "csv") {
          matrix = parseDelimited(await file.text());
        } else if (extension === "xlsx" || extension === "xls") {
          if (!XLSXLib) XLSXLib = await ensureXlsxLoaded();
          const workbook = XLSXLib.read(await file.arrayBuffer(), { type: "array", cellDates: true });
          const sheetName = workbook.SheetNames && workbook.SheetNames[0];
          if (!sheetName || !workbook.Sheets[sheetName]) {
            throw new Error(file.name + ": sheet pertama tidak ditemukan.");
          }
          matrix = XLSXLib.utils.sheet_to_json(workbook.Sheets[sheetName], {
            header: 1, defval: "", raw: false, blankrows: false
          });
        } else {
          throw new Error(file.name + ": format tidak didukung. Gunakan XLSX, XLS, atau CSV.");
        }

        imported.push(matrixToImportedFile(matrix, file));
      }

      const manualLabel = $("datasetLabelInput") ? $("datasetLabelInput").value.trim() : "";
      const derivedGroups = imported.map(function (entry) {
        const info = deriveDatasetInfo(entry.file.name);
        return { key: manualLabel ? normalizeHeader(manualLabel) : info.key, label: manualLabel || info.label };
      });
      const uniqueKeys = Array.from(new Set(derivedGroups.map(function (group) { return group.key; })));
      if (uniqueKeys.length !== 1 || !uniqueKeys[0]) {
        throw new Error("Nama file menunjukkan kelompok data berbeda. Isi Nama kelompok data yang sama untuk menggabungkan 7 kabupaten/kota dalam satu dataset.");
      }
      const datasetInfo = derivedGroups[0];
      const records = imported.map(function (entry) { return makeSavedRecord(entry, datasetInfo); });

      await saveImportedRecords(records);
      const allSaved = await getAllSavedRecords();
      const activeRecords = allSaved.filter(function (record) { return record.datasetKey === datasetInfo.key; })
        .sort(function (a, b) { return String(a.regionName || a.sourceFileName).localeCompare(String(b.regionName || b.sourceFileName), "id"); });
      applySavedRecords(activeRecords, true);
      await refreshSavedDatasets(datasetInfo.key);

      const replaced = records.filter(function (record) {
        return savedRecordsCache.some(function (saved) { return saved.id === record.id && saved.importedAt !== record.importedAt; });
      }).length;
      notify("Data tersimpan otomatis. " + activeRecords.length + " file dalam kelompok ini siap diolah.");
      if (replaced) $("fileInfo").textContent += " · " + replaced + " file daerah diperbarui.";
    } catch (error) {
      $("fileError").textContent = error.message || "File tidak dapat dibaca atau disimpan.";
    }
  }

  function readSelectedSheet() {
    loadSelectedFile();
  }
  function updateFilterColumns() {
    const options = '<option value="">Semua data / tanpa filter</option>' + state.headers.map(function (header) {
      return '<option value="' + esc(header) + '">' + esc(header) + '</option>';
    }).join("");
    $("filterColumn").innerHTML = options;
    $("filterColumn").disabled = false;
    $("filterValue").disabled = false;
  }
  function updateColumnMappings() {
    const options = state.headers.map(function (header) {
      return '<option value="' + esc(header) + '">' + esc(header) + '</option>';
    }).join("");
    $("groupBy").innerHTML = '<option value="">Tidak dikelompokkan</option>' + options;
    const meta = function (header) {
      const normalized = String(header).toLowerCase().replace(/[^a-z0-9]/g,"");
      return ["tahun","semester","kode","kodewilayah","wilayah","id","no","nomor","kabupatenkotasumber","kodekabkotasumber","tingkatwilayah","filesumber","wilayahlengkap"].includes(normalized);
    };
    const numericHeaders = state.headers.filter(function (header) {
      return !meta(header) && state.rows.some(function (row) { return parseNumber(row[header]) !== null; });
    });
    $("measureBy").innerHTML = numericHeaders.map(function (header) {
      return '<option value="' + esc(header) + '">' + esc(header) + '</option>';
    }).join("");
    $("groupBy").disabled = !state.headers.length;
    $("measureBy").disabled = !numericHeaders.length;
    const levelFilter = $("levelFilter");
    if (levelFilter) {
      const hasLevels = state.rows.some(function (row) { return ["Kabupaten/Kota", "Kecamatan", "Desa/Kelurahan"].includes(row["Tingkat Wilayah"]); });
      levelFilter.disabled = !hasLevels;
      levelFilter.value = hasLevels ? "Kabupaten/Kota" : "semua";
    }
    const preferredGroup = state.headers.find(function (header) { return header === "Kabupaten/Kota (Sumber)"; }) || state.headers.find(function (header) {
      return /wilayah|kabupaten|kota|daerah/i.test(header);
    }) || state.headers.find(function (header) { return !meta(header); }) || state.headers[0];
    if (preferredGroup) $("groupBy").value = preferredGroup;
    if (numericHeaders.length) {
      const adminPreferred = state.adminSource ? preferredAdminMeasure(state.adminSource.filters.category, numericHeaders) : "";
      const preferredMeasure = adminPreferred || numericHeaders.find(function (header) {
        return ["jml","jumlah","total"].includes(normalizeHeader(header));
      });
      $("measureBy").value = preferredMeasure || numericHeaders[0];
    }
    $("columnChecks").innerHTML = state.headers.map(function (header,index) {
      return '<label><input type="checkbox" value="' + esc(header) + '" ' + (index < Math.min(6,state.headers.length) ? "checked" : "") + '> ' + esc(header) + '</label>';
    }).join("");
    updateFilterColumns();
  }

  function parseNaturalReportRequest(raw) {
    const text = String(raw || "").trim();
    if (!text) throw new Error("Tulis permintaan laporan terlebih dahulu.");
    const norm = normalizeHeader(text);

    const categoryRules = [
      { key: "kelahiran", test: /akta\s*(kelahiran|lahir)|kelahiran|bayi\s*lahir/i },
      { key: "usiasekolah", test: /usia\s*sekolah|anak\s*sekolah/i },
      { key: "pendidikan", test: /pendidikan|ijazah|sekolah\s*terakhir/i },
      { key: "perkawinan", test: /perkawinan|status\s*kawin|status\s*pernikahan/i },
      { key: "ktp", test: /ktp[\s-]*el|ktp\s*elektronik|wajib\s*ktp|perekaman\s*ktp/i },
      { key: "kia", test: /\bkia\b|kartu\s*identitas\s*anak/i },
      { key: "kk", test: /\bkk\b|kartu\s*keluarga|kepala\s*keluarga/i },
      { key: "umur", test: /struktur\s*umur|kelompok\s*umur|penduduk\s*menurut\s*umur/i },
      { key: "penduduk", test: /penduduk|kependudukan/i }
    ];
    let category = "";
    for (let i = 0; i < categoryRules.length; i++) {
      if (categoryRules[i].test.test(text)) { category = categoryRules[i].key; break; }
    }
    if (!category) category = $("adminSourceCategory") && $("adminSourceCategory").value || "penduduk";

    const yearMatch = text.match(/\b(20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : ($("adminSourceYear") && $("adminSourceYear").value || "");

    const semesterMatch = text.match(/semester\s*(pertama|kedua|i{1,2}|[12])\b/i) ||
      text.match(/\bsmt\s*([12]|i{1,2})\b/i);
    let semesterRankValue = 0;
    if (semesterMatch) {
      const token = String(semesterMatch[1]).toLowerCase();
      semesterRankValue = token === "1" || token === "i" || token === "pertama" ? 1 : 2;
    } else if ($("adminSourceSemester")) {
      semesterRankValue = getSemesterRank($("adminSourceSemester").value || $("adminSourceSemester").selectedOptions[0]?.textContent || "");
    }

    const regions = [
      { label: "Kabupaten Kepulauan Anambas", filter: "Anambas", aliases: ["kepulauan anambas", "kabupaten anambas", "anambas"] },
      { label: "Kota Tanjungpinang", filter: "Tanjungpinang", aliases: ["kota tanjungpinang", "tanjung pinang", "tanjungpinang"] },
      { label: "Kabupaten Bintan", filter: "Bintan", aliases: ["kabupaten bintan", "bintan"] },
      { label: "Kabupaten Karimun", filter: "Karimun", aliases: ["kabupaten karimun", "karimun"] },
      { label: "Kabupaten Natuna", filter: "Natuna", aliases: ["kabupaten natuna", "natuna"] },
      { label: "Kabupaten Lingga", filter: "Lingga", aliases: ["kabupaten lingga", "lingga"] },
      { label: "Kota Batam", filter: "Batam", aliases: ["kota batam", "batam"] }
    ];
    let region = null;
    for (let i = 0; i < regions.length && !region; i++) {
      if (regions[i].aliases.some(function (alias) { return norm.indexOf(normalizeHeader(alias)) !== -1; })) region = regions[i];
    }

    let level = "Kabupaten/Kota";
    if (/per\s*kecamatan|tingkat\s*kecamatan|\bkecamatan\b|\bkec\b/i.test(text)) level = "Kecamatan";
    else if (/per\s*(desa|kelurahan)|tingkat\s*(desa|kelurahan)|\bdesa\b|\bkelurahan\b/i.test(text)) level = "Desa/Kelurahan";
    else if (/per\s*(kabupaten|kota|kab\s*\/?\s*kota)|tingkat\s*(kabupaten|kota)|\bkabupaten\b|\bkab\s*\/?\s*kota\b/i.test(text)) level = "Kabupaten/Kota";

    let ageRange = "";
    const ageMatch = text.match(/(?:usia|umur|rentang\s*usia)\s*(?:anak\s*)?(0\s*[-–]\s*(?:1|4|5|17))\s*tahun?/i) ||
      text.match(/\b(0\s*[-–]\s*(?:1|4|5|17))\s*tahun\b/i);
    if (ageMatch) ageRange = ageMatch[1].replace(/\s/g, "").replace("–", "-") + " Tahun";

    let measureHint = "";
    if (/laki[\s-]*laki/i.test(text)) measureHint = "laki";
    else if (/\bperempuan\b/i.test(text)) measureHint = "perempuan";
    else if (/jumlah\s*(kk|kartu\s*keluarga)|kepala\s*keluarga/i.test(text)) measureHint = "kk";

    let aggregation = "sum";
    if (/persentase|persen|proporsi/i.test(text)) aggregation = "share";
    else if (/rata[\s-]*rata|rerata/i.test(text)) aggregation = "average";

    return {
      text: text, category: category, year: year, semesterRank: semesterRankValue,
      region: region, level: level, ageRange: ageRange, measureHint: measureHint, aggregation: aggregation
    };
  }

  function getSemesterRank(value) {
    const n = normalizeHeader(value);
    if (n.indexOf("semesterii") !== -1 || n === "ii" || n === "2" || n.indexOf("semester2") !== -1 || n.indexOf("kedua") !== -1) return 2;
    if (n.indexOf("semesteri") !== -1 || n === "i" || n === "1" || n.indexOf("semester1") !== -1 || n.indexOf("pertama") !== -1) return 1;
    return 0;
  }

  function selectMatchingOption(select, matcher) {
    if (!select) return false;
    const options = Array.from(select.options || []);
    const match = options.find(function (option) { return option.value && matcher(option); });
    if (!match) return false;
    select.value = match.value;
    return true;
  }

  function findReportCategoryOption(category) {
    const labels = {
      penduduk: ["agregat penduduk", "penduduk"],
      ktp: ["ktp-el", "ktp"],
      kk: ["kartu keluarga", "kk"],
      kelahiran: ["akta kelahiran", "kelahiran"],
      kia: ["kartu identitas anak", "kia"],
      pendidikan: ["pendidikan terakhir", "pendidikan"],
      usiasekolah: ["usia sekolah"],
      perkawinan: ["status perkawinan", "perkawinan"],
      umur: ["struktur umur", "umur"]
    };
    const select = $("adminSourceCategory");
    if (!select) return false;
    return selectMatchingOption(select, function (option) {
      const value = normalizeHeader(option.value);
      const label = normalizeHeader(option.textContent);
      if (value === normalizeHeader(category)) return true;
      return (labels[category] || []).some(function (name) {
        const needle = normalizeHeader(name);
        return value === needle || label.indexOf(needle) !== -1;
      });
    });
  }

  function findReportYearOption(year) {
    return selectMatchingOption($("adminSourceYear"), function (option) {
      return String(option.value).trim() === String(year) || String(option.textContent).indexOf(String(year)) !== -1;
    });
  }

  function findReportSemesterOption(rank) {
    if (!rank) return !!($("adminSourceSemester") && $("adminSourceSemester").value);
    return selectMatchingOption($("adminSourceSemester"), function (option) {
      return getSemesterRank(option.value) === rank || getSemesterRank(option.textContent) === rank;
    });
  }

  function findNumericReportHeader(hint, category) {
    const numericHeaders = state.headers.filter(function (header) {
      return state.rows.some(function (row) { return parseNumber(row[header]) !== null; });
    });
    if (hint) {
      const match = numericHeaders.find(function (header) {
        const normalized = normalizeHeader(header);
        return hint === "laki" ? normalized === "laki" || normalized === "lakilaki" :
          hint === "perempuan" ? normalized === "perempuan" :
          hint === "kk" ? normalized === "kk" || normalized === "jmlkk" || normalized === "jumlahkk" : false;
      });
      if (match) return match;
    }
    const preferred = preferredAdminMeasure(category, numericHeaders);
    if (preferred) return preferred;
    if (category === "penduduk") {
      const total = numericHeaders.find(function (header) { return normalizeHeader(header) === "jumlahpenduduk"; });
      if (total) return total;
    }
    return numericHeaders.find(function (header) {
      return !["tahun", "semester", "kode", "kodewilayah", "id"].includes(normalizeHeader(header));
    }) || "";
  }

  function setNaturalQueryStatus(message, isError) {
    const node = $("naturalQueryStatus");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("error", !!isError);
    node.classList.toggle("success", !isError && !!message);
  }

  async function runNaturalReportQuery() {
    const button = $("runNaturalQueryBtn");
    const raw = $("naturalReportQuery") ? $("naturalReportQuery").value : "";
    if (button) { button.disabled = true; button.textContent = "Mencari data..."; }
    setNaturalQueryStatus("Memahami permintaan dan memeriksa data pada Spreadsheet Admin...", false);
    if ($("fileError")) $("fileError").textContent = "";
    if ($("previewPanel")) $("previewPanel").hidden = true;

    try {
      if (!state.adminSource || !state.adminSource.apiUrl || !state.adminSource.sessionKey) {
        throw new Error("Sumber Admin belum terhubung. Buka Report Studio melalui Menu Admin setelah login, lalu coba kembali.");
      }

      const request = parseNaturalReportRequest(raw);
      if (!request.year) throw new Error("Tahun belum disebutkan dan belum ada tahun terpilih. Contoh: tahun 2026.");
      if (!request.semesterRank) throw new Error("Semester belum disebutkan dan belum ada semester terpilih. Contoh: semester 1.");

      if (!findReportCategoryOption(request.category)) throw new Error("Kategori " + request.category + " tidak tersedia pada sumber Admin.");
      if (!findReportYearOption(request.year)) {
        const available = Array.from($("adminSourceYear").options).map(function (option) { return option.textContent.trim(); }).filter(Boolean).join(", ");
        throw new Error("Tahun " + request.year + " tidak tersedia. Tahun pada sumber Admin: " + (available || "belum ada"));
      }
      if (!findReportSemesterOption(request.semesterRank)) {
        const availableSemesters = Array.from($("adminSourceSemester").options).map(function (option) { return option.textContent.trim(); }).filter(Boolean).join(", ");
        throw new Error("Semester yang diminta tidak tersedia. Pilihan pada sumber Admin: " + (availableSemesters || "belum ada"));
      }

      if ($("adminSourceAgeRange")) {
        if (request.category === "kelahiran" && request.ageRange) {
          const ageOk = selectMatchingOption($("adminSourceAgeRange"), function (option) {
            return normalizeHeader(option.value) === normalizeHeader(request.ageRange) ||
              normalizeHeader(option.textContent) === normalizeHeader(request.ageRange);
          });
          if (!ageOk) throw new Error("Rentang usia " + request.ageRange + " belum tersedia pada filter sumber Admin.");
        } else if (request.category === "kelahiran") {
          $("adminSourceAgeRange").value = "Semua Usia";
        } else {
          $("adminSourceAgeRange").value = "";
        }
      }
      updateAdminSourceAgeVisibility();

      const filters = getAdminSourceFiltersFromUI();
      const payload = await requestAdminSourceData(filters);
      if (!payload || !Array.isArray(state.rows) || !state.rows.length) {
        throw new Error("Tidak ada data yang dapat dibaca dari sumber Admin untuk kriteria tersebut.");
      }

      if ($("levelFilter")) $("levelFilter").value = request.level;
      if ($("aggregation")) $("aggregation").value = request.aggregation;
      state.reportHierarchy = {
        level: request.level,
        region: request.region ? request.region.filter : "",
        category: request.category
      };
      if ($("reportMode")) $("reportMode").value = "aggregate";
      if ($("sortOrder")) $("sortOrder").value = "label-asc";

      const regionHeader = state.headers.indexOf("Kabupaten/Kota (Sumber)") !== -1 ? "Kabupaten/Kota (Sumber)" : "";
      const regionFilter = $("filterColumn");
      if (request.region) {
        if (!regionHeader || !regionFilter) {
          throw new Error("Kolom identitas Kabupaten/Kota tidak tersedia pada data sumber. Filter wilayah tidak dapat diterapkan dengan aman.");
        }
        regionFilter.value = regionHeader;
        $("filterOperator").value = "contains";
        $("filterValue").value = request.region.filter;
      } else {
        if (regionFilter) regionFilter.value = "";
        if ($("filterValue")) $("filterValue").value = "";
      }

      const preferredGroup = request.region
        ? "Wilayah"
        : request.level === "Kabupaten/Kota"
          ? (state.headers.indexOf("Kabupaten/Kota (Sumber)") !== -1 ? "Kabupaten/Kota (Sumber)" : "Wilayah")
          : (state.headers.indexOf("Wilayah Lengkap") !== -1 ? "Wilayah Lengkap" : "Wilayah");
      if ($("groupBy")) $("groupBy").value = preferredGroup;

      const measure = findNumericReportHeader(request.measureHint, request.category);
      if (!measure) throw new Error("Tidak ditemukan kolom angka yang sesuai untuk kategori ini.");
      $("measureBy").value = measure;

      const categoryLabel = $("adminSourceCategory").selectedOptions[0]?.textContent.trim() || request.category;
      const regionLabel = request.region ? request.region.label.toUpperCase() : "PROVINSI KEPULAUAN RIAU";
      const levelLabel = request.level === "Kecamatan" ? "MENURUT KECAMATAN" :
        request.level === "Desa/Kelurahan" ? "MENURUT DESA/KELURAHAN" : "MENURUT KABUPATEN/KOTA";
      const semesterLabel = $("adminSourceSemester").selectedOptions[0]?.textContent.trim() || ("Semester " + request.semesterRank);
      $("reportTitle").value = (categoryLabel + " " + regionLabel + " " + levelLabel).toUpperCase();
      $("period").value = semesterLabel + " Tahun " + request.year;
      $("sourceNote").value = "Sumber: Database Portal Kependudukan Kepri (Spreadsheet Admin)";
      $("reportMode").value = "aggregate";
      $("previewPanel").hidden = true;
      const matchingRows = filterRows(state.rows);
      if (!matchingRows.length) {
        throw new Error("Data untuk wilayah dan tingkat administrasi yang diminta tidak ditemukan pada periode tersebut. Periksa kembali kategori, wilayah, dan tingkat wilayah.");
      }

      makeReport();
      if ($("previewPanel").hidden || !state.reportRows.length) {
        throw new Error("Data tidak ditemukan untuk wilayah atau tingkat administrasi yang diminta. Periksa ejaan wilayah dan ketersediaan datanya.");
      }

      const interpretation = categoryLabel + " · " +
        (request.region ? request.region.label : "Seluruh Provinsi") + " · " +
        request.year + " · " + semesterLabel + " · " + request.level +
        (request.ageRange ? " · Usia " + request.ageRange : "");
      $("previewMeta").textContent += " · Permintaan: " + interpretation;
      setNaturalQueryStatus("Pratinjau siap. " + interpretation + ". Periksa tabel sebelum ekspor PDF atau Excel.", false);
      $("previewPanel").scrollIntoView({ behavior: "smooth", block: "start" });
      return true;
    } catch (error) {
      setNaturalQueryStatus(error.message || "Permintaan tidak dapat diproses.", true);
      if ($("fileError")) $("fileError").textContent = error.message || "Permintaan tidak dapat diproses.";
      return false;
    } finally {
      if (button) { button.disabled = false; button.textContent = "Cari & buat pratinjau"; }
    }
  }

  function bindNaturalQueryEditor() {
    const panel = $("naturalQueryPanel");
    if (!panel || panel.dataset.bound === "1") return;
    panel.dataset.bound = "1";
    const button = $("runNaturalQueryBtn");
    if (button) button.addEventListener("click", runNaturalReportQuery);
    const input = $("naturalReportQuery");
    if (input) {
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          runNaturalReportQuery();
        }
      });
    }
    panel.addEventListener("click", function (event) {
      const example = event.target.closest("[data-natural-example]");
      if (!example) return;
      if (input) input.value = example.getAttribute("data-natural-example") || "";
      if (input) input.focus();
    });
  }

  function injectControls() {
    if (!$("fileInput") || !$("previewBtn") || $("reportAdvancedControls")) return;
    const reportTitleInput = $("reportTitle");
    const formGrid = reportTitleInput ? reportTitleInput.closest(".form-grid") : null;
    if (!formGrid) return;
    const queryPanel = document.createElement("section");
    queryPanel.id = "naturalQueryPanel";
    queryPanel.className = "panel natural-query-panel";
    queryPanel.innerHTML =
      '<div class="natural-query-heading"><div><span class="natural-query-kicker">PENCARIAN LAPORAN</span><h2>Tulis kebutuhan data dengan kalimat biasa</h2><p>Contoh: kategori, kabupaten/kota, tahun, semester, dan tingkat wilayah. Sistem akan mengambil data dari Spreadsheet Admin lalu membuat pratinjau.</p></div><span class="natural-query-icon">⌕</span></div>' +
      '<label class="natural-query-input-label" for="naturalReportQuery">Apa data yang kamu butuhkan?</label>' +
      '<textarea id="naturalReportQuery" rows="2" placeholder="Contoh: agregat penduduk Bintan tahun 2026 semester 1 per kecamatan"></textarea>' +
      '<div class="natural-query-examples"><span>Contoh:</span><button type="button" class="query-example" data-natural-example="Agregat penduduk Bintan tahun 2026 semester 1 per kecamatan">Penduduk Bintan per kecamatan</button><button type="button" class="query-example" data-natural-example="Akta kelahiran Batam tahun 2026 semester 1 usia 0-4 tahun per kecamatan">Akta kelahiran Batam usia 0–4</button></div>' +
      '<div class="natural-query-actions"><button type="button" class="btn btn-primary" id="runNaturalQueryBtn">Cari & buat pratinjau</button><span id="naturalQueryStatus" role="status">Sumber data akan dibaca langsung dari Spreadsheet Admin. Tidak ada file yang diimpor ulang.</span></div>';
    const adminSourcePanel = $("adminSourcePanel");
    if (adminSourcePanel && adminSourcePanel.parentNode) adminSourcePanel.parentNode.insertBefore(queryPanel, adminSourcePanel);
    else formGrid.parentNode.insertBefore(queryPanel, formGrid);

    const controls = document.createElement("div");
    controls.id = "reportAdvancedControls";
    controls.className = "report-advanced-controls";
    controls.innerHTML =
      '<div class="advanced-title"><span>03</span><div><b>Pengaturan lanjutan</b><small>Filter, metode hitung, dan format dokumen</small></div></div>' +
      '<div class="advanced-grid">' +
      '<label>Metode perhitungan<select id="aggregation"><option value="sum">Jumlahkan (SUM)</option><option value="count">Hitung baris (COUNT)</option><option value="average">Rata-rata (AVERAGE)</option><option value="share">Persentase dari total (%)</option><option value="min">Nilai terkecil (MIN)</option><option value="max">Nilai terbesar (MAX)</option></select></label>' +
      '<label>Tingkat wilayah<select id="levelFilter"><option value="Kabupaten/Kota">Kabupaten/Kota</option><option value="Kecamatan">Kecamatan</option><option value="Desa/Kelurahan">Desa/Kelurahan</option><option value="semua">Semua tingkat</option></select></label>' +
      '<label>Urutan hasil<select id="sortOrder"><option value="label-asc">Nama kelompok A–Z</option><option value="label-desc">Nama kelompok Z–A</option><option value="value-desc">Nilai terbesar</option><option value="value-asc">Nilai terkecil</option></select></label>' +
      '<label>Filter berdasarkan kolom<select id="filterColumn" disabled><option value="">Semua data</option></select></label>' +
      '<label>Operator filter<select id="filterOperator"><option value="contains">Mengandung teks</option><option value="equals">Sama dengan</option><option value="not_equals">Tidak sama dengan</option><option value="gt">Lebih besar dari</option><option value="gte">Lebih besar / sama</option><option value="lt">Lebih kecil dari</option><option value="lte">Lebih kecil / sama</option><option value="empty">Kosong</option><option value="not_empty">Tidak kosong</option></select></label>' +
      '<label class="advanced-wide">Nilai filter<input id="filterValue" type="text" placeholder="Contoh: Bintan atau 1000" disabled></label>' +
      '<label>Ukuran kertas PDF<select id="paperSize"><option value="A4">A4</option><option value="A3">A3</option><option value="Legal">Legal</option></select></label>' +
      '<label>Warna header tabel<input id="headerColor" type="color" value="#dcebea"></label>' +
      '<label class="advanced-wide">Nama instansi<input id="organizationName" value="DPMD DUKCAPIL PROVINSI KEPULAUAN RIAU"></label>' +
      '<label class="advanced-wide">Keterangan / sumber data<input id="sourceNote" placeholder="Contoh: Data agregat semester I tahun 2026"></label>' +
      '<label class="advanced-wide">Logo instansi (opsional)<input id="logoInput" type="file" accept="image/png,image/jpeg"></label>' +
      '</div>';
    formGrid.insertAdjacentElement("afterend", controls);

    const layoutEditor = document.createElement("section");
    layoutEditor.id = "reportLayoutEditor";
    layoutEditor.className = "panel report-layout-editor";
    layoutEditor.innerHTML =
      '<div class="layout-editor-heading"><div><h3>Editor Header & Footer</h3><p>Susun bagian atas dan bawah laporan per baris. Setiap baris dapat berupa tulisan atau gambar.</p></div><span id="layoutSaveStatus" class="layout-save-status">Tersimpan otomatis di browser ini.</span></div>' +
      '<div class="layout-editor-columns">' +
      '<section class="layout-editor-section"><div class="layout-section-heading"><div><b>Header laporan</b><small>Identitas instansi, logo, alamat, atau judul tambahan</small></div><button type="button" class="btn btn-ghost btn-small" data-layout-reset="header">Kosongkan</button></div>' +
      '<div id="headerLayoutRows" class="layout-rows"></div><div class="layout-add-actions"><button type="button" class="btn btn-outline btn-small" data-add-layout-row="header:text">＋ Baris teks</button><button type="button" class="btn btn-outline btn-small" data-add-layout-row="header:image">＋ Baris gambar</button></div></section>' +
      '<section class="layout-editor-section"><div class="layout-section-heading"><div><b>Footer laporan</b><small>Catatan, sumber, tanggal, atau blok tanda tangan</small></div><button type="button" class="btn btn-ghost btn-small" data-layout-reset="footer">Kosongkan</button></div>' +
      '<div id="footerLayoutRows" class="layout-rows"></div><div class="layout-add-actions"><button type="button" class="btn btn-outline btn-small" data-add-layout-row="footer:text">＋ Baris teks</button><button type="button" class="btn btn-outline btn-small" data-add-layout-row="footer:image">＋ Baris gambar</button></div></section>' +
      '</div><p class="layout-storage-note">Pengaturan disimpan otomatis di browser/perangkat ini. Maksimal 8 baris per bagian dan gambar 150 KB per baris. Saat PDF dicetak, header/footer akan diulang pada setiap halaman.</p>';
    controls.insertAdjacentElement("afterend", layoutEditor);
    loadReportLayout();
    renderReportLayoutEditor();

    const print = $("printBtn");
    if (print && ! $("exportExcelBtn")) print.insertAdjacentHTML("afterend", '<button type="button" class="btn btn-outline" id="exportExcelBtn">Ekspor Excel ↓</button>');
  }
  function filterRows(rows) {
    const level = $("levelFilter") ? $("levelFilter").value : "semua";
    if (level && level !== "semua") rows = rows.filter(function (row) { return row["Tingkat Wilayah"] === level; });
    const column = $("filterColumn").value;
    const operator = $("filterOperator").value;
    const value = $("filterValue").value.trim();
    if (!column || operator === "contains" && !value) return rows.slice();
    return rows.filter(function (row) {
      const cell = row[column];
      const text = String(cell == null ? "" : cell).trim();
      if (operator === "empty") return text === "";
      if (operator === "not_empty") return text !== "";
      if (operator === "contains") return text.toLocaleLowerCase("id").includes(value.toLocaleLowerCase("id"));
      if (operator === "equals") return text.toLocaleLowerCase("id") === value.toLocaleLowerCase("id");
      if (operator === "not_equals") return text.toLocaleLowerCase("id") !== value.toLocaleLowerCase("id");
      const left = parseNumber(cell), right = parseNumber(value);
      if (left === null || right === null) return false;
      if (operator === "gt") return left > right;
      if (operator === "gte") return left >= right;
      if (operator === "lt") return left < right;
      if (operator === "lte") return left <= right;
      return true;
    });
  }
  function groupRows(rows) {
    const groupColumn = $("groupBy").value;
    const metricColumn = $("measureBy").value;
    const operation = $("aggregation").value;
    if (operation !== "count" && !metricColumn) throw new Error("Pilih kolom angka untuk metode perhitungan yang dipilih.");
    const groups = new Map();
    rows.forEach(function (row) {
      const label = groupColumn ? String(row[groupColumn] == null ? "" : row[groupColumn]).trim() || "(Kosong)" : "Seluruh Data";
      if (!groups.has(label)) groups.set(label, { label: label, sum: 0, count: 0, rows: 0, min: null, max: null });
      const item = groups.get(label);
      item.rows++;
      const value = metricColumn ? parseNumber(row[metricColumn]) : null;
      if (value !== null) {
        item.sum += value;
        item.count++;
        item.min = item.min === null ? value : Math.min(item.min, value);
        item.max = item.max === null ? value : Math.max(item.max, value);
      }
    });
    const output = Array.from(groups.values()).map(function (item) {
      let value = 0;
      if (operation === "count") value = item.rows;
      else if (operation === "sum") value = item.sum;
      else if (operation === "average") value = item.count ? item.sum / item.count : 0;
      else if (operation === "share") value = item.sum;
      else if (operation === "min") value = item.min === null ? 0 : item.min;
      else if (operation === "max") value = item.max === null ? 0 : item.max;
      return { kelompok: item.label, nilai: value, jumlahBaris: item.rows, nilaiValid: item.count };
    });
    if (operation === "share") {
      const grandTotal = output.reduce(function (sum, item) { return sum + item.nilai; }, 0);
      output.forEach(function (item) { item.nilai = grandTotal ? item.nilai / grandTotal * 100 : 0; });
    }
    const sort = $("sortOrder").value;
    output.sort(function (a, b) {
      if (sort === "label-desc") return b.kelompok.localeCompare(a.kelompok, "id", {numeric:true});
      if (sort === "value-desc") return b.nilai - a.nilai;
      if (sort === "value-asc") return a.nilai - b.nilai;
      return a.kelompok.localeCompare(b.kelompok, "id", {numeric:true});
    });
    return output;
  }
  function renderAggregate(groups, filteredCount) {
    const operation = $("aggregation").value;
    const metric = $("measureBy").value || "Jumlah Baris";
    const method = {sum:"Jumlah",count:"Jumlah Baris",average:"Rata-rata",share:"Persentase",min:"Minimum",max:"Maksimum"}[operation];
    const includeSourceCount = operation !== "count";
    const body = groups.map(function (item) {
      return "<tr><td>" + esc(item.kelompok) + '</td><td class="number">' + formatMetric(item.nilai, operation) + (includeSourceCount ? '</td><td class="number">' + nf.format(item.jumlahBaris) : "") + "</td></tr>";
    }).join("");
    let overall = 0;
    if (operation === "count" || operation === "sum") overall = operation === "count" ? filteredCount : groups.reduce(function (sum, item) { return sum + item.nilai; }, 0);
    else if (operation === "share") overall = groups.some(function (item) { return item.nilai > 0; }) ? 100 : 0;
    else if (operation === "average") {
      const validCount = groups.reduce(function (sum, item) { return sum + item.nilaiValid; }, 0);
      const weightedSum = groups.reduce(function (sum, item) { return sum + item.nilai * item.nilaiValid; }, 0);
      overall = validCount ? weightedSum / validCount : 0;
    } else if (operation === "min") {
      const valid = groups.filter(function (item) { return item.nilaiValid > 0; });
      overall = valid.length ? valid.reduce(function (value, item) { return Math.min(value, item.nilai); }, Infinity) : 0;
    } else if (operation === "max") {
      const valid = groups.filter(function (item) { return item.nilaiValid > 0; });
      overall = valid.length ? valid.reduce(function (value, item) { return Math.max(value, item.nilai); }, -Infinity) : 0;
    }
    const metricLabel = operation === "count" ? "Jumlah Baris" : operation === "share" ? "Persentase " + metric + " (%)" : method + " " + metric;
    state.reportRows = groups.map(function (item) {
      const obj = {};
      obj[$("groupBy").value || "Kelompok"] = item.kelompok;
      obj[metricLabel] = item.nilai;
      if (includeSourceCount) obj["Jumlah Baris Sumber"] = item.jumlahBaris;
      return obj;
    });
    state.reportHeaders = Object.keys(state.reportRows[0] || {});
    const sourceCountHeader = includeSourceCount ? '<th class="number">Jumlah Baris Sumber</th>' : "";
    const totalSourceCount = includeSourceCount ? '<th class="number">' + nf.format(filteredCount) + "</th>" : "";
    return '<div class="table-wrap"><table class="result-table"><thead><tr><th>' + esc($("groupBy").value || "Kelompok") + '</th><th class="number">' + esc(metricLabel) + '</th>' + sourceCountHeader + '</tr></thead><tbody>' + body + '<tr><th>Hasil keseluruhan</th><th class="number">' + formatMetric(overall, operation) + '</th>' + totalSourceCount + "</tr></tbody></table></div>";
  }
  function renderRaw(rows) {
    const columns = Array.from(document.querySelectorAll("#columnChecks input:checked")).map(function (input) { return input.value; });
    if (!columns.length) throw new Error("Pilih setidaknya satu kolom untuk tabel data.");
    const previewRows = rows.slice(0, 1500);
    const head = columns.map(function (col) { return "<th>" + esc(col) + "</th>"; }).join("");
    const body = previewRows.map(function (row) {
      return "<tr>" + columns.map(function (col) {
        const numeric = parseNumber(row[col]) !== null;
        return '<td class="' + (numeric ? "number" : "") + '">' + esc(row[col]) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    state.reportRows = rows.map(function (row) {
      const selected = {};
      columns.forEach(function (col) { selected[col] = row[col]; });
      return selected;
    });
    state.reportHeaders = columns;
    const limitNote = rows.length > previewRows.length ? '<p class="preview-limit">Pratinjau menampilkan ' + nf.format(previewRows.length) + " dari " + nf.format(rows.length) + " baris. Ekspor Excel memuat seluruh baris hasil filter.</p>" : "";
    return '<div class="table-wrap"><table class="result-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + "</tbody></table></div>" + limitNote;
  }
  function renderBars(groups) {
    const max = Math.max.apply(null, groups.map(function (item) { return item.nilai; }));
    if (!(max > 0)) return "";
    const top = groups.slice().sort(function (a, b) { return b.nilai - a.nilai; }).slice(0, 15);
    const bars = top.map(function (item) {
      const width = Math.max(1, item.nilai / max * 100);
      return '<div class="bar-row"><span class="bar-label" title="' + esc(item.kelompok) + '">' + esc(item.kelompok) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + width + '%"></div></div><b class="bar-number">' + formatMetric(item.nilai, $("aggregation").value) + "</b></div>";
    }).join("");
    return '<div class="chart"><h3>Grafik ' + esc($("aggregation").selectedOptions[0].text) + '</h3><div class="bar-list">' + bars + "</div></div>";
  }

  function hierarchyAggregateMetric(rows, metric, operation) {
    const values = (rows || []).map(function (row) { return parseNumber(row[metric]); }).filter(function (value) { return value !== null; });
    if (operation === "count") return rows.length;
    if (!values.length) return 0;
    if (operation === "average") return values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
    if (operation === "min") return Math.min.apply(null, values);
    if (operation === "max") return Math.max.apply(null, values);
    return values.reduce(function (sum, value) { return sum + value; }, 0);
  }

  function hierarchyGroupRows(rows, keyFn) {
    const map = new Map();
    (rows || []).forEach(function (row) {
      const key = String(keyFn(row) || "(Tidak diketahui)");
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    });
    return Array.from(map.entries()).sort(function (a, b) { return a[0].localeCompare(b[0], "id", { numeric: true }); });
  }

  function renderHierarchicalAdminAggregate(rows) {
    const request = state.reportHierarchy || {};
    const level = request.level;
    const metric = $("measureBy").value;
    const operation = $("aggregation").value;
    if (!metric) throw new Error("Kolom angka untuk laporan bertingkat belum dipilih.");

    const metricLabel = operation === "count" ? "Jumlah Data" :
      operation === "share" ? "Persentase " + metric + " (%)" :
      ({ sum: "Jumlah " + metric, average: "Rata-rata " + metric, min: "Minimum " + metric, max: "Maksimum " + metric }[operation] || metric);
    const normalizedRows = rows.slice().sort(function (a, b) {
      return String(a.kode || "").localeCompare(String(b.kode || ""), "id", { numeric: true });
    });

    const regionGroups = hierarchyGroupRows(normalizedRows, function (row) { return row["Kabupaten/Kota (Sumber)"] || "Kabupaten/Kota tidak diketahui"; });
    const overallSum = hierarchyAggregateMetric(normalizedRows, metric, operation === "count" ? "sum" : "sum");
    const totalCols = 3;
    const headers = level === "Desa/Kelurahan"
      ? ["No.", "Desa/Kelurahan", metricLabel]
      : ["No.", "Kecamatan", metricLabel];

    const reportRows = [];
    const html = [];
    let number = 0;
    let grandTotal = 0;
    let grandValidCount = 0;
    const sourceCount = normalizedRows.length;

    regionGroups.forEach(function (regionEntry) {
      const regionName = regionEntry[0];
      const regionRows = regionEntry[1];
      const regionValue = hierarchyAggregateMetric(regionRows, metric, operation);
      grandTotal += operation === "share" ? hierarchyAggregateMetric(regionRows, metric, "sum") : regionValue;
      grandValidCount += regionRows.filter(function (row) { return parseNumber(row[metric]) !== null; }).length;
      html.push('<tr class="hierarchy-region-row"><th colspan="' + totalCols + '">' + esc(regionName) + '</th></tr>');

      if (level === "Kecamatan") {
        const kecGroups = hierarchyGroupRows(regionRows, function (row) { return row.wilayah || row["Wilayah Lengkap"] || row.kode; });
        kecGroups.forEach(function (kecEntry) {
          const name = kecEntry[0];
          const items = kecEntry[1];
          const rawValue = hierarchyAggregateMetric(items, metric, operation);
          const displayValue = operation === "share" ? (overallSum ? rawValue / overallSum * 100 : 0) : rawValue;
          number++;
          html.push('<tr><td class="hierarchy-number">' + number + '</td><td>' + esc(name) + '</td><td class="number">' + formatMetric(displayValue, operation) + '</td></tr>');
          const obj = { "Kabupaten/Kota": regionName, "Kecamatan": name };
          obj[metricLabel] = displayValue;
          obj["Jumlah Baris Sumber"] = items.length;
          reportRows.push(obj);
        });
        if (regionGroups.length > 1) {
          const subtotalValue = operation === "share" ? (overallSum ? regionValue / overallSum * 100 : 0) : regionValue;
          html.push('<tr class="hierarchy-subtotal-row"><th colspan="2">Subtotal ' + esc(regionName) + '</th><th class="number">' + formatMetric(subtotalValue, operation) + '</th></tr>');
          const obj = { "Kabupaten/Kota": regionName, "Kecamatan": "Subtotal Kabupaten/Kota" };
          obj[metricLabel] = subtotalValue; obj["Jumlah Baris Sumber"] = regionRows.length; reportRows.push(obj);
        }
      } else {
        const districtGroups = hierarchyGroupRows(regionRows, function (row) {
          return row["Kecamatan (Induk)"] || "Kecamatan tidak teridentifikasi";
        });
        districtGroups.forEach(function (districtEntry) {
          const districtName = districtEntry[0];
          const villageGroups = hierarchyGroupRows(districtEntry[1], function (row) {
            return String(row.kode || row.wilayah || "");
          });
          let districtValue = 0;
          html.push('<tr class="hierarchy-district-row"><th colspan="' + totalCols + '">Kecamatan ' + esc(districtName) + '</th></tr>');
          villageGroups.forEach(function (villageEntry) {
            const items = villageEntry[1];
            const first = items[0];
            const villageName = String(first.wilayah || first["Wilayah Lengkap"] || first.kode || "").trim();
            const rawValue = hierarchyAggregateMetric(items, metric, operation);
            const displayValue = operation === "share" ? (overallSum ? rawValue / overallSum * 100 : 0) : rawValue;
            districtValue += operation === "share" ? rawValue : displayValue;
            number++;
            html.push('<tr><td class="hierarchy-number">' + number + '</td><td>' + esc(villageName) + '</td><td class="number">' + formatMetric(displayValue, operation) + '</td></tr>');
            const obj = { "Kabupaten/Kota": regionName, "Kecamatan": districtName, "Desa/Kelurahan": villageName };
            obj[metricLabel] = displayValue;
            obj["Jumlah Baris Sumber"] = items.length;
            reportRows.push(obj);
          });
          const districtDisplay = operation === "share" ? (overallSum ? districtValue / overallSum * 100 : 0) :
            (operation === "average" ? hierarchyAggregateMetric(districtEntry[1], metric, "average") :
             operation === "min" ? hierarchyAggregateMetric(districtEntry[1], metric, "min") :
             operation === "max" ? hierarchyAggregateMetric(districtEntry[1], metric, "max") : districtValue);
          html.push('<tr class="hierarchy-subtotal-row"><th colspan="2">Subtotal ' + esc(districtName) + '</th><th class="number">' + formatMetric(districtDisplay, operation) + '</th></tr>');
        });
        const regionDisplay = operation === "share" ? (overallSum ? regionValue / overallSum * 100 : 0) : regionValue;
        html.push('<tr class="hierarchy-region-subtotal-row"><th colspan="2">Subtotal ' + esc(regionName) + '</th><th class="number">' + formatMetric(regionDisplay, operation) + '</th></tr>');
      }
    });

    let grandDisplay = operation === "share" ? (overallSum ? 100 : 0) :
      operation === "average" ? (grandValidCount ? hierarchyAggregateMetric(normalizedRows, metric, "average") : 0) :
      operation === "min" ? hierarchyAggregateMetric(normalizedRows, metric, "min") :
      operation === "max" ? hierarchyAggregateMetric(normalizedRows, metric, "max") :
      hierarchyAggregateMetric(normalizedRows, metric, operation);
    html.push('<tr class="hierarchy-grand-total-row"><th colspan="2">TOTAL KESELURUHAN</th><th class="number">' + formatMetric(grandDisplay, operation) + '</th></tr>');

    const grandObject = {};
    if (level === "Kecamatan") {
      grandObject["Kabupaten/Kota"] = "TOTAL KESELURUHAN";
      grandObject["Kecamatan"] = "";
    } else {
      grandObject["Kabupaten/Kota"] = "TOTAL KESELURUHAN";
      grandObject["Kecamatan"] = "";
      grandObject["Desa/Kelurahan"] = "";
    }
    grandObject[metricLabel] = grandDisplay;
    grandObject["Jumlah Baris Sumber"] = sourceCount;
    reportRows.push(grandObject);
    state.reportRows = reportRows;
    state.reportHeaders = Object.keys(reportRows[0] || grandObject);

    const table = '<div class="table-wrap"><table class="result-table hierarchical-result-table"><thead><tr>' +
      headers.map(function (header) { return '<th>' + esc(header) + '</th>'; }).join("") +
      '</tr></thead><tbody>' + html.join("") + '</tbody></table></div>';
    return { table: table, chartGroups: regionGroups.map(function (entry) {
      return { kelompok: entry[0], nilai: hierarchyAggregateMetric(entry[1], metric, operation), jumlahBaris: entry[1].length, nilaiValid: entry[1].length };
    }) };
  }

  function makeReport() {
    $("fileError").textContent = "";
    try {
      if (!state.rows.length) throw new Error("Unggah file sumber terlebih dahulu.");
      const selectedLevel = $("levelFilter") ? $("levelFilter").value : "semua";
      if ($("reportMode").value === "aggregate" && selectedLevel === "semua" && $("aggregation").value !== "count") {
        throw new Error("Pilih satu tingkat wilayah (Kabupaten/Kota, Kecamatan, atau Desa/Kelurahan) agar angka tidak terhitung ganda. Gunakan mode tabel data jika ingin melihat semua tingkat.");
      }
      const filtered = filterRows(state.rows);
      if (!filtered.length) throw new Error("Tidak ada baris yang sesuai dengan filter.");
      const title = $("reportTitle").value.trim() || "LAPORAN DATA KEPENDUDUKAN";
      const period = $("period").value.trim() || "Periode belum dicantumkan";
      const organization = $("organizationName").value.trim() || "PROVINSI KEPULAUAN RIAU";
      let table = "", chart = "", groups = [];
      if ($("reportMode").value === "aggregate" && state.reportHierarchy &&
          (state.reportHierarchy.level === "Kecamatan" || state.reportHierarchy.level === "Desa/Kelurahan")) {
        const hierarchyResult = renderHierarchicalAdminAggregate(filtered);
        table = hierarchyResult.table;
        groups = hierarchyResult.chartGroups;
        if ($("includeChart").checked && groups.length) chart = renderBars(groups);
      } else if ($("reportMode").value === "aggregate") {
        groups = groupRows(filtered);
        table = renderAggregate(groups, filtered.length);
        if ($("includeChart").checked) chart = renderBars(groups);
      } else {
        table = renderRaw(filtered);
      }
      const totalValue = groups.reduce(function (sum, item) { return sum + item.nilai; }, 0);
      const summary = $("includeSummary").checked
        ? '<div class="summary-grid"><div class="summary-item"><small>Baris sumber</small><b>' + nf.format(state.rows.length) + '</b></div><div class="summary-item"><small>Baris setelah filter</small><b>' + nf.format(filtered.length) + '</b></div><div class="summary-item"><small>Jumlah kelompok</small><b>' + nf.format(state.reportHierarchy && ["Kecamatan", "Desa/Kelurahan"].includes(state.reportHierarchy.level) ? filtered.length : (groups.length || 1)) + "</b></div></div>"
        : "";
      const logo = state.logo ? '<img class="report-logo" src="' + state.logo + '" alt="Logo instansi">' : "";
      const source = $("sourceNote").value.trim() || ("Sumber " + (state.importFiles && state.importFiles.length ? state.importFiles.length + " file kabupaten/kota" : state.file.name));
      const color = $("headerColor").value || "#dcebea";
      $("reportOutput").innerHTML = '<article class="document" style="--report-header:' + esc(color) + '">' +
        '<div class="document-custom-header">' + renderLayoutRows("header") + '</div>' +
        '<div class="document-heading">' + logo + '<div><div class="organization">' + esc(organization) + '</div><h2>' + esc(title) + '</h2><p class="subtitle">' + esc(period) + '</p></div></div>' +
        summary + table + chart +
        '<div class="document-custom-footer">' + renderLayoutRows("footer") + '</div>' +
        '<div class="document-foot"><span>' + esc(source) + '</span><span>Dicetak ' + esc(new Date().toLocaleDateString("id-ID")) + '</span></div></article>';
      $("previewMeta").textContent = nf.format(filtered.length) + " baris hasil filter · " + state.file.name + ($("levelFilter") && $("levelFilter").value !== "semua" ? " · tingkat " + $("levelFilter").value : "");
      $("previewPanel").hidden = false;
      $("previewPanel").scrollIntoView({behavior:"smooth",block:"start"});
      updatePrintRule();
      notify("Pratinjau laporan siap diperiksa.");
    } catch (error) {
      $("fileError").textContent = error.message || "Laporan gagal dibuat.";
    }
  }

  const REPORT_LAYOUT_KEY = "portal_kepri_report_layout_v1";
  function loadReportLayout() {
    try {
      const saved = JSON.parse(localStorage.getItem(REPORT_LAYOUT_KEY) || "{}");
      ["header", "footer"].forEach(function (section) {
        const source = Array.isArray(saved[section]) ? saved[section] : [];
        state.layout[section] = source.slice(0, 8).map(function (item) {
          const type = item && item.type === "image" ? "image" : "text";
          const src = String(item && item.src || "");
          return {
            type: type,
            text: String(item && item.text || "").slice(0, 3000),
            src: type === "image" && /^data:image\/(png|jpeg|webp);base64,/i.test(src) ? src : "",
            align: ["left", "center", "right"].includes(item && item.align) ? item.align : "left",
            fontSize: Math.max(8, Math.min(36, Number(item && item.fontSize) || 11)),
            bold: item ? item.bold !== false : true,
            width: Math.max(10, Math.min(100, Number(item && item.width) || 30))
          };
        });
      });
    } catch (error) {
      state.layout = { header: [], footer: [] };
    }
  }

  function saveReportLayout() {
    try {
      localStorage.setItem(REPORT_LAYOUT_KEY, JSON.stringify(state.layout));
      const status = $("layoutSaveStatus");
      if (status) status.textContent = "Tersimpan otomatis pada browser/perangkat ini.";
    } catch (error) {
      const status = $("layoutSaveStatus");
      if (status) status.textContent = "Penyimpanan penuh. Kurangi ukuran atau jumlah gambar.";
    }
  }

  function renderLayoutEditorSection(section) {
    const host = $(section === "header" ? "headerLayoutRows" : "footerLayoutRows");
    if (!host) return;
    const rows = state.layout[section] || [];
    if (!rows.length) {
      host.innerHTML = '<div class="layout-empty">Belum ada baris. Tambahkan baris teks atau gambar.</div>';
      return;
    }

    host.innerHTML = rows.map(function (row, index) {
      const align = '<option value="left" ' + (row.align === "left" ? "selected" : "") + '>Kiri</option>' +
        '<option value="center" ' + (row.align === "center" ? "selected" : "") + '>Tengah</option>' +
        '<option value="right" ' + (row.align === "right" ? "selected" : "") + '>Kanan</option>';
      let fields;
      if (row.type === "image") {
        fields = '<div class="layout-fields">' +
          '<label class="layout-wide">Gambar (PNG/JPG/WebP · maks. 150 KB)' +
          '<input type="file" accept="image/png,image/jpeg,image/webp" data-layout-image="' + section + '" data-row-index="' + index + '"></label>' +
          '<label>Lebar (%)<input type="number" min="10" max="100" value="' + row.width + '" data-layout-field="width" data-layout-section="' + section + '" data-row-index="' + index + '"></label>' +
          '<label>Perataan<select data-layout-field="align" data-layout-section="' + section + '" data-row-index="' + index + '">' + align + '</select></label></div>' +
          (row.src ? '<div class="layout-image-preview"><img src="' + row.src + '" alt="Pratinjau gambar"></div>' : '<small class="layout-empty-image">Belum ada gambar dipilih.</small>');
      } else {
        fields = '<div class="layout-fields">' +
          '<label class="layout-wide">Tulisan<textarea rows="2" maxlength="3000" placeholder="Isi baris teks..." data-layout-field="text" data-layout-section="' + section + '" data-row-index="' + index + '">' + esc(row.text) + '</textarea></label>' +
          '<label>Ukuran huruf (pt)<input type="number" min="8" max="36" value="' + row.fontSize + '" data-layout-field="fontSize" data-layout-section="' + section + '" data-row-index="' + index + '"></label>' +
          '<label>Perataan<select data-layout-field="align" data-layout-section="' + section + '" data-row-index="' + index + '">' + align + '</select></label>' +
          '<label class="layout-bold"><input type="checkbox" data-layout-field="bold" data-layout-section="' + section + '" data-row-index="' + index + '" ' + (row.bold ? "checked" : "") + '> Tebal</label></div>';
      }
      return '<div class="layout-row-card">' +
        '<div class="layout-row-top"><b>Baris ' + (index + 1) + ' · ' + (row.type === "image" ? "Gambar" : "Teks") + '</b>' +
        '<div class="layout-row-buttons">' +
        '<button type="button" class="btn btn-ghost btn-small" data-layout-action="up" data-layout-section="' + section + '" data-row-index="' + index + '" ' + (index === 0 ? "disabled" : "") + '>↑</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-layout-action="down" data-layout-section="' + section + '" data-row-index="' + index + '" ' + (index === rows.length - 1 ? "disabled" : "") + '>↓</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-layout-action="delete" data-layout-section="' + section + '" data-row-index="' + index + '">Hapus</button>' +
        '</div></div>' + fields + '</div>';
    }).join("");
  }

  function renderReportLayoutEditor() {
    renderLayoutEditorSection("header");
    renderLayoutEditorSection("footer");
  }

  function renderLayoutRows(section) {
    return (state.layout[section] || []).map(function (row) {
      const align = ["left", "center", "right"].includes(row.align) ? row.align : "left";
      if (row.type === "image") {
        if (!row.src || !/^data:image\/(png|jpeg|webp);base64,/i.test(row.src)) return "";
        const width = Math.max(10, Math.min(100, Number(row.width) || 30));
        return '<div class="document-layout-image" style="text-align:' + align + '"><img src="' + row.src + '" alt="" style="width:' + width + '%"></div>';
      }
      const fontSize = Math.max(8, Math.min(36, Number(row.fontSize) || 11));
      return '<div class="document-layout-text" style="text-align:' + align + ';font-size:' + fontSize + 'pt;font-weight:' + (row.bold ? "700" : "400") + '">' + esc(row.text).replace(/\n/g, "<br>") + '</div>';
    }).join("");
  }

  function refreshReportLayoutPreview() {
    const header = document.querySelector("#reportOutput .document-custom-header");
    const footer = document.querySelector("#reportOutput .document-custom-footer");
    if (header) header.innerHTML = renderLayoutRows("header");
    if (footer) footer.innerHTML = renderLayoutRows("footer");
    updatePrintRule();
  }

  function bindReportLayoutEditor() {
    const editor = $("reportLayoutEditor");
    if (!editor) return;

    editor.addEventListener("click", function (event) {
      const add = event.target.closest("[data-add-layout-row]");
      if (add) {
        const parts = add.getAttribute("data-add-layout-row").split(":");
        const section = parts[0] === "footer" ? "footer" : "header";
        const type = parts[1] === "image" ? "image" : "text";
        if (state.layout[section].length >= 8) { notify("Maksimal 8 baris per bagian."); return; }
        state.layout[section].push({ type: type, text: "", src: "", align: "left", fontSize: 11, bold: true, width: 30 });
        renderLayoutEditorSection(section);
        saveReportLayout();
        refreshReportLayoutPreview();
        return;
      }

      const clear = event.target.closest("[data-layout-reset]");
      if (clear) {
        const section = clear.getAttribute("data-layout-reset");
        if (!["header", "footer"].includes(section)) return;
        if (!window.confirm("Kosongkan seluruh baris " + section + "?")) return;
        state.layout[section] = [];
        renderLayoutEditorSection(section);
        saveReportLayout();
        refreshReportLayoutPreview();
        return;
      }

      const actionButton = event.target.closest("[data-layout-action]");
      if (!actionButton) return;
      const section = actionButton.getAttribute("data-layout-section");
      const index = Number(actionButton.getAttribute("data-row-index"));
      const rows = state.layout[section];
      if (!rows || !rows[index]) return;
      const action = actionButton.getAttribute("data-layout-action");
      if (action === "delete") rows.splice(index, 1);
      else if (action === "up" && index > 0) {
        const swap = rows[index - 1]; rows[index - 1] = rows[index]; rows[index] = swap;
      } else if (action === "down" && index < rows.length - 1) {
        const swap = rows[index + 1]; rows[index + 1] = rows[index]; rows[index] = swap;
      }
      renderLayoutEditorSection(section);
      saveReportLayout();
      refreshReportLayoutPreview();
    });

    editor.addEventListener("input", function (event) {
      const target = event.target;
      if (!target.matches("[data-layout-field]")) return;
      const section = target.getAttribute("data-layout-section");
      const index = Number(target.getAttribute("data-row-index"));
      const row = state.layout[section] && state.layout[section][index];
      if (!row) return;
      const field = target.getAttribute("data-layout-field");
      let value = field === "bold" ? target.checked : target.value;
      if (field === "fontSize") value = Math.max(8, Math.min(36, Number(value) || 11));
      if (field === "width") value = Math.max(10, Math.min(100, Number(value) || 30));
      row[field] = value;
      saveReportLayout();
      refreshReportLayoutPreview();
    });

    editor.addEventListener("change", function (event) {
      const target = event.target;
      if (target.matches("[data-layout-field]")) {
        const section = target.getAttribute("data-layout-section");
        const index = Number(target.getAttribute("data-row-index"));
        const row = state.layout[section] && state.layout[section][index];
        if (!row) return;
        const field = target.getAttribute("data-layout-field");
        let value = field === "bold" ? target.checked : target.value;
        if (field === "fontSize") value = Math.max(8, Math.min(36, Number(value) || 11));
        if (field === "width") value = Math.max(10, Math.min(100, Number(value) || 30));
        row[field] = value;
        saveReportLayout();
        refreshReportLayoutPreview();
      } else if (target.matches("[data-layout-image]")) {
        const section = target.getAttribute("data-layout-image");
        const index = Number(target.getAttribute("data-row-index"));
        const row = state.layout[section] && state.layout[section][index];
        const file = target.files && target.files[0];
        if (!row || !file) return;
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { notify("Gunakan gambar PNG, JPG, atau WebP."); target.value = ""; return; }
        if (file.size > 150 * 1024) { notify("Ukuran gambar maksimal 150 KB per baris."); target.value = ""; return; }
        const reader = new FileReader();
        reader.onload = function () {
          row.src = String(reader.result || "");
          saveReportLayout();
          renderLayoutEditorSection(section);
          refreshReportLayoutPreview();
          notify("Gambar berhasil ditambahkan ke " + section + ".");
        };
        reader.onerror = function () { notify("Gambar gagal dibaca."); };
        reader.readAsDataURL(file);
      }
    });
  }

  function updatePrintRule() {
    let style = $("reportPageRule");
    if (!style) {
      style = document.createElement("style");
      style.id = "reportPageRule";
      document.head.appendChild(style);
    }
    const size = $("paperSize").value || "A4";
    const orientation = $("orientation").value || "landscape";
    const hasHeader = !!(state.layout && state.layout.header && state.layout.header.length);
    const hasFooter = !!(state.layout && state.layout.footer && state.layout.footer.length);
    const topMargin = hasHeader ? "34mm" : "12mm";
    const bottomMargin = hasFooter ? "30mm" : "12mm";
    style.textContent = "@media print{@page{size:" + size + " " + orientation + ";margin:" + topMargin + " 12mm " + bottomMargin + " 12mm}}";
  }
  async function exportExcel() {
    if (!state.reportRows.length) { notify("Buat pratinjau laporan terlebih dahulu."); return; }
    const rows = state.reportRows;
    const fileBase = ($("reportTitle").value.trim() || "laporan-kependudukan").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");

    try {
      const XLSXLib = await ensureXlsxLoaded();
      const workbook = XLSXLib.utils.book_new();
      const sheet = XLSXLib.utils.json_to_sheet(rows, { header: state.reportHeaders });
      XLSXLib.utils.book_append_sheet(workbook, sheet, "Laporan");
      XLSXLib.writeFile(workbook, fileBase + ".xlsx");
      notify("File Excel berhasil dibuat.");
      return;
    } catch (error) {
      const lines = [state.reportHeaders].concat(rows.map(function (row) {
        return state.reportHeaders.map(function (h) { return row[h] == null ? "" : row[h]; });
      }));
      const csv = lines.map(function (line) {
        return line.map(function (value) { return '"' + String(value).replace(/"/g,'""') + '"'; }).join(";");
      }).join("\r\n");
      const blob = new Blob(["\uFEFF" + csv], {type:"text/csv;charset=utf-8"});
      const link = document.createElement("a");
      const objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = fileBase + ".csv";
      link.click();
      window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
      notify("Library Excel tidak tersedia; hasil disimpan sebagai CSV.");
    }
  }
  function readLogo(file) {
    if (!file) { state.logo = ""; return; }
    if (file.size > 1024 * 1024) { $("fileError").textContent = "Logo maksimal 1 MB."; return; }
    if (!/^image\/(png|jpeg)$/.test(file.type)) { $("fileError").textContent = "Logo harus berupa PNG atau JPG."; return; }
    const reader = new FileReader();
    reader.onload = function () { state.logo = String(reader.result || ""); notify("Logo laporan dipilih untuk pratinjau lokal."); };
    reader.onerror = function () { $("fileError").textContent = "Logo gagal dibaca."; };
    reader.readAsDataURL(file);
  }

  window.PortalReport = {
    connectAdminSource: connectAdminSource,
    loadAdminSource: loadAdminSourceFromUI,
    receiveAdminData: receiveAdminSourceResponse,
    loadRows: function (rows, headers, fileName, title, period, sourceNote) {
      if (!Array.isArray(rows) || !rows.length) throw new Error("Tidak ada data modul yang dapat dimasukkan ke Report Generator.");
      if (!Array.isArray(headers) || !headers.length) throw new Error("Kolom laporan tidak tersedia.");
      state.reportHierarchy = null;
      state.rows = rows.map(function (row) {
        const copy = {};
        headers.forEach(function (header) { copy[header] = row[header] == null ? "" : row[header]; });
        return copy;
      });
      state.headers = headers.slice();
      state.file = { name: String(fileName || "data-modul-kependudukan") };
      state.importFiles = [];
      state.workbooks = [];
      state.reportRows = [];
      state.reportHeaders = [];
      state.activeDatasetKey = "";
      $("fileInfo").hidden = false;
      $("fileInfo").textContent = state.file.name + " · " + nf.format(state.rows.length) + " baris · sumber data modul";
      $("sheetArea").hidden = true;
      $("headerArea").hidden = true;
      $("fileError").textContent = "";
      updateColumnMappings();
      $("reportTitle").value = title || "DATA AGREGAT KEPENDUDUKAN";
      $("period").value = period || "";
      $("sourceNote").value = sourceNote || ("Sumber: " + state.file.name);
      $("reportMode").value = "aggregate";
      $("previewPanel").hidden = true;
      $("previewBtn").disabled = false;
    }
  };

  function bind() {
    injectControls();
    bindNaturalQueryEditor();
    $("fileInput").addEventListener("change", loadSelectedFile);
    if ($("loadAdminSourceBtn")) $("loadAdminSourceBtn").addEventListener("click", loadAdminSourceFromUI);
    if ($("adminSourceCategory")) $("adminSourceCategory").addEventListener("change", updateAdminSourceAgeVisibility);
    const savedSelect = $("savedDatasetSelect");
    if (savedSelect) savedSelect.addEventListener("change", function () { renderSavedFileList(savedSelect.value); });
    const loadSavedButton = $("loadSavedDatasetBtn");
    if (loadSavedButton) loadSavedButton.addEventListener("click", function () {
      if (!savedSelect || !savedSelect.value) return;
      loadSavedButton.disabled = true;
      loadSavedDataset(savedSelect.value, false).catch(function (error) {
        $("fileError").textContent = error.message || "Dataset tersimpan gagal dimuat.";
      }).finally(function () { loadSavedButton.disabled = false; });
    });
    const deleteDatasetButton = $("deleteSavedDatasetBtn");
    if (deleteDatasetButton) deleteDatasetButton.addEventListener("click", async function () {
      if (!savedSelect || !savedSelect.value) return;
      const key = savedSelect.value;
      if (!window.confirm("Hapus semua file dalam kelompok dataset ini dari penyimpanan browser? Tindakan ini tidak dapat dibatalkan.")) return;
      try {
        await deleteSavedRecordsByDataset(key);
        if (state.activeDatasetKey === key) clearCurrentDatasetView();
        try { if (localStorage.getItem(LAST_DATASET_KEY) === key) localStorage.removeItem(LAST_DATASET_KEY); } catch (error) {}
        await refreshSavedDatasets();
        notify("Kelompok dataset dihapus dari perangkat ini.");
      } catch (error) {
        $("fileError").textContent = error.message || "Dataset gagal dihapus.";
      }
    });
    const savedFiles = $("savedDatasetFiles");
    if (savedFiles) savedFiles.addEventListener("click", async function (event) {
      const downloadButton = event.target.closest("[data-download-file]");
      if (downloadButton) {
        downloadOriginalFile(downloadButton.getAttribute("data-download-file"));
        return;
      }
      const deleteButton = event.target.closest("[data-delete-file]");
      if (deleteButton) {
        const id = deleteButton.getAttribute("data-delete-file");
        if (!window.confirm("Hapus file daerah ini dari penyimpanan browser?")) return;
        try {
          const record = savedRecordsCache.find(function (item) { return item.id === id; });
          await deleteSavedRecord(id);
          if (record && state.activeDatasetKey === record.datasetKey) {
            const remaining = (await getAllSavedRecords()).filter(function (item) { return item.datasetKey === record.datasetKey; });
            if (remaining.length) applySavedRecords(remaining, true);
            else clearCurrentDatasetView();
          }
          await refreshSavedDatasets(state.activeDatasetKey);
          notify("File tersimpan dihapus.");
        } catch (error) {
          $("fileError").textContent = error.message || "File gagal dihapus.";
        }
      }
    });
    initializeSavedDatasets().catch(function (error) {
      const info = $("savedDatasetInfo");
      if (info) info.textContent = error.message || "Penyimpanan lokal belum dapat dibuka.";
    });
    $("sheetSelect").addEventListener("change", function () { try { readSelectedSheet(); } catch (e) { $("fileError").textContent = e.message; } });
    if ($("levelFilter")) $("levelFilter").addEventListener("change", function () {
      const level = $("levelFilter").value;
      if (level !== "Kabupaten/Kota" && $("groupBy").value === "Kabupaten/Kota (Sumber)" && state.headers.includes("Wilayah Lengkap")) {
        $("groupBy").value = "Wilayah Lengkap";
      } else if (level === "Kabupaten/Kota" && $("groupBy").value === "Wilayah Lengkap" && state.headers.includes("Kabupaten/Kota (Sumber)")) {
        $("groupBy").value = "Kabupaten/Kota (Sumber)";
      }
      $("previewPanel").hidden = true;
    });
    $("applyHeader").addEventListener("click", function () {
      setTimeout(function () {
        try {
          if (state.importFiles.length || state.file) loadSelectedFile();
        } catch (e) { $("fileError").textContent = e.message; }
      }, 0);
    });
    $("previewBtn").addEventListener("click", function (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
      makeReport();
    }, true);
    $("printBtn").addEventListener("click", function (event) {
      event.preventDefault();
      updatePrintRule();
      window.print();
    });
    $("resetBtn").addEventListener("click", function () {
      state.rows = []; state.headers = []; state.file = null; state.importFiles = []; state.workbooks = []; state.activeDatasetKey = "";
      state.reportRows = []; state.reportHeaders = []; state.logo = ""; state.reportHierarchy = null;
      $("fileInput").value = "";
      $("fileInfo").hidden = true;
      $("sheetArea").hidden = true;
      $("headerArea").hidden = true;
      $("previewPanel").hidden = true;
      $("groupBy").innerHTML = '<option value="">Unggah data dahulu</option>';
      $("measureBy").innerHTML = '<option value="">Unggah data dahulu</option>';
      $("groupBy").disabled = true;
      $("measureBy").disabled = true;
      $("columnChecks").innerHTML = '<small>Unggah file untuk memilih kolom.</small>';
      $("filterColumn").innerHTML = '<option value="">Semua data / tanpa filter</option>';
      $("filterColumn").disabled = true;
      $("filterValue").value = "";
      $("filterValue").disabled = true;
      $("previewBtn").disabled = true;
      $("fileError").textContent = "";
      if ($("logoInput")) $("logoInput").value = "";
    }, true);
    $("exportExcelBtn").addEventListener("click", exportExcel);
    $("logoInput").addEventListener("change", function (event) { readLogo(event.target.files[0]); });
    bindReportLayoutEditor();
    $("orientation").addEventListener("change", updatePrintRule);
    $("paperSize").addEventListener("change", updatePrintRule);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();