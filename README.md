# School Management System

Offline-first school administration starter project for GitHub + Cloudflare Pages.

## Included modules
- Dashboard
- Teacher hiring / register
- Student admission and update
- Subject setup
- Lesson planner
- Teacher attendance
- Student attendance
- Monthly tests
- First Term, Mid Term and Annual exam results
- Attendance reports
- Student result cards
- JSON backup export and import

## Run locally
Because IndexedDB and service workers work best on HTTP(S), run this folder using a local static server (for example VS Code Live Server). You can also deploy it directly to Cloudflare Pages.

## GitHub + Cloudflare Pages
1. Upload the complete folder contents to one GitHub repository.
2. In Cloudflare, open Workers & Pages > Create > Pages > Connect to Git.
3. Select the repository.
4. Framework preset: None.
5. Build command: leave empty.
6. Build output directory: `/` (or leave the default root setting as directed by the Cloudflare UI).
7. Deploy.

## Important data note
Records are saved in IndexedDB in the current browser profile on the current device. They are not automatically shared between devices. Export JSON backups regularly. Clearing browser site data can remove local records.

## Google Sheets sync
The `sync/` folder is intentionally reserved for the later Google Apps Script integration. The current package does not yet upload/download records to Google Sheets. A secure Apps Script endpoint, conflict policy, and per-record sync cursors must be added and tested before enabling cloud sync.

## Suggested future sync architecture
- `sync/sync-manager.js`: queue, status, incremental sync orchestration.
- `sync/cloud-sync.js`: HTTP client for Apps Script endpoint.
- `google-apps-script/Code.gs`: validation, sheet setup, incremental upload/download API.

## Single Google Sheets login
1. Open the Apps Script project attached to the spreadsheet configured in `Code.gs`.
2. Replace `Code.gs` with this package's updated file and save.
3. Run `setupSheets()` once from the Apps Script editor and approve permissions. This creates a `Login` tab if missing.
4. In the `Login` tab, row 1 contains `Username` and `PIN`; change the starter values in row 2 (`admin` / `1234`) to your own credentials.
5. Deploy the Apps Script as a Web App (Execute as: Me; access: Anyone), then ensure the deployment URL in `sync/sync-manager.js` is the current `/exec` URL.
6. Publish the updated website. Each page reload starts at the login screen; logging out also returns to login.

Only the first account row (row 2) is used. Keep the spreadsheet and Apps Script access restricted. The existing API key is still present in the browser sync client as in the original project; this is not equivalent to a fully hardened identity provider.
