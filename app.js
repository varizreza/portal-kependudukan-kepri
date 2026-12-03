"use strict";
(function () {
  const $ = function (id) { return document.getElementById(id); };
  const state = { workbook: null, rows: [], headers: [], fileName: "", sheetName: "", installEvent: null };
  const numberFormat = new Intl.NumberFormat("id-ID");
  let toastTimeout;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
  function toast(message) {
    const element = $("toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () { element.classList.remove("show"); }, 3000);
  }
  function parseCsv(text) {
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i], next = text[i + 1];
      if (quoted) {
        if (char === '"' && next === '"') { field += '"'; i++; }
        else if (char === '"') quoted = false;
        else field += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") { row.push(field); field = ""; }
      else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
      else field += char;
    }
    if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
    return rows.filter(function (line) { return line.some(function (value) { return String(value).trim() !== ""; }); });
  }
  function makeHeaders(values) {
    const counts = {};
    return values.map(function (value, index) {
      const name = String(value == null ? "" : value).trim() || ("Kolom " + (index + 1));
      counts[name] = (counts[name] || 0) + 1;
      return counts[name] > 1 ? name + " (" + counts[name] + ")" : name;
    });
  }
  function numericValue(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    let text = String(value == null ? "" : value).trim().replace(/\s/g, "");
    if (!text) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replace(/\./g, "").replace(",", ".");
    else if (/^-?\d+,\d+$/.test(text)) text = text.replace(",", ".");
    else if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
    const result = Number(text);
    return Number.isFinite(result) ? result : null;
  }
  function normalize(matrix, headerLine) {
    if (!matrix.length) throw new Error("File tidak berisi data.");
    const index = Math.max(0, Math.min(matrix.length - 1, headerLine - 1));
    state.headers = makeHeaders(matrix[index] || []);
    if (!state.headers.length) throw new Error("Baris header tidak ditemukan.");
    state.rows = matrix.slice(index + 1).filter(function (line) {
      return line.some(function (value) { return String(value == null ? "" : value).trim() !== ""; });
    }).map(function (line) {
      const object = {};
      state.headers.forEach(function (header, i) { object[header] = line[i] == null ? "" : line[i]; });
      return object;
    });
    if (!state.rows.length) throw new Error("Tidak ada baris data setelah header.");
    renderColumns();
    $("previewBtn").disabled = false;
    toast(numberFormat.format(state.rows.length) + " baris dibaca di browser.");
  }
  function renderColumns() {
    const all = state.headers.map(function (header) { return '<option value="' + escapeHtml(header) + '">' + escapeHtml(header) + '</option>'; }).join("");
    $("groupBy").innerHTML = '<option value="">Pilih kolom</option>' + all;
    const numeric = state.headers.filter(function (header) {
      return state.rows.some(function (row) { return numericValue(row[header]) !== null; });
    });
    $("measureBy").innerHTML = '<option value="">Pilih kolom angka</option>' + numeric.map(function (header) {
      return '<option value="' + escapeHtml(header) + '">' + escapeHtml(header) + '</option>';
    }).join("");
    $("groupBy").disabled = false;
    $("measureBy").disabled = !numeric.length;
    $("columnChecks").innerHTML = state.headers.map(function (header, index) {
      return '<label><input type="checkbox" value="' + escapeHtml(header) + '" ' + (index < Math.min(6, state.headers.length) ? "checked" : "") + '> ' + escapeHtml(header) + '</label>';
    }).join("");
  }
  function loadSheet() {
    if (!state.workbook) return;
    state.sheetName = $("sheetSelect").value || state.workbook.SheetNames[0];
    const matrix = XLSX.utils.sheet_to_json(state.workbook.Sheets[state.sheetName], { header: 1, defval: "", raw: false, blankrows: false });
    normalize(matrix, Number($("headerRow").value) || 1);
  }
  async function readFile(file) {
    $("fileError").textContent = "";
    $("previewPanel").hidden = true;
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { $("fileError").textContent = "Ukuran file melebihi 20 MB."; return; }
    state.fileName = file.name;
    $("fileInfo").hidden = false;
    $("fileInfo").textContent = file.name + " · " + numberFormat.format(Math.ceil(file.size / 1024)) + " KB";
    $("headerArea").hidden = false;
    const extension = file.name.split(".").pop().toLowerCase();
    try {
      if (extension === "csv") {
        state.workbook = null;
        state.sheetName = "CSV";
        normalize(parseCsv(await file.text()), Number($("headerRow").value) || 1);
        $("sheetArea").hidden = true;
      } else if (extension === "xlsx" || extension === "xls") {
        if (!window.XLSX) throw new Error("Library Excel belum termuat. Periksa koneksi internet, muat ulang halaman, lalu coba lagi.");
        state.workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
        if (!state.workbook.SheetNames.length) throw new Error("Sheet tidak ditemukan.");
        $("sheetSelect").innerHTML = state.workbook.SheetNames.map(function (name) {
          return '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>';
        }).join("");
        $("sheetArea").hidden = state.workbook.SheetNames.length < 2;
        loadSheet();
      } else throw new Error("Gunakan file .xlsx, .xls, atau .csv.");
    } catch (error) {
      $("fileError").textContent = error.message || "File gagal dibaca.";
      $("previewBtn").disabled = true;
    }
  }
  function buildGroups() {
    const group = $("groupBy").value, measure = $("measureBy").value;
    if (!group) throw new Error("Pilih kolom pengelompokan.");
    if (!measure) throw new Error("Pilih kolom angka yang dijumlahkan.");
    const groups = new Map();
    state.rows.forEach(function (row) {
      const key = String(row[group] == null ? "" : row[group]).trim() || "(Kosong)";
      const value = numericValue(row[measure]);
      if (!groups.has(key)) groups.set(key, { name: key, total: 0, count: 0 });
      if (value !== null) { groups.get(key).total += value; groups.get(key).count++; }
    });
    return Array.from(groups.values()).sort(function (a, b) { return a.name.localeCompare(b.name, "id", { numeric: true }); });
  }
  function renderAggregateTable(groups) {
    const group = $("groupBy").value, measure = $("measureBy").value;
    const total = groups.reduce(function (sum, item) { return sum + item.total; }, 0);
    let body = groups.map(function (item) {
      return "<tr><td>" + escapeHtml(item.name) + '</td><td class="number">' + numberFormat.format(item.total) + "</td></tr>";
    }).join("");
    body += '<tr><th>Total</th><th class="number">' + numberFormat.format(total) + "</th></tr>";
    return '<div class="table-wrap"><table class="result-table"><thead><tr><th>' + escapeHtml(group) + '</th><th class="number">' + escapeHtml(measure) + "</th></tr></thead><tbody>" + body + "</tbody></table></div>";
  }
  function renderRawTable() {
    const columns = Array.from($("columnChecks").querySelectorAll("input:checked")).map(function (input) { return input.value; });
    if (!columns.length) throw new Error("Pilih setidaknya satu kolom.");
    const rows = state.rows.slice(0, 1000);
    const head = columns.map(function (column) { return "<th>" + escapeHtml(column) + "</th>"; }).join("");
    const body = rows.map(function (row) {
      return "<tr>" + columns.map(function (column) {
        const value = row[column];
        const numeric = numericValue(value) !== null;
        return '<td class="' + (numeric ? "number" : "") + '">' + escapeHtml(value instanceof Date ? value.toLocaleDateString("id-ID") : value) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return { html: '<div class="table-wrap"><table class="result-table"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>", count: rows.length };
  }
  function renderChart(groups) {
    const max = Math.max.apply(null, groups.map(function (item) { return item.total; }));
    if (!(max > 0)) return "";
    const top = groups.slice().sort(function (a, b) { return b.total - a.total; }).slice(0, 15);
    const bars = top.map(function (item) {
      const width = Math.max(1, item.total / max * 100);
      return '<div class="bar-row"><span class="bar-label" title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + width + '%"></div></div><b class="bar-number">' + numberFormat.format(item.total) + "</b></div>";
    }).join("");
    return '<div class="chart"><h3>Grafik berdasarkan ' + escapeHtml($("groupBy").value) + '</h3><div class="bar-list">' + bars + '</div></div>';
  }
  function makeReport() {
    $("fileError").textContent = "";
    try {
      if (!state.rows.length) throw new Error("Pilih file terlebih dahulu.");
      const title = $("reportTitle").value.trim() || "LAPORAN DATA KEPENDUDUKAN";
      const period = $("period").value.trim() || "Periode belum dicantumkan";
      let table = "", chart = "", summary = "";
      if ($("reportMode").value === "aggregate") {
        const groups = buildGroups();
        table = renderAggregateTable(groups);
        if ($("includeChart").checked) chart = renderChart(groups);
        const total = groups.reduce(function (sum, item) { return sum + item.total; }, 0);
        summary = '<div class="summary-grid"><div class="summary-item"><small>Jumlah baris sumber</small><b>' + numberFormat.format(state.rows.length) + '</b></div><div class="summary-item"><small>Jumlah kelompok</small><b>' + numberFormat.format(groups.length) + '</b></div><div class="summary-item"><small>Total ' + escapeHtml($("measureBy").value) + "</small><b>" + numberFormat.format(total) + "</b></div></div>";
      } else {
        const raw = renderRawTable();
        table = raw.html;
        summary = '<div class="summary-grid"><div class="summary-item"><small>Baris sumber</small><b>' + numberFormat.format(state.rows.length) + '</b></div><div class="summary-item"><small>Baris ditampilkan (maks. 1.000)</small><b>' + numberFormat.format(raw.count) + "</b></div></div>";
      }
      if (!$("includeSummary").checked) summary = "";
      $("reportOutput").innerHTML = '<article class="document"><div style="text-align:center;font-size:9px;font-weight:bold;letter-spacing:.12em">PROVINSI KEPULAUAN RIAU</div><h2>' + escapeHtml(title) + '</h2><p class="subtitle">' + escapeHtml(period) + "</p>" + summary + table + chart + '<p class="source-line">Sumber: ' + escapeHtml(state.fileName) + " · Sheet: " + escapeHtml(state.sheetName) + " · Laporan dibuat dari file yang dipilih pengguna.</p></article>";
      $("previewMeta").textContent = numberFormat.format(state.rows.length) + " baris sumber · " + state.fileName;
      $("previewPanel").hidden = false;
      $("previewPanel").scrollIntoView({ behavior: "smooth", block: "start" });
      toast("Pratinjau laporan berhasil dibuat.");
    } catch (error) { $("fileError").textContent = error.message || "Laporan gagal dibuat."; }
  }
  function reset() {
    state.workbook = null; state.rows = []; state.headers = []; state.fileName = ""; state.sheetName = "";
    $("fileInput").value = ""; $("fileInfo").hidden = true; $("sheetArea").hidden = true; $("headerArea").hidden = true;
    $("groupBy").innerHTML = "<option>Unggah data dahulu</option>"; $("groupBy").disabled = true;
    $("measureBy").innerHTML = "<option>Unggah data dahulu</option>"; $("measureBy").disabled = true;
    $("columnChecks").innerHTML = "<small>Unggah file untuk memilih kolom.</small>";
    $("previewBtn").disabled = true; $("previewPanel").hidden = true; $("fileError").textContent = "";
    toast("Area kerja telah direset.");
  }
  function openPage(name) {
    document.querySelectorAll(".page").forEach(function (page) { page.classList.toggle("active", page.id === "page-" + name); });
    document.querySelectorAll(".nav-link").forEach(function (button) { button.classList.toggle("active", button.dataset.page === name); });
    $("crumbTitle").textContent = ({ dashboard: "Dashboard", reports: "Pengolahan Data", settings: "Pengaturan" })[name] || "Dashboard";
    $("sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-page]").forEach(function (button) { button.addEventListener("click", function () { openPage(button.dataset.page); }); });
  document.querySelectorAll("[data-open]").forEach(function (button) { button.addEventListener("click", function () { openPage(button.dataset.open); }); });
  $("menuToggle").addEventListener("click", function () { $("sidebar").classList.toggle("open"); });
  $("fileInput").addEventListener("change", function (event) { readFile(event.target.files[0]); });
  $("sheetSelect").addEventListener("change", loadSheet);
  $("applyHeader").addEventListener("click", function () {
    if (state.workbook) loadSheet();
    else if ($("fileInput").files[0]) readFile($("fileInput").files[0]);
  });
  $("previewBtn").addEventListener("click", makeReport);
  $("resetBtn").addEventListener("click", reset);
  $("printBtn").addEventListener("click", function () { window.print(); });
  $("yearNow").textContent = new Date().getFullYear();

  const drop = $("dropZone");
  ["dragenter", "dragover"].forEach(function (name) {
    drop.addEventListener(name, function (event) { event.preventDefault(); drop.classList.add("dragging"); });
  });
  ["dragleave", "drop"].forEach(function (name) {
    drop.addEventListener(name, function (event) { event.preventDefault(); drop.classList.remove("dragging"); });
  });
  drop.addEventListener("drop", function (event) {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    const transfer = new DataTransfer(); transfer.items.add(file); $("fileInput").files = transfer.files; readFile(file);
  });

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault(); state.installEvent = event; $("installBtn").hidden = false;
  });
  $("installBtn").addEventListener("click", async function () {
    if (!state.installEvent) return;
    state.installEvent.prompt();
    await state.installEvent.userChoice;
    state.installEvent = null; $("installBtn").hidden = true;
  });
  window.addEventListener("appinstalled", function () { toast("Aplikasi berhasil dipasang."); });
  $("swStatus").textContent = ("serviceWorker" in navigator) ? "Didukung browser" : "Tidak didukung";
})();