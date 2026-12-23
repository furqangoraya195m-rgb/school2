# Google Sheets manual sync setup

This project now includes **Upload to Sheets** and **Download from Sheets** buttons. Sync is manual only; it does not run in the background.

## Files added/updated
- `Code.gs` — Apps Script API for the spreadsheet.
- `sync/sync-manager.js` — browser-side manual sync client.
- `index.html` — loads sync manager and displays the two buttons.
- `app.js` — connects the buttons to upload/download actions.
- `sw.js` — caches the sync manager and updates the cache version.

## Google Apps Script setup
1. Open the Apps Script project connected to the spreadsheet ID in `Code.gs`.
2. Replace the current script with this repository's `Code.gs`.
3. API Secret has been removed from Code.gs and sync/sync-manager.js.
4. Run `setupSheets()` once if the Login tab has not yet been created.
5. Deploy > Manage deployments > Edit > select **New version** > Deploy. The web app must be accessible to the intended school users.
6. The `sync/sync-manager.js` file contains the latest Apps Script `/exec` URL supplied for this project.

## Use
- Open the PWA while online.
- **Upload to Sheets** sends local records in batches of up to 300.
- **Download from Sheets** merges cloud records by ID. Existing local records with matching IDs are updated.
- Confirm uploads in the Google Sheet or Apps Script **Executions** page. Browser form-posts cannot reliably read the cross-origin Apps Script response body.

## Important limitations and safety
- Take a backup using **Export Backup** before the first sync.
- API Secret is disabled as requested. This means the pull and push data endpoints are also accessible without login verification. The Login screen only verifies entry to the frontend; it does not protect these endpoints. Do not expose sensitive student records publicly until server-side session/token authorization is added.
- The current IndexedDB `remove()` function hard-deletes records. Therefore deleting a record locally does not create a cloud tombstone and cannot delete the corresponding Google Sheets row.
- Download applies cloud tombstones if any exist, but the current app does not create tombstones itself.
- Upload is manual and does not run automatically.
- Test with a backup/copy of the spreadsheet first.


IMPORTANT FORMAT UPDATE
The updated Code.gs stores top-level record fields in separate columns instead of one JSON payload column.
After replacing Code.gs in Apps Script:
1. Save the project.
2. Run setupSheets() once and approve permissions.
3. Deploy > Manage deployments > Edit (pencil) > select New version > Deploy.
4. Keep the same Web App URL in sync/sync-manager.js.
5. Reload the PWA after clearing its site cache if old code remains.
Existing payload-column rows are migrated to separate columns by setupSheets()/the first sync request.
