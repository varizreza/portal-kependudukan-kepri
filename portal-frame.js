(function () {
  "use strict";
  const KEY = "portal_kepri_apps_script_webapp_url_v1";
  const $ = function (id) { return document.getElementById(id); };
  let activeUrl = "";

  function readSavedUrl() {
    try { return localStorage.getItem(KEY) || ""; }
    catch (error) { return ""; }
  }
  function saveUrl(url) {
    try { localStorage.setItem(KEY, url); }
    catch (error) { /* Private browsing may block storage; current session still works. */ }
  }
  function removeSavedUrl() {
    try { localStorage.removeItem(KEY); } catch (error) {}
  }
  function validateUrl(value) {
    let url;
    try { url = new URL(String(value || "").trim()); }
    catch (error) { throw new Error("URL belum valid. Salin URL Web App dari Apps Script."); }

    if (url.protocol !== "https:" ||
        url.hostname !== "script.google.com" ||
        !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(url.pathname)) {
      throw new Error("Gunakan URL Web App Apps Script yang berakhiran /macros/s/ID_DEPLOYMENT/exec.");
    }
    return url.toString();
  }
  function setStatus(message, connected) {
    const label = $("portalFrameStatus");
    if (label) label.textContent = message;
    const settings = $("portalSettingsStatus");
    if (settings) settings.textContent = connected ? "URL tersimpan" : "Belum dikonfigurasi";
  }
  function setFullscreenMode(active) {
    document.body.classList.toggle("portal-fullscreen", !!active);
  }
  function showConnectionForm(message) {
    setFullscreenMode(false);
    if ($("portalSetupPanel")) $("portalSetupPanel").hidden = false;
    if ($("portalFramePanel")) $("portalFramePanel").hidden = true;
    if ($("portalConnectError")) $("portalConnectError").textContent = message || "";
    if ($("portalAppUrl")) $("portalAppUrl").value = activeUrl || readSavedUrl();
  }
  function openPortal(url) {
    activeUrl = url;
    saveUrl(url);
    setFullscreenMode(true);
    const frame = $("portalAppFrame");
    const panel = $("portalFramePanel");
    const form = $("portalSetupPanel");
    if (!frame || !panel || !form) return;

    form.hidden = true;
    panel.hidden = false;
    setStatus("Menghubungkan ke aplikasi Google Apps Script…", true);
    frame.src = url;
  }
  function init() {
    // Navigasi utama berpindah antara Portal Utama dan Report Studio.
    document.addEventListener("click", function (event) {
      const nav = event.target.closest("[data-page], [data-open]");
      if (!nav) return;
      const target = nav.dataset.page || nav.dataset.open;
      if (target === "dashboard" && activeUrl) setFullscreenMode(true);
      else if (target && target !== "dashboard") setFullscreenMode(false);
    });
    const form = $("portalConnectForm");
    const saved = readSavedUrl();
    if ($("portalAppUrl")) $("portalAppUrl").value = saved;

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if ($("portalConnectError")) $("portalConnectError").textContent = "";
        try {
          const url = validateUrl($("portalAppUrl").value);
          openPortal(url);
        } catch (error) {
          if ($("portalConnectError")) $("portalConnectError").textContent = error.message;
        }
      });
    }

    const frame = $("portalAppFrame");
    if (frame) {
      frame.addEventListener("load", function () {
        if (!activeUrl) return;
        setStatus("Halaman aplikasi sumber telah dimuat. Login dan data mengikuti Apps Script.", true);
      });
    }

    if ($("portalReloadButton")) {
      $("portalReloadButton").addEventListener("click", function () {
        if (!activeUrl || !frame) return;
        setStatus("Memuat ulang aplikasi sumber…", true);
        frame.src = activeUrl;
      });
    }

    if ($("portalOpenNewTab")) {
      $("portalOpenNewTab").addEventListener("click", function () {
        if (activeUrl) window.open(activeUrl, "_blank", "noopener,noreferrer");
      });
    }

    if ($("portalChangeUrl")) {
      $("portalChangeUrl").addEventListener("click", function () {
        showConnectionForm("");
      });
    }

    if (saved) {
      try { openPortal(validateUrl(saved)); }
      catch (error) { removeSavedUrl(); showConnectionForm(error.message); }
    } else {
      showConnectionForm("");
    }
  }

  window.PortalFrame = {
    getUrl: function () { return activeUrl || readSavedUrl(); },
    open: function (value) {
      const url = validateUrl(value);
      openPortal(url);
      return url;
    },
    clear: function () {
      removeSavedUrl();
      activeUrl = "";
      showConnectionForm("");
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();