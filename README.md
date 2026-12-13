# insplit

A mobile-first progressive web app for splitting invoices of trips, dinners and other events between people.
Frontend only (HTML + CSS + JavaScript modules), no build step, no server, works offline. All data stays on the device.

## Features

- **Events**: create several events (name, description, currency, people, and who usually pays). The last opened event is reopened when the app starts.
- **Event page**: every person with their sum and a **+** button that adds an invoice for that person. Tapping a name lists all of that person's invoices (individual and shared).
- **Shared invoice**: one amount that is split evenly (e.g. a tip or shared dishes) between selected people, plus one amount field per person. The sum is shown live at the bottom.
- **The four invoice types** come from one form:
  | Type | How |
  |---|---|
  | Individual (one person) | **+** next to a person |
  | Evenly split | shared invoice, only the "Split evenly" amount |
  | Different amounts per person | shared invoice, only individual amounts |
  | Split + individual amounts | shared invoice, both |
- **Who paid**: every invoice has a "Who paid?" drop-down, preselected with the event's default payer. The event page shows what each person paid, whether they owe money or get money back, and a **Settle up** list of who pays whom how much.
- **Attachments**: take a photo or choose an image/PDF for any invoice. Photos are downscaled to at most 2000 px and stored as JPEG.
- **All invoices**: list with a description shortened to 40 characters, the sum, and the people involved. Tap an invoice to edit or delete it.
- **PDF report**: the event name and description, the share, paid amount and balance per person, the settle-up payments, every invoice with its payer and how it was split, and an appendix with all photos and PDF pages. Shared via the system share sheet (Web Share API) or downloaded.
- **Languages**: English and German, detected from the system language (can be changed in Settings).
- **Backup**: export/import all data as one JSON file (Settings), e.g. to move to another device.

## Run it

A service worker needs `http://localhost` or HTTPS:

```sh
npm start              # = python3 -m http.server 8080
# open http://localhost:8080
```

Live version: **https://davidotek.github.io/insplit/** (GitHub Pages, served from the `main` branch; `.nojekyll` disables Jekyll processing). On a phone, open it and use "Add to Home Screen" or "Install app". Any other static HTTPS host works too, since all paths are relative.

## Tests

```sh
npm test               # unit tests (money logic, translations, offline cache list), no dependencies
npm i && npm run test:e2e   # optional browser test with playwright-core (set CHROMIUM_PATH if needed)
```

The e2e test runs the whole flow in a mobile viewport, in English (light theme) and German (dark theme). It creates an event with a default payer, adds the different invoice types with a photo and a PDF, checks the balances and settle-up payments, edits and deletes invoices, checks the discard-changes dialog, the PDF report, backup export/import and language switching.

## Design decisions

### Storage: IndexedDB, not LocalStorage
LocalStorage holds only about 5 MB of strings, and a few invoice photos would already fill it. insplit therefore stores everything in **IndexedDB**, which can hold hundreds of MB and stores binary `Blob`s directly. LocalStorage only keeps three small preferences: the last opened event, the language and the last used currency. On the first save the app calls `navigator.storage.persist()` so the browser doesn't evict the data under storage pressure.

| Store | Content |
|---|---|
| `events` | `{id, name, description, currency, people: [{id, name}], defaultPayer, createdAt, updatedAt}` |
| `invoices` | `{id, eventId, description, paidBy, shared, splitAmong: [personId], amounts: {personId: amount}, attachments: [{id, name, type, size}], createdAt, updatedAt}` |
| `files` | `{id, eventId, invoiceId, name, type, blob}`, kept separate so lists never load images |

### Money
- Amounts are **integers in minor units** (cents), so sums never drift through floating point.
- An invoice is `shared` (split evenly between `splitAmong`) plus `amounts` per person. A person's share is their amount plus their part of the split. When the split doesn't divide exactly, the leftover cents go to the first people in event order, so the parts always add up to the invoice total.
- Input accepts `12,50`, `12.50`, `1.234,56`, `1,234.56` and sums like `4,50+3`.
- The currency is chosen per event and locked once invoices exist, because a currency can have a different number of decimals (e.g. JPY has none).
- A person who paid an invoice or still has a share in one can't be removed (rename instead).

