# PriBudget

PriBudget is an open-source, mobile-first personal finance and household ledger designed for clarity on both `375px` phones and desktop screens. It ships with English, Hindi, and Marathi interfaces, bank-grade loan math, an optional AI Assistant with offline Indian bank SMS/CSV statement import, full JSON/CSV data portability, and installable PWA support.

All asset paths are relative (`./...`), so PriBudget runs directly on **GitHub Pages**, **Vercel**, **Cloudflare Pages**, or any static HTTP server with zero build step.

## Highlights

- **Mobile-first Overview & Banker Ratios:** Net Worth (`Total Assets − Total Outstanding Debt`), **EMI-to-Income Ratio (FOIR %)** with Healthy / Moderate / High indicators, Monthly Cashflow, and crisp single-column rupee cards with a 5-tab mobile bottom bar.
- **Decluttered Header & Settings Hub:** Minimal 3-item top header (**PriBudget** brand, **Active Profile / Circle** pill, **Settings** gear). Themes (**Warm Beige**, **Crisp Light**, **Matte Dark**), languages (**EN / हिन्दी / मराठी**), font size toggle, circles/access controls, backups, Quick PIN, AI API key setup, PWA install/update controls, and legal policies live inside Settings.
- **Bank-Grade Loan Engine:** Supports **Reducing Balance (Standard EMI)**, **Interest-Only / Bullet**, and **Flat Rate** loans (showing effective reducing APR), **Monthly / Quarterly / Annually** compounding, manual EMI override, principal part-payments, a true month-by-month **Prepayment Simulator** (**Reduce Tenure vs. Reduce EMI**), and a collapsible **Year-by-Year Amortization Schedule**.
- **Full Add / Edit / Delete Everywhere:** Manage Loans, Income & Rent, Assets (`Real Estate`, `FD / RD`, `Mutual Funds / Stocks`, `Gold`, `Cash / Bank`, `Other`), Home Bills, and daily expenses with safe in-app confirmation modals.
- **In-App AI Assistant & Offline Bank SMS / CSV Import:** Floating **AI** drawer accessible from every screen. Works **offline without an API key** for totals/FOIR Q&A, structured commands, and importing Indian bank SMS alerts (SBI, HDFC, ICICI, Axis, Kotak, etc.) or bank CSV statements. Add your own free **Gemini API key** in Settings for full natural-language understanding and AI-enhanced categorization. Every proposed change renders a **1-Tap Confirmation Card** (`Confirm & Apply` / `Cancel`) before touching your ledger.
- **Full Data Portability:** Export **JSON backups**, restore/import JSON backups with schema validation and confirmation dialog, or export an Excel-ready **CSV** (UTF-8 BOM with formula-injection protection).
- **Persistent Sessions & Quick PIN:** Dedicated **Sign In**, **Register** (with unchecked-by-default Terms & Privacy modal popups), and **Forgot Password** tabs. Sessions persist until explicit **Log Out**, paired with an optional PBKDF2-hashed **4-digit Quick PIN** screen lock.
- **Installable PWA with Auto-Update:** Supports `beforeinstallprompt` install button/banner, iOS Safari **Add to Home Screen** guidance, offline caching (`pribudget-shell-v3`), and a **"New version available — Tap to update"** banner.

## Quick start (local)

Serve the folder over HTTP so ES modules and the service worker load:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` for the public sample demo, or `http://localhost:8000/login.html` to sign in or register.

## Optional setup

### 1. GitHub Pages deployment
Push this repository to GitHub and enable **Settings → Pages → Deploy from branch (`main`, `/root`)**. Because all paths are relative (`./src/...`, `./assets/...`, `./manifest.json`), subpath deployments like `https://<your-username>.github.io/<repo>/` work out of the box.

> Note: `vercel.json` and `_headers` supply strict CSP headers (`style-src-attr 'none'`, allowing Supabase and `generativelanguage.googleapis.com`) on hosts that support custom response headers. GitHub Pages ignores those header files.

### 2. Optional cloud sync (Supabase)
By default (`src/js/config.js` blank), accounts and ledgers persist locally in `localStorage` inside your browser profile. Passwords and Quick PINs are hashed with Web Crypto PBKDF2 (never stored in plaintext). Note that local browser mode does **not** encrypt ledger JSON or send password-reset emails.

To enable cross-device sync and email recovery:
1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) (enables owner-only RLS: `auth.uid() = owner_id`).
2. Enable Email/Password authentication and add your deployed `index.html?mode=private` and `login.html` URLs to Supabase Auth redirect URLs.
3. Add your project URL and browser-public anon/publishable key to [`src/js/config.js`](src/js/config.js). Never put a `service_role` or secret key in client code.

### 3. Optional AI Assistant (Gemini API key)
1. Get a free API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. In PriBudget, open **Settings → AI Assistant (Gemini)**, paste your key, choose a model (default: `gemini-3.5-flash-lite`), and tap **Save Key** and **Test Key**.
3. Your key is stored **only in `localStorage` on your device** — it is never hardcoded in source code, never synced to Supabase, and never included in JSON backups.

## Legal & disclaimers

PriBudget is a personal finance record-keeping and calculation tool only — not a bank, lender, investment, tax, or legal adviser. Always verify balances and terms against official bank statements. Review and update the operator contact placeholders in [`src/js/i18n.js`](src/js/i18n.js) and domain placeholders (`YOUR-DOMAIN.example`) in `index.html`, `robots.txt`, and `sitemap.xml` before public launch.

## License

Released under the [Apache License 2.0](LICENSE). The Apache 2.0 license permits open-source use and modification while preserving trademark rights to the **PriBudget** name (Section 6).

See [CHANGELOG.md](CHANGELOG.md) for release history.
