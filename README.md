<div align="center">

<img src="./assets/pribudget-icon.svg" alt="PriBudget Logo" width="88" height="88" />

# PriBudget

### Calm, local-first personal finance & household ledger for families

**Net Worth · Cashflow · Bank-Grade Loan Math · Asset Valuation · Insurances · EN / हिन्दी / मराठी**

<p>
  <a href="https://pribudget.vercel.app"><img src="https://img.shields.io/badge/Live%20App-pribudget.vercel.app-1F5E3B?style=flat-square" alt="Live App" /></a>
  <a href="https://pribudget.vercel.app/download.html"><img src="https://img.shields.io/badge/Download%20App-PWA%20%26%20APK-164A2E?style=flat-square" alt="Download App" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-059669?style=flat-square" alt="License Apache-2.0" /></a>
  <a href="https://pribudget.vercel.app/download.html"><img src="https://img.shields.io/badge/PWA-Ready%20%26%20Offline-0F766E?style=flat-square" alt="PWA Ready" /></a>
  <a href="./src/js/app.js"><img src="https://img.shields.io/badge/Dependencies-Zero-334155?style=flat-square" alt="Zero Dependencies" /></a>
  <a href="./src/js/i18n.js"><img src="https://img.shields.io/badge/Languages-EN%20%7C%20HI%20%7C%20MR-1F5E3B?style=flat-square" alt="EN HI MR" /></a>
</p>

<p>
  <a href="https://pribudget.vercel.app/download.html"><strong>Download &amp; Install App</strong></a>
  &nbsp;·&nbsp;
  <a href="https://pribudget.vercel.app"><strong>Launch Web App</strong></a>
  &nbsp;·&nbsp;
  <a href="https://pribudget.vercel.app/index.html?mode=demo"><strong>Try Live Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fpritam710%2Fpribudget&env=GEMINI_API_KEY&envDescription=Optional%20Google%20AI%20Studio%20key%20for%20Built-In%20AI%20%26%20market%20estimates&project-name=pribudget&repository-name=pribudget"><img src="https://vercel.com/button" alt="Deploy Your Own on Vercel" height="22" align="absmiddle" /></a>
</p>

</div>

---

PriBudget is an open-source, zero-dependency, mobile-first personal finance and household ledger crafted for clarity on both `375px` phones and desktop screens. New accounts start completely clean at **`₹0`** with guided starter slots—and curious visitors can explore the clearly fictional **Demo Person** sandbox anytime via `?mode=demo`.

## Screenshots

*(Captured using fictional **Demo Person** mode—zero personal data)*

| Slate Clean (Light) | Obsidian Pro (Dark) |
| :---: | :---: |
| ![PriBudget Overview in Slate Clean light theme](./docs/screenshots/overview-desktop.png) | ![PriBudget Overview in Obsidian Pro dark theme](./docs/screenshots/overview-dark.png) |

| Property Valuation & AI Estimate Modal | Mobile Experience (`375×812`) |
| :---: | :---: |
| ![PriBudget Property Valuation and AI Market Estimate modal](./docs/screenshots/assets-valuation.png) | <img src="./docs/screenshots/mobile-view.png" alt="PriBudget mobile view" width="260" /> |

---

## Feature Matrix

