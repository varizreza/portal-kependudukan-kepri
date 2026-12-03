# Portal Kependudukan Kepri

PWA entry point for the existing Portal Data Kependudukan Kepri Apps Script application, with a separate browser-local Report Studio.

## Current architecture

- **GitHub Pages / PWA:** installable entry point, responsive navigation, app-shell cache, and Report Studio.
- **Existing Google Apps Script Web App:** the full source application remains responsible for dashboard, GIS, user/admin authentication, CRUD, imports, data requests, visitor statistics, and existing exports.
- **Google Spreadsheet / Drive:** remain the existing data and file stores used by Apps Script.

The Apps Script application opens inside a full-height workspace. The PWA navigation stays available on the left; when the existing portal is open, the PWA's extra top bar and page scroll are hidden so the Apps Script page gets the available height. Only the embedded source application scrolls. This preserves the existing `google.script.run` runtime and business logic.

## Configure the portal URL

1. Open the PWA: https://varizreza.github.io/portal-kependudukan-kepri/
2. On **Portal Utama**, paste the Web App URL from Apps Script → Deploy → Manage deployments.
3. Use the URL ending in `/exec`, for example `https://script.google.com/macros/s/DEPLOYMENT_ID/exec`.
4. Select **Simpan & buka portal**.

The URL is stored in local browser storage on that device only. It is not committed to this public repository. The PWA does not store administrator passwords or session tokens for the embedded app.

## Report Studio

Report Studio remains a separate PWA module. It reads the selected CSV/Excel file in the browser and provides:
- CSV, XLS, and XLSX input (Excel library is loaded from a CDN).
- Sheet/header and column selection, filters, grouping, and raw table preview.
- SUM, COUNT, AVERAGE, MIN, MAX, and percentage-of-total.
- Table and chart preview, report title/period/source, optional logo.
- A4/A3/Legal, portrait/landscape, and table header color.
- Export to Excel and print / Save as PDF using the browser print dialog.

The selected source file is not uploaded by Report Studio. The exported report is generated on the device.

## Corrected Apps Script source

The corrected ZIP supplied by the owner contains the complete original portal with 9 categories and its existing features. It is not mirrored into this public repository because the Apps Script project contains maintenance and server code that should not be published wholesale.

A local security patch package is prepared separately. It makes setup, schema upgrade, repair, and related helpers private to Apps Script; it has not been installed into the live Apps Script deployment. See `SOURCE_AUDIT.md` for the actual source review and its risks.

## Important boundaries

- Changes to the PWA wrapper and Report Studio can be committed here and published automatically.
- Changes to the iframe-hosted Apps Script application must be applied to the private Apps Script project and redeployed separately.
- The service worker caches the PWA shell only. The embedded Apps Script application still requires an internet connection.
- The corrected ZIP contains a placeholder Spreadsheet ID. Set the real ID only in the private Apps Script project, never in this public repository.

## GitHub Pages

Repository Settings → Pages → Build and deployment → Source: **GitHub Actions**. The workflow in `.github/workflows/pages.yml` deploys the static PWA when `main` changes.

## Security

Read `SOURCE_AUDIT.md` and `SECURITY.md` before changing the Apps Script project. The current Web App manifest uses `ANYONE_ANONYMOUS`; public endpoints are expected to return only approved aggregate statistics. Ensure no individual-level personal records (NIK, full names, KK numbers, or detailed addresses) are present in sheets accessible to public endpoints.
