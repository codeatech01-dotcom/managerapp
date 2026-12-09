# Codea — Customer Manager (PWA)

A mobile-first Progressive Web App to manage customers, services, payments, and invoices for **Codea**.

## 🚀 How to Deploy

### Option 1 — Free hosting with a public URL (recommended)
1. Push this folder to a **GitHub** repo.
2. Enable **GitHub Pages** (Settings → Pages → deploy from main).
3. Your app is now live at `https://<username>.github.io/<repo>/`.

Other free options: **Netlify Drop** (drag & drop the folder), **Vercel**, **Cloudflare Pages**, **Firebase Hosting**.

### Option 2 — Run locally
Any static server works. Example with Python:
```
cd codea-app
python3 -m http.server 8080
```
Open `http://localhost:8080` in your phone browser (same Wi-Fi) or desktop.

### Install on Phone
- **Android**: Open in Chrome → menu → *Add to Home Screen* / *Install app*
- **iOS**: Open in Safari → Share → *Add to Home Screen*

## 🟢 Supabase setup (database, files and login)

The project **codea** (Frankfurt) is already set up and `config.js` points at it.

To set up a new project from scratch, run these in **SQL Editor**, in order:
1. `supabase/schema.sql`
2. `supabase/002_shop_roles_features.sql`
3. `supabase/003_owner_backups_lockdown.sql` (edit the two emails first)

Then deploy `supabase/functions/manage-staff` as an Edge Function (it lets the owner add staff from the app), and turn **off** “Allow new users to sign up” under Authentication → Sign In / Providers.

### Who can do what
| | Owner | Staff |
|---|---|---|
| Customers, items, payments, notes, order status | ✅ | ✅ (add/edit) |
| Delete customers or payments | ✅ | ❌ |
| See cost, profit, reports, expenses | ✅ | ❌ |
| Products | ✅ edit | 👀 view (no cost) |
| Settings, staff, trash, history, backups, export | ✅ | ❌ |

These limits are enforced by the database itself (Row Level Security and triggers), not only hidden in the app.

### Features
- WhatsApp: payment reminders, "order is ready", thank-you, and send the invoice PDF
- Invoices with numbers in order (INV-0001…), each item, shop details, LBP balance, Arabic support
- Prices in USD with LBP shown alongside; payments and expenses can be entered in LBP at your exchange rate
- Customer list filters (owes money, paid, ordered, ready, delivered) and sorting (waiting longest, owes most…)
- Search by name, phone, item, note or invoice number
- Products with cost, price and stock; stock goes down automatically when sold
- Reports per month: sales, money received, profit, expenses, net profit, best sellers; Excel export
- Expenses (rent, stock, salaries, delivery…)
- Staff accounts, trash bin (30 days), change history, nightly backups (30 days)
- Dated notes, order status, swipe between photos
- Pro UI: home with trends, goal and a Today card; loading placeholders; list sections with swipe actions; payment ring and timeline; big number pad; grouped settings; side-by-side layout on tablets and computers (shortcuts: N new customer, / search, P payment); pull down to refresh; Undo
- Polish: in-app dialogs, unsaved form drafts, duplicate customer warning, item name suggestions, barcode scanning for products (Chrome on Android), offline banner, chart ranges with tap-for-amount, "last changed by", reminder hints on rows, A–Z letters, remembered scroll position
- English / Arabic with right-to-left layout; light and dark mode

### Files
```
index.html      page layout
styles.css      design (light/dark, Arabic RTL)
i18n.js         language switch;  i18n-ar.js  Arabic text
app.js          core: sign-in, roles, offline sync, storage, money helpers
customers.js    customer form, WhatsApp, photo viewer, imports
ui.js           home, customer list, customer page, number pad, wide layout, shortcuts
invoice.js      invoice PDF
shop.js         products, reports, expenses, settings
supabase/       database setup and the staff Edge Function
```

## 🖼 Logo Assets
The app is already branded with the official Codea logo across every touchpoint:
- `icons/logo.png` — used in login screen, top bar, and PDF invoices
- `icons/logo-wide.png` — padded version used for PDF invoice headers
- `icons/icon-192.png` / `icon-512.png` — PWA install icons (shown on phone home screen after install)
- `icons/favicon.png` — browser tab icon

To update the logo later, replace these files with new PNGs of the same names.

## 🔒 Security Notes
- Data is protected by Supabase Auth + Row Level Security: only the signed-in owner can read or change their customers and files.
- Keep sign-ups disabled in Supabase so nobody else can create an account.
- Never put the `service_role` key in `config.js` or anywhere in this repo.
- Never commit real customer data to a public git repo.

## 📞 Support
Everything is self-contained HTML/CSS/JS — no build step, no dependencies to install. Just open `index.html`.

## Loaders (loaders.js)
Each moment has its own animation: neon sign when the app opens, dollar–lira coin while signing in, dots chasing the loop while syncing, customers gathering on first load, a receipt printing for invoices, a laser on the barcode scanner, a calculator for Excel, a circuit for backups, a terminal for change history, the logo filling while uploading, a swinging price tag when there are no products, the team orbiting while staff changes, a shopping bag when a new order is saved, a cash counter after a payment, a PAID stamp when paid in full, WhatsApp ticks for reminders, and a flap board when the exchange rate changes. All respect "reduce motion".

## Invoices: A4 or 80 mm
The invoice screen has a switch between **A4** (full page, coloured header, table, totals box, signature lines) and **80 mm** (thermal receipt with the Codea badge). The last choice is remembered on each device; the usual size and the invoice colour are set in Settings → Shop details (columns `invoice_color`, `invoice_format`, see `supabase/005_invoice_style.sql`). Print sends the page at its real size (A4 or an 80 mm roll).
