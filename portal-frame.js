(function () {
  "use strict";

  const STORAGE_KEY = "portal_kepri_apps_script_webapp_url_v1";
  const DEFAULT_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzNbh8otJTSM05zTo3HClUKLtLvIndmAHZAnKhIl4WUYTeP_YGjf6agvQl2eFV7_2DK/exec";
  const MESSAGE_CHANNEL = "PORTAL_KEPRI_PWA";
  const PWA_ORIGIN = "https://varizreza.github.io";
  const $ = function (id) { return document.getElementById(id); };

  let activeUrl = "";
  let currentPage = "dashboard";
  let reportStudioPromise = null;
  let adminSourceContext = null;
  const ADMIN_SOURCE_SESSION_KEY = "portal_kepri_admin_source_session_v1";

  function showShellMessage(message) {
    const node = $("toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    window.setTimeout(function () { node.classList.remove("show"); }, 3200);
  }

  function ensureReportStudioLoaded() {
    if (window.PortalReport) return Promise.resolve(true);
    if (reportStudioPromise) return reportStudioPromise;

    reportStudioPromise = new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = new URL("./report-studio.js", document.baseURI).toString();
      script.async = true;
      script.onload = function () {
        if (window.PortalReport) resolve(true);
        else reject(new Error("Modul Report Studio tidak berhasil diinisialisasi."));
      };
      script.onerror = function () {
        reject(new Error("Modul Report Studio gagal dimuat. Periksa koneksi lalu coba lagi."));
      };
      document.head.appendChild(script);
    }).catch(function (error) {
      reportStudioPromise = null;
      throw error;
    });

    return reportStudioPromise;
  }

  function safeStorageGet() {
    try { return localStorage.getItem(STORAGE_KEY) || ""; }
    catch (error) { return ""; }
  }
  function safeStorageSet(value) {
    try { localStorage.setItem(STORAGE_KEY, value); }
    catch (error) { /* Current page can still run when browser storage is disabled. */ }
  }
  function validateAppsScriptUrl(value) {
    let url;
    try { url = new URL(String(value || "").trim()); }
    catch (error) { throw new Error("URL Web App belum valid. Salin alamat dari Apps Script → Deploy → Manage deployments."); }

    if (url.protocol !== "https:" ||
        url.hostname !== "script.google.com" ||
        !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(url.pathname)) {
      throw new Error("Gunakan URL Web App Apps Script yang berakhiran /macros/s/ID_DEPLOYMENT/exec.");
    }
    url.hash = "";
    return url.toString();
  }
  function activatePage(name) {
    currentPage = name;
    document.querySelectorAll(".page").forEach(function (page) {
      page.classList.toggle("active", page.id === "page-" + name);
    });
    document.body.classList.toggle("portal-report-mode", name === "reports");
    document.body.classList.toggle("portal-settings-mode", name === "settings");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function showSetupError(message) {
    const node = $("portalConnectError");
    if (node) node.textContent = message || "";
  }
  function showSettingsError(message) {
    const node = $("pwaSettingsError");
    if (node) node.textContent = message || "";
  }
  function renderPortal(url) {
    const frame = $("portalAppFrame");
    if (!frame) return;
    activeUrl = url;
    safeStorageSet(url);
    activatePage("dashboard");
    if ($("portalSetupPanel")) $("portalSetupPanel").hidden = true;
    if ($("portalFramePanel")) $("portalFramePanel").hidden = false;
    if (frame.getAttribute("src") !== url) frame.src = url;
  }
  function openInitialSetup(message) {
    activeUrl = "";
    if ($("portalFramePanel")) $("portalFramePanel").hidden = true;
    if ($("portalSetupPanel")) $("portalSetupPanel").hidden = false;
    if ($("portalAppUrl")) $("portalAppUrl").value = "";
    showSetupError(message || "");
    activatePage("dashboard");
  }
  function openSettingsFromAdmin() {
    if (!recoverActiveUrl()) {
      openInitialSetup("Alamat aplikasi belum dikonfigurasi. Masukkan URL Web App untuk melanjutkan.");
      return false;
    }
    if ($("pwaSettingsUrl")) $("pwaSettingsUrl").value = activeUrl;
    showSettingsError("");
    activatePage("settings");
    return true;
  }
  function recoverActiveUrl() {
    if (activeUrl) return true;
    const saved = safeStorageGet();
    try {
      activeUrl = validateAppsScriptUrl(saved || DEFAULT_APPS_SCRIPT_URL);
      if (!saved) safeStorageSet(activeUrl);
      return true;
    } catch (error) {
      return false;
    }
  }

  function openReportStudioFromAdmin(context) {
    if (context) adminSourceContext = context;
    if (adminSourceContext) window.__PORTAL_ADMIN_SOURCE_CONTEXT = adminSourceContext;
    showShellMessage("Membuka Report Studio...");
    return ensureReportStudioLoaded()
      .then(function () {
        activatePage("reports");
        if (adminSourceContext && window.PortalReport && typeof window.PortalReport.connectAdminSource === "function") {
          return window.PortalReport.connectAdminSource(adminSourceContext).then(function () { return true; });
        }
        return true;
      })
      .catch(function (error) {
        showShellMessage(error.message || "Report Studio gagal dibuka.");
        return false;
      });
  }
  function returnToPortal() {
    if (!activeUrl) return openInitialSetup("");
    activatePage("dashboard");
  }
  function isAppsScriptOrigin(origin) {
    try {
      const url = new URL(origin);
      if (url.protocol !== "https:") return false;
      const host = url.hostname.toLowerCase();
      return host === "script.google.com" ||
        host === "script.googleusercontent.com" ||
        host.endsWith(".script.googleusercontent.com");
    } catch (error) {
      return false;
    }
  }
  function isFrameDescendant(rootWindow, candidateWindow, depth) {
    if (!rootWindow || !candidateWindow || depth > 6) return false;
    if (rootWindow === candidateWindow) return true;

    try {
      const childFrames = rootWindow.frames;
      for (let i = 0; i < childFrames.length; i++) {
        const child = childFrames[i];
        if (child === candidateWindow || isFrameDescendant(child, candidateWindow, depth + 1)) return true;
      }
    } catch (error) {
      return false;
    }
    return false;
  }

  const handledBridgeRequests = Object.create(null);

  function onAppsScriptMessage(event) {
    const message = event.data;
    if (!message || message.channel !== MESSAGE_CHANNEL) return;

    const allowed = ["OPEN_REPORT_STUDIO", "OPEN_PWA_SETTINGS", "RETURN_TO_PORTAL"];
    if (allowed.indexOf(message.type) === -1) return;

    const requestId = String(message.requestId || "");
    if (requestId && handledBridgeRequests[requestId]) return;
    if (requestId) handledBridgeRequests[requestId] = true;

    function acknowledge(success, errorText) {
      if (!event.source || typeof event.source.postMessage !== "function") return;
      try {
        event.source.postMessage({
          channel: MESSAGE_CHANNEL,
          type: "PWA_TOOL_ACK",
          action: message.type,
          requestId: requestId,
          success: success !== false,
          error: errorText || ""
        }, "*");
      } catch (error) {
        // Navigasi tetap dilakukan meskipun frame Apps Script tidak menerima ACK.
      }
    }

    if (message.type === "OPEN_REPORT_STUDIO") {
      openReportStudioFromAdmin().then(function (success) {
        acknowledge(success !== false, success === false ? "Report Studio gagal dibuka. Periksa URL portal dan pemuatan modul." : "");
      });
      return;
    }

    if (message.type === "OPEN_PWA_SETTINGS") {
      acknowledge(openSettingsFromAdmin());
      return;
    }

    returnToPortal();
    acknowledge(true);
  }

  function bind() {
    const initialForm = $("portalConnectForm");
    if (initialForm) {
      initialForm.addEventListener("submit", function (event) {
        event.preventDefault();
        showSetupError("");
        try {
          const url = validateAppsScriptUrl($("portalAppUrl").value);
          renderPortal(url);
        } catch (error) {
          showSetupError(error.message);
        }
      });
    }

    const settingsForm = $("pwaSettingsForm");
    if (settingsForm) {
      settingsForm.addEventListener("submit", function (event) {
        event.preventDefault();
        showSettingsError("");
        try {
          const url = validateAppsScriptUrl($("pwaSettingsUrl").value);
          renderPortal(url);
        } catch (error) {
          showSettingsError(error.message);
        }
      });
    }

    if ($("pwaSettingsCancel")) $("pwaSettingsCancel").addEventListener("click", returnToPortal);
    if ($("settingsBackToPortal")) $("settingsBackToPortal").addEventListener("click", returnToPortal);
    if ($("reportBackToPortal")) $("reportBackToPortal").addEventListener("click", returnToPortal);

    const frame = $("portalAppFrame");
    if (frame) {
      frame.addEventListener("load", function () {
        // Parent only marks that the source app has loaded; no admin state is inferred from iframe visibility.
        frame.dataset.loaded = "true";
      });
    }

    window.addEventListener("message", onAppsScriptMessage);

    const saved = safeStorageGet();
    try {
      // Device/browser baru otomatis memakai URL Apps Script bawaan.
      // URL lokal yang pernah diubah lewat Pengaturan tetap dihormati.
      renderPortal(validateAppsScriptUrl(saved || DEFAULT_APPS_SCRIPT_URL));
    } catch (error) {
      try { localStorage.removeItem(STORAGE_KEY); } catch (ignore) {}
      try {
        renderPortal(validateAppsScriptUrl(DEFAULT_APPS_SCRIPT_URL));
      } catch (defaultError) {
        openInitialSetup(defaultError.message || error.message);
      }
    }

    // Deep link dari Admin membawa sesi baca-saja sementara, bukan file Excel atau token login admin.
    let requestedTool = "";
    try {
      const params = new URLSearchParams(window.location.search);
      requestedTool = params.get("pwaTool") || "";
      const apiUrl = params.get("adminApi") || "";
      const sessionKey = params.get("adminSession") || "";
      const rawMeta = params.get("adminMeta") || "";

      if (apiUrl && sessionKey) {
        const safeApiUrl = validateAppsScriptUrl(apiUrl);
        const meta = rawMeta ? JSON.parse(rawMeta) : {};
        adminSourceContext = {
          apiUrl: safeApiUrl,
          sessionKey: sessionKey,
          meta: meta,
          expiresAt: Date.now() + (Number(meta.expiresIn) || 1800) * 1000
        };
        try { sessionStorage.setItem(ADMIN_SOURCE_SESSION_KEY, JSON.stringify(adminSourceContext)); } catch (error) {}
      } else {
        try {
          const stored = JSON.parse(sessionStorage.getItem(ADMIN_SOURCE_SESSION_KEY) || "null");
          if (stored && Number(stored.expiresAt || 0) > Date.now()) adminSourceContext = stored;
          else sessionStorage.removeItem(ADMIN_SOURCE_SESSION_KEY);
        } catch (error) {}
      }

      ["pwaTool", "adminApi", "adminSession", "adminMeta"].forEach(function (key) { params.delete(key); });
      if (requestedTool || apiUrl || sessionKey) {
        const query = params.toString();
        const cleanUrl = window.location.pathname + (query ? "?" + query : "") + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    } catch (error) {
      requestedTool = "";
      adminSourceContext = null;
    }

    if (requestedTool === "reports") openReportStudioFromAdmin(adminSourceContext);
    else if (requestedTool === "settings") openSettingsFromAdmin();
  }

  window.PortalFrame = {
    open: function (url) {
      renderPortal(validateAppsScriptUrl(url));
      return true;
    },
    openReportStudio: openReportStudioFromAdmin,
    openSettings: openSettingsFromAdmin,
    returnToPortal: returnToPortal,
    getUrl: function () { return activeUrl || safeStorageGet(); },
    currentPage: function () { return currentPage; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();