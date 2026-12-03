"use strict";
(function () {
  const $ = function (id) { return document.getElementById(id); };
  let deferredInstall = null;

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredInstall = event;
  });

  window.PortalInstall = {
    prompt: async function () {
      if (!deferredInstall) return false;
      deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
      return true;
    }
  };

  window.addEventListener("appinstalled", function () {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = "Portal berhasil dipasang di perangkat.";
    toast.classList.add("show");
    window.setTimeout(function () { toast.classList.remove("show"); }, 2800);
  });
})();