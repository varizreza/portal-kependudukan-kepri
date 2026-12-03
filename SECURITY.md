# Security Policy

This is a public frontend repository. Only static application source and non-sensitive documentation may be committed.

Never commit:
- NIK, KK numbers, names, exact addresses, phone numbers, or identifiable population records.
- Raw data files, report exports, backups, or screenshots containing personal information.
- Passwords, tokens, API keys, private Spreadsheet IDs, Apps Script deployment credentials, or default production logins.

Report Generator reads selected CSV and Excel files in the browser. Do not add automatic upload or telemetry of these source files without a separate privacy and security review.

Before connecting Apps Script:
- Remove hardcoded credentials and default passwords.
- Enforce authorization on the server for every read/write action.
- Validate action names, input schema, file sizes, and returned fields server-side.
- Do not treat hidden buttons, iframe messages, or client-side role flags as authorization.
- Restrict iframe messaging to explicit origins and validate message origin and payload schema.
- Return only fields required by the authorized caller.
