# Source security patch notes

A local patch package is available to the repository owner from this conversation. It is based on the corrected ZIP supplied by the owner. The patch changes only Apps Script helper visibility and maintenance safety guards; it is not deployed to the live Web App automatically.

Before replacing Apps Script files, create a backup of the project and Spreadsheet. Test the patch in a copy of the project. Do not run `setupDatabase_()` on a populated Spreadsheet. Do not run `upgradeDatabaseSchema_('BACKUP_SUDAH_DIBUAT')` without a recoverable backup.

The Apps Script web app still uses `ANYONE_ANONYMOUS`. Confirm that publicly readable sheets contain only approved aggregate data.
