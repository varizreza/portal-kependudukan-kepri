(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const state = { rows: [], headers: [], file: null, importFiles: [], workbooks: [], reportRows: [], reportHeaders: [], logo: "" };
  const nf = new Intl.NumberFormat("id-ID");
  let toastTimer;
  let xlsxLoaderPromise = null;
  const XLSX_CDN_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";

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

    state.rows = [];
    state.headers = [];
    state.reportRows = [];
    state.reportHeaders = [];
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

      const allHeaders = [];
      imported.forEach(function (entry) {
        entry.headers.forEach(function (header) {
          if (allHeaders.indexOf(header) === -1) allHeaders.push(header);
        });
      });
      ["Kabupaten/Kota (Sumber)", "Kode Kab/Kota (Sumber)", "Tingkat Wilayah", "File Sumber", "Wilayah Lengkap"].forEach(function (header) {
        if (allHeaders.indexOf(header) === -1) allHeaders.push(header);
      });

      state.headers = allHeaders;
      state.rows = imported.reduce(function (result, entry) {
        entry.rows.forEach(function (row) {
          const aligned = {};
          allHeaders.forEach(function (header) { aligned[header] = row[header] == null ? "" : row[header]; });
          result.push(aligned);
        });
        return result;
      }, []);
      state.importFiles = files.slice();
      state.workbooks = [];
      state.file = {
        name: files.length + " file kabupaten/kota",
        files: files.map(function (file) { return file.name; })
      };

      const regions = Array.from(new Set(imported.map(function (entry) {
        return entry.regionName || entry.regionCode || entry.file.name;
      })));
      $("fileInfo").hidden = false;
      $("fileInfo").textContent =
        files.length + " file · " + regions.length + " kabupaten/kota terdeteksi · " +
        nf.format(state.rows.length) + " baris data. Sheet pertama setiap workbook digunakan.";
      $("sheetArea").hidden = true;
      $("headerArea").hidden = false;
      updateColumnMappings();
      $("previewPanel").hidden = true;
      $("previewBtn").disabled = false;
      notify("Berhasil membaca " + files.length + " file.");
    } catch (error) {
      state.rows = [];
      state.headers = [];
      state.importFiles = [];
      state.workbooks = [];
      state.file = null;
      $("fileInfo").hidden = true;
      $("previewBtn").disabled = true;
      $("fileError").textContent = error.message || "Salah satu file tidak dapat dibaca.";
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
      const preferredMeasure = numericHeaders.find(function (header) { return ["jml","jumlah","total"].includes(normalizeHeader(header)); });
      $("measureBy").value = preferredMeasure || numericHeaders[0];
    }
    $("columnChecks").innerHTML = state.headers.map(function (header,index) {
      return '<label><input type="checkbox" value="' + esc(header) + '" ' + (index < Math.min(6,state.headers.length) ? "checked" : "") + '> ' + esc(header) + '</label>';
    }).join("");
    updateFilterColumns();
  }
  function injectControls() {
    if (!$("fileInput") || !$("previewBtn") || $("reportAdvancedControls")) return;
    const formGrid = document.querySelector("#page-reports .form-grid");
    if (!formGrid) return;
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
      if ($("reportMode").value === "aggregate") {
        groups = groupRows(filtered);
        table = renderAggregate(groups, filtered.length);
        if ($("includeChart").checked) chart = renderBars(groups);
      } else {
        table = renderRaw(filtered);
      }
      const totalValue = groups.reduce(function (sum, item) { return sum + item.nilai; }, 0);
      const summary = $("includeSummary").checked
        ? '<div class="summary-grid"><div class="summary-item"><small>Baris sumber</small><b>' + nf.format(state.rows.length) + '</b></div><div class="summary-item"><small>Baris setelah filter</small><b>' + nf.format(filtered.length) + '</b></div><div class="summary-item"><small>Jumlah kelompok</small><b>' + nf.format(groups.length || 1) + "</b></div></div>"
        : "";
      const logo = state.logo ? '<img class="report-logo" src="' + state.logo + '" alt="Logo instansi">' : "";
      const source = $("sourceNote").value.trim() || ("Sumber " + (state.importFiles && state.importFiles.length ? state.importFiles.length + " file kabupaten/kota" : state.file.name));
      const color = $("headerColor").value || "#dcebea";
      $("reportOutput").innerHTML = '<article class="document" style="--report-header:' + esc(color) + '">' +
        '<div class="document-heading">' + logo + '<div><div class="organization">' + esc(organization) + '</div><h2>' + esc(title) + '</h2><p class="subtitle">' + esc(period) + '</p></div></div>' +
        summary + table + chart +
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
  function updatePrintRule() {
    let style = $("reportPageRule");
    if (!style) {
      style = document.createElement("style");
      style.id = "reportPageRule";
      document.head.appendChild(style);
    }
    const size = $("paperSize").value || "A4";
    const orientation = $("orientation").value || "landscape";
    style.textContent = "@media print{@page{size:" + size + " " + orientation + ";margin:12mm}}";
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
    loadRows: function (rows, headers, fileName, title, period, sourceNote) {
      if (!Array.isArray(rows) || !rows.length) throw new Error("Tidak ada data modul yang dapat dimasukkan ke Report Generator.");
      if (!Array.isArray(headers) || !headers.length) throw new Error("Kolom laporan tidak tersedia.");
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
    $("fileInput").addEventListener("change", loadSelectedFile);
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
    $("printBtn").addEventListener("click", updatePrintRule);
    $("resetBtn").addEventListener("click", function () {
      state.rows = []; state.headers = []; state.file = null; state.importFiles = []; state.workbooks = [];
      state.reportRows = []; state.reportHeaders = []; state.logo = "";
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
    $("orientation").addEventListener("change", updatePrintRule);
    $("paperSize").addEventListener("change", updatePrintRule);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();