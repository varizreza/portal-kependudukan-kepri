(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const state = { category: "penduduk", data: {}, loggedIn: false, editing: false, busy: false };
  const numberFormat = new Intl.NumberFormat("id-ID");
  const DISTRICT_LABELS = {
    "2101":"Kabupaten Bintan",
    "2102":"Kabupaten Karimun",
    "2103":"Kabupaten Natuna",
    "2104":"Kabupaten Lingga",
    "2105":"Kabupaten Kepulauan Anambas",
    "2171":"Kota Batam",
    "2172":"Kota Tanjungpinang"
  };
  let noticeTimer;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function notify(message, type) {
    const target = $("adminNotice");
    if (!target) return;
    target.textContent = message;
    target.className = "admin-notice " + (type || "info");
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { target.classList.add("is-hidden"); }, 5000);
  }
  function setBusy(value) {
    state.busy = value;
    document.querySelectorAll("#page-admin button").forEach(function (button) {
      if (button.dataset.allowBusy !== "true") button.disabled = value;
    });
  }
  function openAdminPage() {
    document.querySelectorAll(".page").forEach(function (page) { page.classList.toggle("active", page.id === "page-admin"); });
    document.querySelectorAll(".nav-link").forEach(function (button) { button.classList.toggle("active", button.dataset.page === "admin"); });
    const crumb = $("crumbTitle");
    if (crumb) crumb.textContent = "Panel Administrator";
    const sidebar = $("sidebar");
    if (sidebar) sidebar.classList.remove("open");
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function schema() {
    return window.PORTAL_DATA_MODULES[state.category];
  }
  function dataRows() {
    return Array.isArray(state.data[state.category]) ? state.data[state.category] : [];
  }
  function toNumber(value) {
    if (value === "" || value === null || value === undefined) return "";
    if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
    let text = String(value).trim().replace(/\s/g,"");
    if (!text) return "";
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replace(/\./g,"").replace(",",".");
    else if (/^-?\d+,\d+$/.test(text)) text = text.replace(",",".");
    const number = Number(text);
    if (!Number.isFinite(number) || number < 0 || !Number.isInteger(number)) throw new Error("Nilai angka harus bilangan bulat non-negatif: " + value);
    return number;
  }
  function displayValue(value, key) {
    if (value === "" || value === null || value === undefined) return "—";
    if (["tahun","semester","kode","wilayah","id"].includes(key)) return String(value);
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numberFormat.format(numeric) : String(value);
  }
  function addInterface() {
    if ($("page-admin")) return;
    const nav = document.querySelector(".sidebar nav");
    if (nav) {
      const button = document.createElement("button");
      button.className = "nav-link";
      button.type = "button";
      button.dataset.page = "admin";
      button.innerHTML = "<span>▣</span>Panel Administrator";
      button.addEventListener("click", openAdminPage);
      nav.appendChild(button);
    }
    const content = document.querySelector(".content");
    const page = document.createElement("section");
    page.className = "page";
    page.id = "page-admin";
    page.innerHTML =
      '<div class="page-heading"><div><div class="eyebrow">ADMINISTRASI DATA</div><h1>Panel Administrator</h1><p>Kelola data agregat kependudukan melalui backend Apps Script yang terautentikasi.</p></div><span class="pill pill-warning">Akses admin diperlukan</span></div>' +
      '<div id="adminNotice" class="admin-notice is-hidden" role="status" aria-live="polite"></div>' +
      '<section class="panel admin-login" id="adminLoginPanel"><div class="admin-login-intro"><span class="setting-icon">♙</span><div><h2>Masuk sebagai administrator</h2><p>Autentikasi diperiksa di server. Password tidak disimpan di browser.</p></div></div><form id="adminLoginForm"><label>Username<input id="adminUsername" autocomplete="username" required></label><label>Password<input id="adminPassword" type="password" autocomplete="current-password" required></label><button class="btn btn-primary" id="adminLoginButton" type="submit">Masuk ke panel admin →</button></form><p class="admin-login-help">Pastikan koneksi Apps Script sudah diatur dan diuji melalui menu Pengaturan.</p></section>' +
      '<div id="adminWorkspace" hidden>' +
        '<section class="panel admin-toolbar"><div class="admin-toolbar-left"><div><small>DATA YANG DIKELOLA</small><select id="adminCategory"></select></div><div><small>TAHUN</small><select id="adminYear"><option value="">Semua tahun</option></select></div><div><small>SEMESTER</small><select id="adminSemester"><option value="">Semua semester</option><option value="1">Semester 1</option><option value="2">Semester 2</option></select></div><div><small>KABUPATEN/KOTA</small><select id="adminDistrict"><option value="">Semua wilayah</option></select></div></div><div class="admin-toolbar-actions"><button class="btn btn-outline" id="adminRefresh">↻ Muat ulang</button><button class="btn btn-outline" id="adminExport">Ekspor Excel ↓</button><button class="btn btn-ghost" id="adminLogout">Keluar</button></div></section>' +
        '<div class="admin-layout"><section class="panel admin-editor"><div class="admin-section-title"><div><span class="step">01</span><div><h2 id="adminFormTitle">Tambah data</h2><p>Isi variabel sesuai kategori yang dipilih.</p></div></div><button class="btn btn-ghost" id="adminResetForm" type="button">Reset</button></div><form id="adminRecordForm"><div id="adminDynamicFields" class="admin-dynamic-fields"></div><div class="admin-form-actions"><button class="btn btn-primary" id="adminSaveButton" type="submit">Simpan data</button><button class="btn btn-outline" id="adminCancelEdit" type="button" hidden>Batal edit</button></div></form></section>' +
        '<section class="panel admin-table-panel"><div class="admin-section-title"><div><span class="step">02</span><div><h2>Daftar data</h2><p id="adminTableMeta">Memuat data…</p></div></div><input id="adminSearch" type="search" placeholder="Cari wilayah atau kode…"></div><div class="table-wrap"><table class="result-table admin-table"><thead id="adminTableHead"></thead><tbody id="adminTableBody"></tbody></table></div></section></div>' +
        '<section class="panel admin-import"><div class="admin-section-title"><div><span class="step">03</span><div><h2>Impor data massal</h2><p>File dibaca di browser; hanya baris agregat terpetakan yang dikirim ke Apps Script.</p></div></div></div><div class="admin-import-row"><input id="adminImportFile" type="file" accept=".xlsx,.xls,.csv"><button class="btn btn-outline" id="adminImportButton">Impor ke kategori ini</button></div><div class="admin-progress" id="adminProgress" hidden><div><span id="adminProgressText">Menyiapkan impor…</span><b id="adminProgressValue">0%</b></div><div class="admin-progress-track"><span id="adminProgressBar"></span></div></div><p class="admin-import-warning">Impor menambahkan baris baru, bukan memperbarui atau menghapus data lama. Pastikan file sudah bersih, tidak duplikat, dan tidak memuat NIK/nama/alamat individu.</p></section>' +
      '</div>';
    content.appendChild(page);
    $("adminLoginForm").addEventListener("submit", login);
    $("adminRecordForm").addEventListener("submit", saveRecord);
    $("adminResetForm").addEventListener("click", resetForm);
    $("adminCancelEdit").addEventListener("click", resetForm);
    $("adminCategory").addEventListener("change", async function () {
      state.category = this.value;
      renderForm();
      await loadData();
    });
    ["adminYear","adminSemester","adminDistrict","adminSearch"].forEach(function (id) {
      $(id).addEventListener("input", renderTable);
      $(id).addEventListener("change", renderTable);
    });
    $("adminRefresh").addEventListener("click", loadData);
    $("adminLogout").addEventListener("click", logout);
    $("adminExport").addEventListener("click", exportExcel);
    $("adminImportButton").addEventListener("click", function () { importFile($("adminImportFile").files[0]); });
    $("adminTableBody").addEventListener("click", tableAction);
    const categories = window.PORTAL_DATA_MODULES || {};
    $("adminCategory").innerHTML = Object.keys(categories).map(function (key) {
      return '<option value="' + esc(key) + '">' + esc(categories[key].title) + "</option>";
    }).join("");
    renderForm();
  }
  async function login(event) {
    event.preventDefault();
    if (!window.PortalBridge) { notify("Bridge Apps Script belum tersedia. Muat ulang aplikasi.", "error"); return; }
    const button = $("adminLoginButton");
    button.disabled = true;
    button.textContent = "Memverifikasi…";
    try {
      const result = await window.PortalBridge.login($("adminUsername").value, $("adminPassword").value);
      $("adminPassword").value = "";
      if (!result || !result.success) throw new Error(result && result.message ? result.message : "Login tidak berhasil.");
      state.loggedIn = true;
      $("adminLoginPanel").hidden = true;
      $("adminWorkspace").hidden = false;
      notify("Login berhasil. Data admin dimuat dari server.", "success");
      renderForm();
      await loadData();
    } catch (error) {
      notify(error.message || "Login gagal.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Masuk ke panel admin →";
    }
  }
  async function logout() {
    if (!window.confirm("Keluar dari panel administrator?")) return;
    try { await window.PortalBridge.logout(); }
    catch (error) { /* Token mungkin telah kedaluwarsa di server. */ }
    state.loggedIn = false;
    state.data = {};
    $("adminWorkspace").hidden = true;
    $("adminLoginPanel").hidden = false;
    $("adminTableBody").innerHTML = "";
    resetForm();
    notify("Anda sudah keluar dari panel admin.", "success");
  }
  function renderForm(record) {
    const current = schema();
    if (!current) return;
    $("adminFormTitle").textContent = record ? "Edit data · ID " + record.id : "Tambah data " + current.title;
    $("adminDynamicFields").innerHTML = current.fields.map(function (field) {
      const key = field[0], label = field[1], value = record && record[key] != null ? record[key] : "";
      if (key === "semester") {
        return '<label class="admin-field">Semester<select name="' + key + '" required><option value="">Pilih semester</option><option value="1" ' + (String(value) === "1" ? "selected" : "") + '>Semester 1</option><option value="2" ' + (String(value) === "2" ? "selected" : "") + '>Semester 2</option></select></label>';
      }
      const numeric = !["kode","wilayah"].includes(key);
      const type = numeric ? "number" : "text";
      const extra = key === "tahun" ? ' min="1900" max="2100" step="1" required' :
        key === "kode" ? ' minlength="4" maxlength="13" pattern="[0-9]{4,13}" required' :
        key === "wilayah" ? ' maxlength="150" required' :
        ' min="0" step="1"';
      return '<label class="admin-field">' + esc(label) + '<input name="' + esc(key) + '" type="' + type + '" value="' + esc(value) + '"' + extra + '></label>';
    }).join("");
    $("adminCancelEdit").hidden = !record;
    $("adminSaveButton").textContent = record ? "Simpan perubahan" : "Simpan data";
    $("adminDynamicFields").dataset.id = record && record.id ? String(record.id) : "";
  }
  function resetForm() {
    $("adminRecordForm").reset();
    renderForm();
  }
  async function saveRecord(event) {
    event.preventDefault();
    if (!state.loggedIn || state.busy) return;
    const record = {};
    const current = schema();
    if ($("adminDynamicFields").dataset.id) record.id = $("adminDynamicFields").dataset.id;
    current.fields.forEach(function (field) {
      const key = field[0];
      const input = $("adminRecordForm").elements.namedItem(key);
      if (!input) return;
      if (key === "kode" || key === "wilayah") record[key] = String(input.value || "").trim();
      else record[key] = toNumber(input.value);
    });
    setBusy(true);
    try {
      const result = await window.PortalBridge.save(state.category, record);
      notify(record.id ? "Perubahan berhasil disimpan." : "Data baru berhasil ditambahkan (ID " + result.id + ").", "success");
      resetForm();
      setBusy(false);
      await loadData();
    } catch (error) {
      notify(error.message || "Data gagal disimpan.", "error");
    } finally { setBusy(false); }
  }
  async function loadData() {
    if (!state.loggedIn || state.busy) return;
    setBusy(true);
    $("adminTableMeta").textContent = "Mengambil data dari server…";
    try {
      const result = await window.PortalBridge.getAdminData(state.category);
      state.data[state.category] = result.data[state.category] || [];
      updateFilters();
      renderTable();
    } catch (error) {
      notify(error.message || "Data admin gagal dimuat.", "error");
      if (/sesi administrator/i.test(error.message || "")) {
        state.loggedIn = false;
        $("adminWorkspace").hidden = true;
        $("adminLoginPanel").hidden = false;
      }
    } finally { setBusy(false); }
  }
  function updateFilters() {
    const rows = dataRows();
    const years = Array.from(new Set(rows.map(function (r) { return String(r.tahun || ""); }).filter(Boolean))).sort();
    const districts = Array.from(new Set(rows.map(function (r) { return String(r.kode || "").slice(0,4); }).filter(Boolean))).sort();
    $("adminYear").innerHTML = '<option value="">Semua tahun</option>' + years.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + "</option>"; }).join("");
    $("adminDistrict").innerHTML = '<option value="">Semua wilayah</option>' + districts.map(function (v) {
      const label = DISTRICT_LABELS[v] || ("Kode " + v);
      return '<option value="' + esc(v) + '">' + esc(label) + " (" + esc(v) + ")</option>";
    }).join("");
  }
  function filteredRows() {
    const year = $("adminYear").value, semester = $("adminSemester").value, district = $("adminDistrict").value;
    const search = $("adminSearch").value.trim().toLocaleLowerCase("id");
    return dataRows().filter(function (row) {
      if (year && String(row.tahun) !== year) return false;
      if (semester && String(row.semester) !== semester) return false;
      if (district && String(row.kode || "").slice(0,4) !== district) return false;
      if (search) {
        const text = [row.wilayah,row.kode,row.id].join(" ").toLocaleLowerCase("id");
        if (!text.includes(search)) return false;
      }
      return true;
    });
  }
  function renderTable() {
    const current = schema();
    const rows = filteredRows();
    const columns = [["id","ID"]].concat(current.fields);
    $("adminTableHead").innerHTML = "<tr>" + columns.map(function (field) { return "<th>" + esc(field[1]) + "</th>"; }).join("") + "<th>Aksi</th></tr>";
    $("adminTableBody").innerHTML = rows.length ? rows.map(function (row) {
      const cells = columns.map(function (field) {
        return '<td class="' + (["tahun","semester","kode","id","wilayah"].includes(field[0]) ? "" : "number") + '">' + esc(displayValue(row[field[0]],field[0])) + "</td>";
      }).join("");
      return '<tr>' + cells + '<td class="admin-row-actions"><button type="button" class="btn btn-outline btn-tiny" data-action="edit" data-id="' + esc(row.id) + '">Edit</button><button type="button" class="btn btn-danger btn-tiny" data-action="delete" data-id="' + esc(row.id) + '">Hapus</button></td></tr>';
    }).join("") : '<tr><td colspan="' + (columns.length + 1) + '" class="empty-cell">Tidak ada data untuk filter ini.</td></tr>';
    $("adminTableMeta").textContent = numberFormat.format(rows.length) + " dari " + numberFormat.format(dataRows().length) + " baris";
  }
  async function tableAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button || !state.loggedIn || state.busy) return;
    const id = button.dataset.id;
    const record = dataRows().find(function (row) { return String(row.id) === String(id); });
    if (button.dataset.action === "edit") {
      if (!record) return notify("Data tidak ditemukan.", "error");
      renderForm(record);
      window.scrollTo({top:0,behavior:"smooth"});
    } else if (button.dataset.action === "delete") {
      if (!window.confirm("Hapus data ID " + id + " pada " + schema().title + "?")) return;
      setBusy(true);
      try {
        const result = await window.PortalBridge.remove(state.category,id);
        if (!result.success) throw new Error(result.message || "Data gagal dihapus.");
        notify("Data berhasil dihapus.", "success");
        setBusy(false);
        await loadData();
      } catch (error) {
        notify(error.message || "Gagal menghapus data.", "error");
      } finally { setBusy(false); }
    }
  }
  function exportExcel() {
    if (!window.XLSX) return notify("Library Excel belum termuat. Sambungkan internet dan muat ulang halaman.", "error");
    const rows = filteredRows();
    if (!rows.length) return notify("Tidak ada data untuk diekspor.", "error");
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook,sheet,state.category);
    XLSX.writeFile(workbook,"data-" + state.category + "-kepri.xlsx");
  }
  function normalizeHeader(value) {
    return String(value == null ? "" : value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  }
  function importFile(file) {
    if (!file) return notify("Pilih file Excel atau CSV terlebih dahulu.", "error");
    if (file.size > 20 * 1024 * 1024) return notify("Ukuran file maksimal 20 MB.", "error");
    if (!window.XLSX) return notify("Library Excel belum termuat. Sambungkan internet dan muat ulang halaman.", "error");
    setBusy(true);
    $("adminProgress").hidden = false;
    $("adminProgressBar").style.width = "0%";
    $("adminProgressText").textContent = "Membaca file secara lokal…";
    $("adminProgressValue").textContent = "0%";
    file.arrayBuffer().then(function (buffer) {
      const workbook = XLSX.read(buffer,{type:"array",cellDates:true});
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json(sheet,{header:1,defval:"",raw:false,blankrows:false});
      if (!matrix.length) throw new Error("File tidak memiliki baris header.");
      const header = matrix[0].map(normalizeHeader);
      const fieldList = schema().fields;
      const indexMap = {};
      fieldList.forEach(function (field) {
        const key = normalizeHeader(field[0]);
        const label = normalizeHeader(field[1]);
        let index = header.indexOf(key);
        if (index < 0) index = header.indexOf(label);
        if (index >= 0) indexMap[field[0]] = index;
      });
      const missing = ["tahun","semester","kode","wilayah"].filter(function (key) { return indexMap[key] === undefined; });
      if (missing.length) throw new Error("Kolom wajib tidak ditemukan: " + missing.join(", ") + ". Gunakan header sesuai template kategori.");
      const rows = matrix.slice(1).filter(function (line) { return line.some(function (v) { return String(v).trim() !== ""; }); }).map(function (line) {
        const record = {};
        fieldList.forEach(function (field) {
          const key = field[0], index = indexMap[key];
          const value = index === undefined ? "" : line[index];
          if (key === "kode" || key === "wilayah") record[key] = String(value == null ? "" : value).trim();
          else record[key] = toNumber(value);
        });
        return record;
      });
      if (!rows.length) throw new Error("Tidak ada baris data setelah header.");
      const invalid = rows.findIndex(function (row) {
        return !row.tahun || !row.semester || !row.kode || !row.wilayah;
      });
      if (invalid >= 0) throw new Error("Baris data ke-" + (invalid + 2) + " belum lengkap pada tahun, semester, kode, atau wilayah.");
      return rows;
    }).then(async function (rows) {
      let done = 0;
      const batchSize = 200;
      for (let i=0;i<rows.length;i+=batchSize) {
        const batch = rows.slice(i,i+batchSize);
        await window.PortalBridge.bulkImport(state.category,batch);
        done += batch.length;
        const percent = Math.round(done / rows.length * 100);
        $("adminProgressBar").style.width = percent + "%";
        $("adminProgressValue").textContent = percent + "%";
        $("adminProgressText").textContent = "Mengirim " + numberFormat.format(done) + " dari " + numberFormat.format(rows.length) + " baris…";
      }
      notify(numberFormat.format(done) + " baris berhasil diimpor. Impor bersifat tambah data.", "success");
      $("adminImportFile").value = "";
      setBusy(false);
      await loadData();
    }).catch(function (error) {
      notify(error.message || "Impor gagal. Periksa apakah sebagian batch sudah tersimpan sebelum mengulangi impor.", "error");
    }).finally(function () {
      $("adminProgress").hidden = true;
      setBusy(false);
    });
  }
  function init() {
    addInterface();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",init);
  else init();
})();