| Category | Capabilities in v2.0.0 |
| --- | --- |
| **Clean Onboarding & Sandbox** | No auto-demo on `/` (redirects to `login.html` when signed out); fresh accounts start at **100% `₹0`** with labeled starter slots (Salary, Rental, House/Plot, Bike/Vehicle, Bank/FD, Home/Personal Loan, Insurances, Electricity, Water, Wi-Fi, Gas, Groceries). Opt-in **Demo Person** sandbox (`?mode=demo`) with top banner. |
| **Trilingual Fintech UI** | 3 themes (**Slate Clean**, **Obsidian Pro**, **Warm Paper**), `Plus Jakarta Sans`, tabular INR numerals (`₹1,23,456`), large-text toggle, full **English / हिन्दी / मराठी** parity, and 5-tab mobile bottom nav. |
| **Bank-Grade Loan Engine** | Reducing Balance (Standard EMI), Interest-Only / Bullet, and Flat Rate (shows effective reducing APR); Monthly / Quarterly / Annual compounding; manual EMI override; **Prepayment Simulator** (*Reduce Tenure vs. Reduce EMI*); year-by-year amortization schedule. |
| **Deep Asset Valuation** | Real Estate (House / Plot / Flat) with locality, sq.ft. area, purchase year/price, annual appreciation (`% p.a.`), linked loan **Net Equity**, and **Loan-Free** badge. Vehicles (Bike / Car / Scooter) with realistic Indian depreciation curve (`18%` Y1, `10%`/yr after, `15%` floor). **1-tap AI Market Estimate** (`Low · Mid · High`). |
| **Bills, Insurances & History** | 4-tab **Bills** hub (`Fixed Bills · Insurances · Daily Expenses · Monthly History`). Interconnected `transactions` ledger linking paid EMIs, bills, insurances, and daily expenses. **1-tap WhatsApp / Copy / Print PDF** monthly statement & rollover reminder. |
| **3-Tier AI & Bank Import** | 1) Optional personal Gemini key → 2) Built-In zero-setup Vercel proxy (`/api/ai`) → 3) Offline Smart Mode with instant FOIR/Net Worth Q&A and Indian bank SMS / CSV statement import. |
| **App Install & APK Ready** | Standalone [`download.html`](./download.html) with 1-tap `beforeinstallprompt` install, Android/iOS/Desktop visual 2-step guides, family WhatsApp share link, separate `any`/`maskable` PNG icons, and `/.well-known/assetlinks.json` support for PWABuilder/TWA APKs. |
| **Data Portability** | Full JSON backup/restore (with schema validation), Excel-ready CSV export, and **Reset My Ledger to `₹0`** for real accounts. Never exports passwords, PIN hashes, or API keys. |

---

## Security & Privacy Architecture

PriBudget is built **local-first with zero ads, zero tracking SDKs, and zero central financial database**. See [`SECURITY.md`](./SECURITY.md) for the complete threat model and responsible disclosure policy.

- **PBKDF2-SHA256 Hashing:** Local passwords and 4-digit Quick PINs are hashed with Web Crypto API (`100,000` iterations + random `16-byte` salt + constant-time compare), with seamless automatic upgrade for legacy hash formats.
- **5-Minute Idle Auto-Lock & Lockout:** When Quick PIN is enabled, the UI auto-locks after **5 minutes of inactivity** (or returning to a hidden tab after 5+ minutes) and enforces a 30-second cooldown after 5 wrong attempts.
- **Biometric Unlock (Optional):** Native WebAuthn platform biometrics (*Fingerprint / Face ID / Windows Hello*) over HTTPS.
- **Strict HTTP Headers & CSP:** `style-src-attr 'none'`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- **AI Proxy Privacy:** `/api/ai` keeps `GEMINI_API_KEY` server-only, strips sensitive keys before forwarding, enforces a 16 KB cap, origin allowlist, and rate limiting, stores zero data, and is strictly Network-Only in `sw.js`.

> **Legal & Compliance Notice:** PriBudget is an independent, open-source personal budgeting tool—**NOT** a licensed bank, NBFC, RBI-regulated institution, SEBI-registered financial advisor, or tax consultant. All calculations, curves, and AI estimates are indicative approximations only. Software is provided **"AS IS"** under the Apache License 2.0.

---

## Self-Hosting & 3-Step Vercel Deploy

PriBudget uses relative paths (`./...`) with **zero build step** and **zero npm dependencies**.

### Option A: Deploy Your Own on Vercel (Enables Built-In AI)

