# Portal Kependudukan Kepri

PWA entry point for the existing Portal Data Kependudukan Kepri Apps Script application, with a separate browser-local Report Studio.

## Current architecture

- **GitHub Pages / PWA:** installable entry point, responsive navigation, app-shell cache, and Report Studio.
- **Existing Google Apps Script Web App:** the full source application remains responsible for dashboard, GIS, user/admin authentication, CRUD, imports, data requests, visitor statistics, and existing exports.
- **Google Spreadsheet / Drive:** remain the existing data and file stores used by Apps Script.

The Apps Script application is opened inside a full-size iframe. This deliberately preserves its existing `google.script.run` runtime and business logic. The source project's `doGet()` already uses `setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)`, which allows the page to be embedded.

## Configure the portal URL

1. Open the PWA: https://varizreza.github.io/portal-kependudukan-kepri/
2. On **Portal Utama**, paste the Web App URL from Apps Script → Deploy → Manage deployments.
3. Use the URL ending in `/exec`, for example `https://script.google.com/macros/s/DEPLOYMENT_ID/exec`.
4. Select **Simpan & buka portal**.

The URL is stored in local browser storage on that device only. It is not committed to this public repository. The PWA does not store administrator passwords or session tokens for the embedded app.

## Report Studio

Report Studio is separate from the Apps Script iframe. It reads the selected CSV/Excel file in the browser, and provides:

- CSV, XLS, and XLSX input (Excel library is loaded from a CDN).
- Sheet/header selection, column selection, filters, and grouping.
- SUM, COUNT, AVERAGE, MIN, MAX, and percentage-of-total.
- Table and chart preview, report title/period/source, optional logo.
- A4/A3/Legal, portrait/landscape, and table header color.
- Export to Excel and print / Save as PDF using the browser print dialog.

The selected source file is not uploaded by Report Studio. The exported report is generated on the device.

## Important boundaries

- This repository currently contains the PWA wrapper and local Report Studio. The complete Apps Script source was reviewed from the corrected ZIP but has not yet been mirrored into this repository.
- Changes to the iframe-hosted Apps Script application still need to be applied to the Apps Script project and redeployed. Changes to the PWA wrapper and Report Studio can be committed here and published automatically.
- The service worker caches the PWA shell only. The embedded Apps Script application still requires an internet connection.
- The ZIP supplied for source review contains a placeholder Spreadsheet ID. Set the real ID only in the private Apps Script project, not in this public repository.

## GitHub Pages

Repository Settings → Pages → Build and deployment → Source: **GitHub Actions**. The workflow in `.github/workflows/pages.yml` deploys the static PWA when `main` changes.

## Security

Read `SOURCE_AUDIT.md` and `SECURITY.md` before operating on the Apps Script project. In particular, do not run the current `setupDatabase()` on a production spreadsheet: the supplied implementation clears/rebuilds data sheets and seeds an initial administrator.