### Who paid & settling up
- `paidBy` is a person id or empty ("Not specified"). New invoices preselect the event's `defaultPayer`.
- **Balance** = what a person paid − their share. Only invoices with a payer count, so the balances always add up to zero. Invoices without a payer are mentioned in a note.
- **Settle up** (`settle()` in `money.js`): the biggest debtor pays the biggest creditor, repeated until everybody is even. This needs at most one payment fewer than there are people, and the result is stable (ties follow the people order).

### Navigation
Hash routes (`#/e/<event>/p/<person>/new` …) with real `history` entries. The in-app back button and the Android back gesture behave the same. Forms ask before discarding unsaved changes, both on the back button and on the back gesture.

| Route | Page |
|---|---|
| `#/` | events |
| `#/new`, `#/e/:id/edit` | event form |
| `#/e/:id` | event |
| `#/e/:id/p/:person` | invoices of a person |
| `#/e/:id/p/:person/new` | new individual invoice |
| `#/e/:id/shared` | new shared invoice |
| `#/e/:id/invoices` | all invoices |
| `#/e/:id/i/:invoice` | edit/delete invoice |

### PDF report
Generated on the device with [pdf-lib](https://pdf-lib.js.org) (MIT, vendored in `js/vendor/`, loaded only when a report is created). Attached PDFs are embedded page by page, scaled under a heading, and rotated pages are drawn the way a viewer shows them. Sharing a file requires a fresh tap, so the dialog first creates the PDF and then offers **Share** and **Download**.

### Accessibility
- Semantic HTML: real links and buttons, labels for every field, fieldsets for groups.
- Focus moves to the page heading on navigation. Errors use `role="alert"` and `aria-invalid`, and sums are live regions.
- Touch targets are at least 44 px, there is a visible focus ring, light and dark themes, and reduced motion is respected. Inputs use 16 px text, so iOS doesn't zoom in on focus.
- An axe-core scan of all pages reports no violations in either theme.

### Offline & updates
`sw.js` precaches all files (cache-first). When a new version is deployed, the app shows "A new version is available → Update" instead of reloading on its own, so a half-filled form isn't lost. **Bump `VERSION` in `sw.js` on every deployment.** `tests/sw.test.mjs` fails if a file is missing from the precache list.

## Project structure

```
index.html              app shell
manifest.webmanifest    PWA manifest
sw.js                   service worker (offline cache)
css/app.css             all styles (mobile first, light/dark)
js/app.js               entry: routes, service worker registration
js/nav.js               router, history, unsaved-changes guard, last opened event
js/db.js                IndexedDB access
js/money.js             parsing, formatting, splitting (pure, unit tested)
js/i18n.js              English/German texts, language detection
js/ui.js                DOM helper, icons, dialogs, toasts
js/attachments.js       photo compression, attachment editor
js/report.js            PDF report
js/backup.js            JSON export/import
js/views/*.js           pages
tests/                  unit tests (node:test) and the optional e2e test
```

## Known limitations

- The PDF uses the built-in PDF fonts (Latin-1). Letters outside that set are transliterated (ł → l), emoji are left out, and other scripts appear as `?`. Embedding a Unicode font (pdf-lib + fontkit) would fix this, at about 1 MB more download.
- An invoice has exactly one payer. If two people paid one bill together, enter it as two invoices.
- iOS Safari can delete website data of apps that are not added to the Home Screen after 7 days without use. Install the app, or export a backup regularly.

## License

[MIT](LICENSE). The bundled [pdf-lib](https://pdf-lib.js.org) and the libraries inside it are MIT/0BSD licensed. See `js/vendor/THIRD_PARTY_NOTICES.md`.
