(function () {
  "use strict";
  const ORDER = ["penduduk","ktp","kk","kelahiran","kia","pendidikan","usiasekolah","perkawinan","umur"];
  const nf = new Intl.NumberFormat("id-ID");
  const state = { key:"", records:[], fields:[], pageRows:200 };
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  };
  const isNumericField = function (key) {
    return !["tahun","semester","kode","wilayah","id"].includes(key);
  };
  function numeric(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const text = String(value == null ? "" : value).trim().replace(/\s/g,"");
    if (!text) return null;
    let parsed = text;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(parsed)) parsed = parsed.replace(/\./g,"").replace(",",".");
    else if (/^-?\d+,\d+$/.test(parsed)) parsed = parsed.replace(",",".");
    else if (!/^-?\d+(\.\d+)?$/.test(parsed)) return null;
    const valueNumber = Number(parsed);
    return Number.isFinite(valueNumber) ? valueNumber : null;
  }
  function setStatus(message, type) {
    const node = $("moduleDataStatus");
    if (!node) return;
    node.textContent = message;
    node.className = "module-data-status " + (type || "neutral");
  }
  function displayFields(key, schema) {
    const fields = schema.fields.slice();
    if (key === "penduduk") fields.push(["total","Jumlah Penduduk (L + P)"]);
    return fields;
  }
  function normalizeRecords(key, records, fields) {
    return records.map(function (source) {
      const row = {};
      fields.forEach(function (field) {
        const keyName = field[0];
        if (keyName === "total" && key === "penduduk") {
          row.total = (numeric(source.laki) || 0) + (numeric(source.perempuan) || 0);
        } else {
          row[keyName] = source[keyName] == null ? "" : source[keyName];
        }
      });
      return row;
    });
  }
  function addDetail(key, schema) {
    state.key = key;
    state.records = [];
    state.fields = displayFields(key, schema);
    const schemaRows = schema.fields.map(function (field, index) {
      return "<tr><td>" + (index + 1) + "</td><td><code>" + esc(field[0]) + "</code></td><td>" + esc(field[1]) + "</td></tr>";
    }).join("");
    const notes = schema.note ? '<div class="schema-note"><b>Catatan kompatibilitas</b><p>' + esc(schema.note) + "</p></div>" : "";
    const detail = $("moduleDetail");
    detail.innerHTML =
      '<div class="module-detail-head"><div><div class="eyebrow">MODUL DATA KEPENDUDUKAN</div><h2>' + esc(schema.title) + '</h2><p>' + esc(schema.description) + '</p></div><button class="btn btn-outline" id="moduleBack">← Kembali ke dashboard</button></div>' +
      '<section class="panel module-data-panel">' +
        '<div class="module-data-heading"><div><h3>Data agregat dari database</h3><p>Hanya bidang agregat pada skema kategori ini yang diminta dari Apps Script.</p></div><button class="btn btn-primary" id="moduleLoadData">Muat data</button></div>' +
        '<div id="moduleDataStatus" class="module-data-status neutral">Data belum dimuat. Hubungkan Web App Apps Script pada menu Pengaturan terlebih dahulu.</div>' +
        '<div class="module-data-filters" id="moduleDataFilters" hidden>' +
          '<label>Tahun<select id="moduleYear"><option value="">Semua tahun</option></select></label>' +
          '<label>Semester<select id="moduleSemester"><option value="">Semua semester</option><option value="1">Semester 1</option><option value="2">Semester 2</option></select></label>' +
          '<label>Wilayah<input id="moduleRegion" type="search" placeholder="Cari wilayah…"></label>' +
          '<label>Variabel grafik<select id="moduleMetric"></select></label>' +
        '</div>' +
        '<div class="module-data-stats" id="moduleDataStats" hidden></div>' +
        '<div class="module-data-chart" id="moduleDataChart" hidden></div>' +
        '<div class="module-data-actions" id="moduleDataActions" hidden>' +
          '<button class="btn btn-outline" id="moduleExportCsv">Ekspor CSV ↓</button>' +
          '<button class="btn btn-outline" id="moduleSendReport">Gunakan di Report Generator →</button>' +
        '</div>' +
        '<div class="module-data-table-wrap" id="moduleDataTableWrap" hidden>' +
          '<div class="table-wrap"><table class="result-table module-data-table"><thead id="moduleDataHead"></thead><tbody id="moduleDataBody"></tbody></table></div>' +
          '<p class="module-table-note" id="moduleTableNote"></p>' +
        '</div>' +
      '</section>' +
      '<section class="panel module-schema-panel"><h3>Struktur bidang data</h3><p class="muted">Nama field mengikuti skema database pada project Apps Script yang Anda unggah. Field Jumlah Penduduk merupakan hasil hitung Laki-Laki + Perempuan, bukan kolom tersimpan.</p><div class="table-wrap"><table class="result-table"><thead><tr><th>No.</th><th>Nama field</th><th>Label tampilan</th></tr></thead><tbody>' + schemaRows + '</tbody></table></div>' + notes + '</section>' +
      '<div class="module-detail-footer"><div><b>Butuh laporan dari data yang sedang difilter?</b><p>Kirim data agregat terpilih ke Report Generator untuk membuat tabel, grafik, PDF, dan Excel.</p></div><button class="btn btn-primary" id="moduleOpenReports">Buka Report Generator →</button></div>';

    $("moduleBack").addEventListener("click", function () {
      detail.hidden = true;
      $("moduleGrid").hidden = false;
    });
    $("moduleOpenReports").addEventListener("click", function () {
      const nav = document.querySelector('[data-page="reports"]');
      if (nav) nav.click();
    });
    $("moduleLoadData").addEventListener("click", loadData);
    $("moduleExportCsv").addEventListener("click", exportCsv);
    $("moduleSendReport").addEventListener("click", sendToReport);
    ["moduleYear","moduleSemester","moduleRegion","moduleMetric"].forEach(function (id) {
      $(id).addEventListener("input", renderData);
      $(id).addEventListener("change", renderData);
    });
  }
  async function loadData() {
    const button = $("moduleLoadData");
    button.disabled = true;
    button.textContent = "Memuat…";
    setStatus("Menghubungkan ke Apps Script dan membaca data agregat…","loading");
    try {
      if (!window.PortalBridge) throw new Error("Bridge belum dimuat. Segarkan halaman lalu coba lagi.");
      const response = await window.PortalBridge.getPublicData(state.key);
      const raw = response && response.data ? response.data[state.key] : null;
      if (!Array.isArray(raw)) throw new Error("Respons data tidak sesuai skema kategori.");
      state.records = normalizeRecords(state.key, raw, state.fields);
      populateDataFilters();
      $("moduleDataFilters").hidden = false;
      $("moduleDataActions").hidden = false;
      $("moduleDataTableWrap").hidden = false;
      $("moduleDataStats").hidden = false;
      $("moduleDataChart").hidden = false;
      setStatus(nf.format(state.records.length) + " baris agregat berhasil dibaca dari Apps Script. Data ditampilkan sesuai filter yang dipilih.","success");
      renderData();
    } catch (error) {
      setStatus(error.message || "Data gagal dimuat.","error");
    } finally {
      button.disabled = false;
      button.textContent = "↻ Muat ulang data";
    }
  }
  function populateDataFilters() {
    const years = Array.from(new Set(state.records.map(function (row) { return String(row.tahun || ""); }).filter(Boolean))).sort();
    $("moduleYear").innerHTML = '<option value="">Semua tahun</option>' + years.map(function (year) {
      return '<option value="' + esc(year) + '">' + esc(year) + "</option>";
    }).join("");
    if (years.length) {
      const latestYear = years[years.length - 1];
      $("moduleYear").value = latestYear;
      const semesters = Array.from(new Set(state.records.filter(function (row) {
        return String(row.tahun) === latestYear;
      }).map(function (row) { return String(row.semester || ""); }).filter(Boolean))).sort();
      if (semesters.length) $("moduleSemester").value = semesters[semesters.length - 1];
    }
    const metricFields = state.fields.filter(function (field) { return isNumericField(field[0]); });
    $("moduleMetric").innerHTML = metricFields.map(function (field) {
      return '<option value="' + esc(field[0]) + '">' + esc(field[1]) + "</option>";
    }).join("");
    if (state.key === "penduduk") $("moduleMetric").value = "total";
    else if (metricFields.length) $("moduleMetric").value = metricFields[0][0];
  }
  function filteredData() {
    const year = $("moduleYear").value;
    const semester = $("moduleSemester").value;
    const region = $("moduleRegion").value.trim().toLocaleLowerCase("id");
    return state.records.filter(function (row) {
      if (year && String(row.tahun) !== year) return false;
      if (semester && String(row.semester) !== semester) return false;
      if (region && !String(row.wilayah || "").toLocaleLowerCase("id").includes(region)) return false;
      return true;
    });
  }
  function renderData() {
    const rows = filteredData();
    const metric = $("moduleMetric").value;
    const field = state.fields.find(function (item) { return item[0] === metric; });
    const metricLabel = field ? field[1] : metric;
    const total = rows.reduce(function (sum, row) { return sum + (numeric(row[metric]) || 0); }, 0);
    const regions = new Set(rows.map(function (row) { return row.wilayah; }));
    $("moduleDataStats").innerHTML =
      '<div><small>Baris agregat</small><b>' + nf.format(rows.length) + '</b></div>' +
      '<div><small>Wilayah tercakup</small><b>' + nf.format(regions.size) + '</b></div>' +
      '<div><small>Total ' + esc(metricLabel) + '</small><b>' + nf.format(total) + '</b></div>';
    renderChart(rows,metric,metricLabel);
    renderTable(rows);
    $("moduleTableNote").textContent = "Pratinjau menampilkan " + nf.format(Math.min(rows.length,200)) + " dari " + nf.format(rows.length) + " baris. Ekspor CSV dan Report Generator menggunakan seluruh baris hasil filter.";
  }
  function renderChart(rows, metric, metricLabel) {
    const sums = new Map();
    rows.forEach(function (row) {
      const region = String(row.wilayah || "(Wilayah kosong)");
      sums.set(region,(sums.get(region) || 0) + (numeric(row[metric]) || 0));
    });
    const items = Array.from(sums.entries()).map(function (item) { return {name:item[0],value:item[1]}; })
      .sort(function (a,b) { return b.value - a.value; }).slice(0,12);
    const max = Math.max.apply(null,items.map(function (item) { return item.value; }));
    if (!items.length || !(max > 0)) {
      $("moduleDataChart").innerHTML = '<div class="module-chart-empty">Belum ada nilai untuk divisualisasikan pada filter ini.</div>';
      return;
    }
    const bars = items.map(function (item) {
      const width = Math.max(1,item.value / max * 100);
      return '<div class="module-bar-row"><span title="' + esc(item.name) + '">' + esc(item.name) + '</span><div><i style="width:' + width + '%"></i></div><b>' + nf.format(item.value) + '</b></div>';
    }).join("");
    $("moduleDataChart").innerHTML = '<div class="module-chart-title">12 wilayah teratas · ' + esc(metricLabel) + '</div><div class="module-bars">' + bars + "</div>";
  }
  function renderTable(rows) {
    const headers = state.fields;
    $("moduleDataHead").innerHTML = "<tr>" + headers.map(function (field) {
      return "<th>" + esc(field[1]) + "</th>";
    }).join("") + "</tr>";
    const visible = rows.slice(0,200);
    $("moduleDataBody").innerHTML = visible.length ? visible.map(function (row) {
      return "<tr>" + headers.map(function (field) {
        const value = row[field[0]];
        const numberValue = numeric(value);
        return '<td class="' + (isNumericField(field[0]) && numberValue !== null ? "number" : "") + '">' + esc(numberValue !== null && isNumericField(field[0]) ? nf.format(numberValue) : value) + "</td>";
      }).join("") + "</tr>";
    }).join("") : '<tr><td colspan="' + headers.length + '" class="empty-cell">Tidak ada data untuk filter ini.</td></tr>';
  }
  function csvCell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g,'""') + '"';
  }
  function exportCsv() {
    const rows = filteredData();
    if (!rows.length) return setStatus("Tidak ada baris untuk diekspor.","error");
    const headers = state.fields;
    const lines = [headers.map(function (field) { return csvCell(field[1]); })];
    rows.forEach(function (row) {
      lines.push(headers.map(function (field) { return csvCell(row[field[0]]); }));
    });
    const blob = new Blob(["\uFEFF" + lines.map(function (line) { return line.join(";"); }).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = "data-" + state.key + "-kepri.csv";
    link.click();
    URL.revokeObjectURL(url);
  }
  function sendToReport() {
    const rows = filteredData();
    if (!rows.length) return setStatus("Tidak ada baris sesuai filter untuk dikirim ke Report Generator.","error");
    if (!window.PortalReport || typeof window.PortalReport.loadRows !== "function") {
      return setStatus("Report Generator belum siap. Segarkan halaman dan coba lagi.","error");
    }
    const headers = state.fields.map(function (field) { return field[1]; });
    const mapped = rows.map(function (row) {
      const object = {};
      state.fields.forEach(function (field) { object[field[1]] = row[field[0]]; });
      return object;
    });
    const years = Array.from(new Set(rows.map(function (row) { return String(row.tahun || ""); }).filter(Boolean)));
    const semesters = Array.from(new Set(rows.map(function (row) { return String(row.semester || ""); }).filter(Boolean)));
    let period = "";
    if (years.length === 1) period = "Tahun " + years[0];
    if (semesters.length === 1) period = (semesters[0] === "1" ? "Semester I " : "Semester II ") + period;
    const schema = window.PORTAL_DATA_MODULES[state.key];
    window.PortalReport.loadRows(mapped,headers,"data-" + state.key + "-kepri.csv",schema.title.toUpperCase(),period,"Sumber: Data agregat " + schema.title + " · Portal Kependudukan Provinsi Kepulauan Riau");
    const nav = document.querySelector('[data-page="reports"]');
    if (nav) nav.click();
  }
  function init() {
    const schemas = window.PORTAL_DATA_MODULES;
    const grid = document.querySelector("#page-dashboard .module-grid");
    if (!schemas || !grid) return;
    grid.id = "moduleGrid";

    let cards = Array.from(grid.querySelectorAll(".module-card"));
    ORDER.forEach(function (key,index) {
      const schema = schemas[key];
      let card = cards[index];
      if (!card) {
        card = document.createElement("article");
        card.className = "module-card";
        card.innerHTML = '<span>▤</span><div><b></b><small></small></div>';
        grid.appendChild(card);
        cards.push(card);
      }
      card.dataset.module = key;
      card.setAttribute("role","button");
      card.setAttribute("tabindex","0");
      card.setAttribute("aria-label","Buka " + schema.title);
      const bold = card.querySelector("b");
      const small = card.querySelector("small");
      if (bold) bold.textContent = schema.title;
      if (small) small.textContent = schema.description;
    });

    const detail = document.createElement("section");
    detail.id = "moduleDetail";
    detail.className = "module-detail";
    detail.hidden = true;
    grid.insertAdjacentElement("afterend",detail);

    function openModule(key) {
      const schema = schemas[key];
      if (!schema) return;
      grid.hidden = true;
      detail.hidden = false;
      addDetail(key,schema);
      detail.scrollIntoView({behavior:"smooth",block:"start"});
    }

    grid.querySelectorAll(".module-card").forEach(function (card) {
      card.addEventListener("click",function () { openModule(card.dataset.module); });
      card.addEventListener("keydown",function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openModule(card.dataset.module);
        }
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",init);
  else init();
})();