1. **Import Repository:** Click the **Deploy Your Own on Vercel** button above (or import `https://github.com/pritam710/pribudget` at [vercel.com/new](https://vercel.com/new)) with Framework Preset set to **Other** (no build command, output directory `.`).
2. **Add `GEMINI_API_KEY` (Optional):** In **Project Settings → Environment Variables**, add `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) to activate Built-In AI (`/api/ai`) and 1-tap Market Valuation.
3. **Deploy:** Redeploy once—your instance will automatically display **"Built-In AI Active — Ready to use"** inside *Settings → AI Assistant*.

### Option B: Run Locally

```sh
git clone https://github.com/pritam710/pribudget.git
cd pribudget
python3 -m http.server 8000
```

Visit:
- `http://localhost:8000/` → redirects to `login.html`
- `http://localhost:8000/index.html?mode=demo` → interactive **Demo Person** sandbox
- `http://localhost:8000/download.html` → family app install & share page

### Option C: Cloudflare Pages, GitHub Pages & Supabase Cloud Sync

- **Cloudflare Pages (Built-In AI via `functions/api/ai.js`):** Connect the repository with no build command and output directory `.`, then optionally set `GEMINI_API_KEY` in **Settings → Environment Variables**. `_headers` enforces strict CSP with `https://*.supabase.co`, `https://esm.sh`, `https://generativelanguage.googleapis.com`, `https://*.pages.dev`, and `https://*.vercel.app`.
- **GitHub Pages:** Enable **Settings → Pages → Deploy from branch (`main`, `/root`)**. All relative `./` links work cleanly under subpath URLs.
- **Supabase Sync:** Run [`supabase/schema.sql`](./supabase/schema.sql) (enforces strict RLS `auth.uid() = user_id` for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`) and configure the project URL + browser-public `sb_publishable_...` key in [`src/js/config.js`](./src/js/config.js). [`.github/workflows/supabase-keepalive.yml`](./.github/workflows/supabase-keepalive.yml) sends a lightweight `/auth/v1/health` ping every 4 days with only the `apikey` header so the free database stays active.
- **Android APK / PWABuilder:** `manifest.json` includes explicit `id`, `start_url: "./index.html"`, `scope: "./"`, and separate `192×192` & `512×512` `any`/`maskable` PNG icons, while `_headers` and `vercel.json` serve `/.well-known/assetlinks.json` as `application/json` with no redirects. Package directly via [PWABuilder](https://www.pwabuilder.com/) and publish signed APKs to **GitHub Releases**.

---

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3 custom properties (3 themes, responsive grid, zero inline styles), native ES Modules
- **Storage & Crypto:** Offline-first `localStorage` cache + Supabase Auth/PostgreSQL sync, Web Crypto API (`PBKDF2-SHA256`), WebAuthn Platform Authenticators
- **PWA:** Service Worker (`pribudget-shell-v12`), Web App Manifest, Network-Only `/api/` & `/.well-known/`, local `./assets/upi-qr.svg`
- **Serverless AI:** Zero-dependency Cloudflare Pages Function (`functions/api/ai.js`) and Vercel fallback (`api/ai.js`) using Gemini 2.5 Flash / Flash-Lite fallback
- **Cloud Sync:** Supabase Auth & PostgreSQL with Row-Level Security (`auth.uid() = user_id`)

## Roadmap

- [ ] Signed Android TWA APK builds attached to GitHub Releases
- [ ] Optional client-side passphrase-encrypted JSON backup archives (`.pribudget.enc`)
- [ ] Recurring SIP / RD goal tracker and annual tax-saving bucket view
- [ ] Additional regional Indian languages

## Support PriBudget · Buy me a coffee

PriBudget is free, ad-free, and open-source forever. Optional tips help cover AI & hosting costs.

<p align="center">
  <img src="./assets/upi-qr.svg" alt="UPI QR code for Pritam Rathod (pritamrathod39@ybl)" width="180" height="180" />
</p>

<p align="center">
  <strong>UPI ID:</strong> <code>pritamrathod39@ybl</code> (Pritam Rathod)
  &nbsp;·&nbsp;
  <a href="upi://pay?pa=pritamrathod39@ybl&pn=Pritam%20Rathod&cu=INR"><strong>Pay via UPI App</strong></a>
</p>

## Contributing & Community

Contributions are welcome! Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), and [`SECURITY.md`](./SECURITY.md) before opening a PR or reporting an issue. See [`CHANGELOG.md`](./CHANGELOG.md) for release history.

## License

Licensed under the [Apache License 2.0](./LICENSE). The Apache 2.0 license permits open-source use and modification while preserving trademark rights to the **PriBudget** name (Section 6).
