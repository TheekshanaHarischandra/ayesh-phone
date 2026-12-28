# QA Report: Ahesh Mobile POS (2026-12-03)

## Result in short
- Type-check and automated tests (profit, system, regression, simulated cloud sync) pass.
- The app screens, receipts, messages, user manual and documents are in English.
- Automated click test in a throwaway copy of the desktop app (demo data, Owner login): about 560 button clicks, including popups; no crashes and no errors.
- **The installed shop app is still the old version** until it is rebuilt (`npm run build`, then `npm run package:win`).

## Found and fixed
| Problem | Fix |
|---|---|
| Sold-out phone came back with stock 25 after restart; deleted demo products returned | Removed automatic demo data restock |
| Large credit balances were wiped; a test customer was created automatically | Removed that clean-up code |
| Voided credit bill left the customer owing | Void / delete now reverses the money |
| Same invoice number used twice | New numbering with a per-PC code |
| Repair money counted twice or by wrong method in the drawer | Repair payments are recorded with cash / card / credit |
| Supplier cash payments not taken from the drawer | Included |
| Night bills dated to the previous day | Local date is used |
| Logged-out app opened as Owner | Automatic Owner login removed |
| "Register Repair & Print Slip" showed no slip | Slip is shown |
| Installed app could not open the phone portal (404, wrong link) | App now serves the portal page and shows the shop network address |
| Daily auto backup kept only the first save of the day, dated in UTC | Keeps the latest and the day-start copy, using local date |
| Startup could overwrite newer data with the disk copy, or skip edited bills | Disk copy is used only when the app data is missing or older; a damaged disk file falls back to the newest backup |
| Manual item "Add" did nothing with empty fields | Button is disabled until name and price are entered |

The menu was also reduced from 11 items to 6. No feature was removed.

## Tested
- PDF save: invoice, repair intake slip, service report, user manual.
- Print requests: invoice (A4 / 80mm), intake slip, service report, drawer Z-report, profit report (the printer itself was replaced by a stub).
- WhatsApp: links are generated (invoice, credit, repair ready / thank you, drawer report). Nothing was sent.
- Backup save and restore; disk snapshot and daily backup.
- Disk recovery in the isolated app: app data cleared, older, newer, and damaged disk file. A real power cut was not tested.
- Mobile portal on this PC: page, data, adding an expense that arrives in the POS.
- Earlier rounds: hold / resume / void bill, repair delivery, drawer close, bank deposit, salary, stock in, stock adjust, invoice delete, employee add / delete, Staff and Technician menu limits.

## Not tested
- A physical printer. Please print one bill and one repair slip.
- A real phone on the shop Wi-Fi opening the portal (Windows Firewall may need to allow the app).
- Real cloud database and 3 real PCs: waiting for the owner's Gmail and permission. Only a simulated two-PC test ran. See CLOUD_SETUP.md.
- The click test shows that buttons respond without errors. It does not check every figure, covers popups up to two levels deep, skips disabled buttons, and answers "No" to confirmation questions. It ran with the Owner login only.
- The manual item button change was type-checked, not clicked again.

## Known limitations
- Voiding a trade-in bill leaves the traded phone in stock.
- Two PCs selling the last item: the second sale is now refused (tested with a simulated cloud; the SQL rule has not run on a real database). If the connection drops exactly during a sale, the bill may print and be cancelled afterwards with a warning.
- Owner / Staff limits are enforced only in the app.
- **Security:** default password and portal PIN are `1234`, and the portal service on port 5182 has no password. Anyone on the shop Wi-Fi can read sales data or add an expense. Use a private Wi-Fi.
- If the internet is down in cloud mode, saving is paused.
