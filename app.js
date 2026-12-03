"use strict";
(function () {
  const $ = function (id) { return document.getElementById(id); };
  let deferredInstall = null;

  function openPage(name) {
    document.querySelectorAll(".page").forEach(function (page) {
      page.classList.toggle("active", page.id === "page-" + name);
    });
    document.querySelectorAll(".nav-link").forEach(function (button) {
      button.classList.toggle("active", button.dataset.page === name);
    });
    const labels = {
      dashboard: "Portal Utama",
      reports: "Pengolahan Data",
      settings: "Pengaturan",
      admin: "Panel Administrator"
    };
    if ($("crumbTitle")) $("crumbTitle").textContent = labels[name] || "Dashboard";
    if ($("sidebar")) $("sidebar").classList.remove("open");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  document.querySelectorAll("[data-page]").forEach(function (button) {
    button.addEventListener("click", function () { openPage(button.dataset.page); });
  });
  document.querySelectorAll("[data-open]").forEach(function (button) {
    button.addEventListener("click", function () { openPage(button.dataset.open); });
  });

  if ($("menuToggle")) {
    $("menuToggle").addEventListener("click", function () {
      $("sidebar").classList.toggle("open");
    });
  }

  if ($("yearNow")) $("yearNow").textContent = new Date().getFullYear();
  if ($("swStatus")) $("swStatus").textContent = ("serviceWorker" in navigator) ? "Didukung browser" : "Tidak didukung";

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredInstall = event;
    if ($("installBtn")) $("installBtn").hidden = false;
  });
  if ($("installBtn")) {
    $("installBtn").addEventListener("click", async function () {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
      $("installBtn").hidden = true;
    });
  }
  window.addEventListener("appinstalled", function () {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = "Portal berhasil dipasang pada perangkat.";
    toast.classList.add("show");
    setTimeout(function () { toast.classList.remove("show"); }, 2800);
  });
})();