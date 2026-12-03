(function () {
  "use strict";
  const CHANNEL = "PORTAL_KEPRI_BRIDGE_V2";
  const STORAGE_KEY = "portal_kepri_apps_script_url";
  const $ = function (id) { return document.getElementById(id); };
  let frame = null;
  let configuredUrl = "";
  let bridgeReady = false;
  let readyResolver = null;
  let readyRejecter = null;
  let readyTimer = null;
  let sessionToken = "";
  const pending = new Map();

  function status(message, kind) {
    const target = $("bridgeStatus");
    if (!target) return;
    target.textContent = message;
    target.className = "bridge-status " + (kind || "neutral");
  }
  function validateUrl(value) {
    let url;
    try { url = new URL(String(value || "").trim()); }
    catch (e) { throw new Error("URL Web App Apps Script belum valid."); }
    if (url.protocol !== "https:" || url.hostname !== "script.google.com" ||
        !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(url.pathname)) {
      throw new Error("Gunakan URL Web App Apps Script yang berbentuk https://script.google.com/macros/s/.../exec.");
    }
    url.searchParams.set("bridge", "1");
    return url.toString();
  }
  function validResponseOrigin(origin) {
    try {
      const url = new URL(origin);
      if (url.protocol !== "https:") return false;
      return url.hostname === "script.google.com" ||
        url.hostname === "script.googleusercontent.com" ||
        url.hostname.endsWith(".script.googleusercontent.com");
    } catch (e) { return false; }
  }
  function makeFrame(url) {
    if (frame) {
      try { frame.remove(); } catch (e) {}
    }
    frame = document.createElement("iframe");
    frame.title = "Portal Kependudukan Apps Script Bridge";
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:1px;height:1px;left:-20px;bottom:-20px;opacity:0.001;border:0;pointer-events:none;";
    bridgeReady = false;
    configuredUrl = url;
    const currentFrame = frame;
    const readyPromise = new Promise(function (resolve, reject) {
      readyResolver = resolve;
      readyRejecter = reject;
      clearTimeout(readyTimer);
      readyTimer = setTimeout(function () {
        if (!bridgeReady) reject(new Error("Bridge belum merespons. Pastikan Web App Apps Script sudah dideploy dengan akses yang sesuai."));
      }, 20000);
    });
    document.body.appendChild(currentFrame);
    currentFrame.src = url;
    return readyPromise;
  }
  window.addEventListener("message", function (event) {
    if (!frame || event.source !== frame.contentWindow || !validResponseOrigin(event.origin)) return;
    const message = event.data;
    if (!message || message.channel !== CHANNEL) return;
    if (message.type === "READY") {
      bridgeReady = true;
      clearTimeout(readyTimer);
      if (readyResolver) readyResolver(true);
      readyResolver = null;
      readyRejecter = null;
      return;
    }
    if (message.type === "RESPONSE" && typeof message.requestId === "string") {
      const item = pending.get(message.requestId);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(message.requestId);
      if (message.ok) item.resolve(message.result);
      else item.reject(new Error(message.error || "Permintaan ke Apps Script gagal."));
    }
  });
  function requestId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "req-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }
  async function ensureReady() {
    if (bridgeReady && frame) return true;
    const url = configuredUrl || localStorage.getItem(STORAGE_KEY) || "";
    if (!url) throw new Error("URL Apps Script belum diatur pada menu Pengaturan.");
    if (!frame || !frame.isConnected || configuredUrl !== validateUrl(url)) {
      await makeFrame(validateUrl(url));
    } else if (!bridgeReady) {
      await new Promise(function (resolve, reject) {
        readyResolver = resolve;
        readyRejecter = reject;
        clearTimeout(readyTimer);
        readyTimer = setTimeout(function () { reject(new Error("Waktu koneksi Apps Script habis.")); }, 20000);
      });
    }
    return true;
  }
  async function call(action, payload) {
    await ensureReady();
    const id = requestId();
    return new Promise(function (resolve, reject) {
      const timer = setTimeout(function () {
        pending.delete(id);
        reject(new Error("Permintaan Apps Script melewati batas waktu."));
      }, 25000);
      pending.set(id, { resolve: resolve, reject: reject, timer: timer });
      frame.contentWindow.postMessage({
        channel: CHANNEL,
        type: "REQUEST",
        requestId: id,
        action: action,
        payload: payload || {}
      }, "*");
    });
  }
  async function connect(url) {
    const normalized = validateUrl(url);
    localStorage.setItem(STORAGE_KEY, url.trim());
    sessionToken = "";
    await makeFrame(normalized);
    const result = await call("ping", {});
    return result;
  }
  function schemaCounts(data) {
    const result = [];
    let total = 0;
    Object.keys(data || {}).forEach(function (category) {
      const count = Array.isArray(data[category]) ? data[category].length : 0;
      result.push(category + ": " + count);
      total += count;
    });
    return { total: total, categories: result };
  }
  function initSettings() {
    const container = document.querySelector("#page-settings .settings-grid");
    if (!container || $("bridgeSettings")) return;
    const card = document.createElement("section");
    card.className = "panel bridge-settings";
    card.id = "bridgeSettings";
    card.innerHTML =
      '<span class="setting-icon">⇄</span><h2>Integrasi Google Apps Script</h2>' +
      '<p>Masukkan URL Web App dari project Apps Script setelah backend v2 dipasang dan dideploy.</p>' +
      '<label class="bridge-label" for="appsScriptUrl">URL Web App Apps Script</label>' +
      '<input id="appsScriptUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="url">' +
      '<div class="bridge-actions"><button class="btn btn-primary" id="connectAppsScript">Simpan & tes koneksi</button><button class="btn btn-outline" id="testPublicData" disabled>Uji baca data</button></div>' +
      '<div id="bridgeStatus" class="bridge-status neutral" role="status">Belum dikonfigurasi. Backend lama belum dihubungkan.</div>' +
      '<small class="bridge-footnote">URL disimpan di browser perangkat ini. Password dan token sesi tidak disimpan di localStorage.</small>';
    container.appendChild(card);
    const saved = localStorage.getItem(STORAGE_KEY) || "";
    $("appsScriptUrl").value = saved;
    if (saved) status("URL tersimpan. Tekan “Simpan & tes koneksi” setelah backend v2 dipasang.", "neutral");

    $("connectAppsScript").addEventListener("click", async function () {
      const button = $("connectAppsScript");
      button.disabled = true;
      status("Menghubungkan ke Apps Script…", "loading");
      try {
        const result = await connect($("appsScriptUrl").value);
        status("Bridge aktif · " + (result.version || "versi terhubung") + " · " + result.service, "success");
        $("testPublicData").disabled = false;
      } catch (error) {
        status(error.message, "error");
        $("testPublicData").disabled = true;
      } finally { button.disabled = false; }
    });
    $("testPublicData").addEventListener("click", async function () {
      const button = $("testPublicData");
      button.disabled = true;
      status("Membaca ringkasan data agregat…", "loading");
      try {
        const result = await call("publicData", {});
        const counts = schemaCounts(result.data || {});
        status("Berhasil membaca " + Object.keys(result.data || {}).length + " kategori · " + counts.total + " baris agregat.", "success");
      } catch (error) {
        status(error.message, "error");
      } finally { button.disabled = false; }
    });
  }

  window.PortalBridge = {
    connect: connect,
    ping: function () { return call("ping", {}); },
    getPublicData: function (category) { return call("publicData", category ? { category: category } : {}); },
    getAdminData: function (category) {
      if (!sessionToken) return Promise.reject(new Error("Login administrator diperlukan."));
      return call("adminData", { sessionToken: sessionToken, category: category || "" });
    },
    login: async function (username, password) {
      const result = await call("login", { username: username, password: password });
      if (result && result.success && result.token) sessionToken = result.token;
      return result;
    },
    logout: async function () {
      if (!sessionToken) return { success: true };
      const current = sessionToken;
      sessionToken = "";
      return call("logout", { sessionToken: current });
    },
    save: function (category, record) {
      if (!sessionToken) return Promise.reject(new Error("Login administrator diperlukan."));
      return call("save", { sessionToken: sessionToken, category: category, record: record });
    },
    remove: function (category, id) {
      if (!sessionToken) return Promise.reject(new Error("Login administrator diperlukan."));
      return call("delete", { sessionToken: sessionToken, category: category, id: id });
    },
    bulkImport: function (category, rows) {
      if (!sessionToken) return Promise.reject(new Error("Login administrator diperlukan."));
      return call("bulkImport", { sessionToken: sessionToken, category: category, rows: rows });
    },
    hasAdminSession: function () { return !!sessionToken; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSettings);
  else initSettings();
})();