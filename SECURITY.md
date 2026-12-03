# Security Policy

This is a public PWA repository. Only frontend source and non-sensitive documentation may be committed.

Never commit:
- NIK, KK numbers, names, exact addresses, phone numbers, individual-level population data, or source spreadsheets.
- Report exports, backups, or screenshots containing identifiable data.
- Spreadsheet IDs, Drive folder IDs, deployment secrets, passwords, hashes, salts, API keys, or session tokens.

## Apps Script application

The source project is deployed with anonymous web-app access so the public dashboard can be viewed. Therefore:

- Keep all admin mutations behind server-side token validation (`requireAdmin_`).
- Do not expose setup, schema migration, repair, or authorization helpers as callable public Apps Script functions.
- Review every globally named Apps Script function: browser clients can call functions exposed by `google.script.run`.
- Ensure publicly readable sheets contain only approved aggregate statistics, never individual-level personal records.
- Protect data-request tracking from email enumeration and review access to Drive file links.
- Set allowed export email domains in the private Apps Script configuration if exports should be restricted.
- Do not run destructive setup functions on production without backup and a verified migration plan.

## Report Studio

CSV/Excel input is processed in the browser and is not uploaded to the repository or Apps Script. Do not add source-file uploads or telemetry without a separate privacy and security review.
