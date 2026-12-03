(function () {
  "use strict";
  const ORDER = ["penduduk","ktp","kk","kelahiran","kia","pendidikan","usiasekolah","perkawinan","umur"];
  const esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  };
  function init() {
    const schemas = window.PORTAL_DATA_MODULES;
    const grid = document.querySelector("#page-dashboard .module-grid");
    if (!schemas || !grid) return;

    let cards = Array.from(grid.querySelectorAll(".module-card"));
    ORDER.forEach(function (key, index) {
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
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", "Buka " + schema.title);
      const bold = card.querySelector("b");
      const small = card.querySelector("small");
      if (bold) bold.textContent = schema.title;
      if (small) small.textContent = schema.description;
    });

    const detail = document.createElement("section");
    detail.id = "moduleDetail";
    detail.className = "module-detail";
    detail.hidden = true;
    grid.insertAdjacentElement("afterend", detail);

    function openModule(key) {
      const schema = schemas[key];
      if (!schema) return;
      grid.hidden = true;
      detail.hidden = false;
      const rows = schema.fields.map(function (field, index) {
        return "<tr><td>" + (index + 1) + "</td><td><code>" + esc(field[0]) + "</code></td><td>" + esc(field[1]) + "</td></tr>";
      }).join("");
      const notes = schema.note ? '<div class="schema-note"><b>Catatan kompatibilitas</b><p>' + esc(schema.note) + "</p></div>" : "";
      detail.innerHTML =
        '<div class="module-detail-head"><div><div class="eyebrow">MODUL DATA KEPENDUDUKAN</div><h2>' + esc(schema.title) + '</h2><p>' + esc(schema.description) + '</p></div><button class="btn btn-outline" id="moduleBack">← Kembali ke dashboard</button></div>' +
        '<div class="module-status"><span class="module-status-dot"></span><div><b>Skema modul berhasil dimigrasikan</b><small>Data produksi belum ditarik. Integrasi Apps Script menunggu pengamanan akses server.</small></div></div>' +
        '<div class="module-detail-grid"><section class="panel"><h3>Filter data</h3><div class="module-filter-grid"><label>Tahun<select disabled><option>Belum terhubung</option></select></label><label>Semester<select disabled><option>Belum terhubung</option></select></label><label>Wilayah<select disabled><option>Belum terhubung</option></select></label></div><p class="muted">Filter akan aktif setelah koneksi database terautentikasi tersedia.</p></section>' +
        '<section class="panel"><h3>Bidang data</h3><p class="muted">Daftar bidang mengikuti skema database pada project Apps Script yang Anda unggah.</p><div class="table-wrap"><table class="result-table"><thead><tr><th>No.</th><th>Nama field</th><th>Label tampilan</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + notes + '</section></div>' +
        '<div class="module-detail-footer"><div><b>Butuh laporan dari file Excel/CSV?</b><p>Gunakan Report Generator untuk mengolah file lokal tanpa mengirimkannya ke server.</p></div><button class="btn btn-primary" id="moduleOpenReports">Buka Report Generator →</button></div>';
      const back = document.getElementById("moduleBack");
      if (back) back.addEventListener("click", function () { detail.hidden = true; grid.hidden = false; });
      const report = document.getElementById("moduleOpenReports");
      if (report) report.addEventListener("click", function () {
        const nav = document.querySelector('[data-page="reports"]');
        if (nav) nav.click();
      });
      detail.scrollIntoView({behavior:"smooth",block:"start"});
    }

    grid.querySelectorAll(".module-card").forEach(function (card) {
      card.addEventListener("click", function () { openModule(card.dataset.module); });
      card.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openModule(card.dataset.module);
        }
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
