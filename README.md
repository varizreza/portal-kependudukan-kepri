# Portal Kependudukan Kepri

PWA full-screen entry point for the existing Portal Data Kependudukan Kepri Apps Script application, with a browser-local Report Studio.

## User experience

- No external left sidebar or PWA navigation rail.
- The existing Google Apps Script portal occupies the full browser viewport.
- Apps Script keeps its own dashboard, GIS, login, admin, and operational menus.
- A visible **Login Admin** button opens the existing server-validated login flow.
- All existing settings remain in the Apps Script Admin Panel and are shown only after admin login.
- PWA-specific settings (changing the Apps Script Web App URL) are opened from the authenticated Admin Panel, not from a public PWA menu.
- Report Studio is also opened from the authenticated Admin Panel.
- The PWA shell keeps the Apps Script session in its iframe while switching to Report Studio or PWA settings, then returns to the portal.

## Architecture

- **GitHub Pages / PWA:** full-screen shell and local Report Studio.
- **Existing Google Apps Script Web App:** dashboard, GIS, administrator authentication, CRUD, imports, data requests, visitor statistics, current settings, and exports.
- **Google Spreadsheet / Drive:** current data and document stores used by the original Apps Script application.

This architecture preserves the Apps Script `google.script.run` runtime and existing business logic rather than replacing the backend with a second API.

## First-time configuration

If the portal URL has not been saved on a device, the PWA displays a one-time connection form. Paste the Web App URL from Apps Script → Deploy → Manage deployments (the URL ending in `/exec`). After saving, the connection setting is no longer shown in the public PWA interface. To change it later, log in through **Login Admin** and use **Menu Admin → Pengaturan Aplikasi**.

The URL is stored only in that browser/device. It is not committed to this public repository. No admin password or session token is stored by the PWA shell.

## Report Studio

Report Studio is now reachable from **Login Admin → Menu Admin → Report Studio**. It reads CSV/XLS/XLSX locally in the browser and supports:
- Sheet/header and column selection, grouping, raw table preview, and filters.
- SUM, COUNT, AVERAGE, MIN, MAX, and percentage-of-total.
- Table/chart preview, report title/period/source, optional logo.
- A4/A3/Legal, portrait/landscape, and table header color.
- Export to Excel and print / Save as PDF through the browser print dialog.

The selected source file is not uploaded to Apps Script or GitHub.

## Corrected Apps Script source

The corrected ZIP supplied by the owner contains the original nine-category portal. A full security and PWA integration patch package is prepared separately; it must be applied to the private Apps Script project and redeployed. The public repository intentionally does not mirror the complete Apps Script source.

## GitHub Pages

Repository Settings → Pages → Build and deployment → Source: **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the PWA whenever `main` changes.

## Security

- The original Apps Script login checks the admin session on the server for privileged operations.
- Settings are located inside the existing Admin Panel, which is displayed only after successful login.
- The two PWA navigation messages only switch the parent PWA view; they do not carry tokens, credentials, or personal data.
- This UI visibility does not replace server authorization. Keep all privileged Apps Script methods protected by `requireAdmin_()`.
- This public repository must not contain NIK, names, KK numbers, addresses, raw population files, Spreadsheet IDs, passwords, tokens, or private deployment details.
