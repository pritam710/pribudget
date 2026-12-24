# PriBudget

PriBudget is an open-source, mobile-first personal finance and household ledger designed for clarity on both `375px` phones and desktop screens. It ships with English, Hindi, and Marathi interfaces, bank-grade loan math, deep property & vehicle valuation, insurance tracking, an interconnected monthly ledger with 1-tap WhatsApp/PDF reports, built-in Vercel serverless AI (plus offline & personal-key fallbacks), full JSON/CSV data portability, and installable PWA support.

All asset paths are relative (`./...`), so PriBudget runs directly on **Vercel**, **GitHub Pages**, **Cloudflare Pages**, or any static HTTP server with zero build step.

## Highlights (v2.0.0)

- **Modern Crisp Fintech UI (3 Themes):** Cool forest-green **Slate Clean** (default light), emerald **Obsidian Pro** (dark), and **Warm Paper**, with `Plus Jakarta Sans` typography, EN / हिन्दी / मराठी translations, and a clean 5-tab mobile bottom bar.
- **Dedicated Profile & ₹0 Guided Starters:** Edit personal profile details (occupation, city, financial goal, savings target, avatar badge) and start new private accounts with clean `₹0` guided starter slots (zero fake data). Public demo mode (`?mode=demo`) ships with realistic sample numbers for instant exploration.
- **Deep Property & Vehicle Valuation + 1-Tap AI Market Estimate:**
  - Real Estate (House / Plot / Flat) with locality, sq.ft. area, purchase year/price, annual appreciation (`% p.a.`), linked loan **Net Equity**, and green **Loan-Free** badge.
  - Vehicles (Bike / Car / Scooter) with realistic Indian depreciation curve (`18%` Year 1, `10%` subsequent years, `15%` floor).
  - **Review / Update Value** modal with **Fetch AI Market Estimate** (Low · Mid · High `₹` range card + 2-line Indian market rationale + 1-tap **Apply Estimate**).
- **Interconnected Bills, Insurances, Expenses & Monthly History:**
  - 4-pill **Bills** hub: `Fixed Bills` | `Insurances` | `Daily Expenses` | `Monthly History`.
  - Unified `transactions` ledger linking paid EMIs, bills, insurances, and daily expenses to category budget bars, Overview outflow, Net Saved, and live Monthly History.
  - **1-Tap Monthly Report Share:** WhatsApp / Share Sheet / Copy Summary / Print PDF statement, plus optional month rollover archival and 1st–5th reminder banner.
- **Bank-Grade Loan Engine:** Reducing Balance (Standard EMI), Interest-Only / Bullet, and Flat Rate loans (showing effective reducing APR), Monthly / Quarterly / Annually compounding, manual EMI override, prepayment simulator (**Reduce Tenure vs. Reduce EMI**), and collapsible year-by-year amortization schedule.
- **Zero-Setup Built-In AI + 3-Tier Fallback:**
  1. **Personal Gemini Key** (if explicitly saved inside *Settings → Advanced*).
  2. **Built-In PriBudget AI (`/api/ai`)** — automatic zero-dependency Vercel serverless proxy (zero setup for end users).
  3. **Offline Smart Mode** — instant totals/FOIR Q&A, structured commands, and offline Indian bank SMS / CSV statement import.
- **Security & PWA:** Persistent sessions, PBKDF2-hashed 4-digit **Quick PIN** with lockout, **Fingerprint / Face ID** WebAuthn unlock, full History API swipe-back / back-button routing, strict CSP, and Network-Only `/api/` handling (`pribudget-shell-v8`).

## Quick start (local)

Serve the folder over HTTP so ES modules and the service worker load:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` for the public sample demo, or `http://localhost:8000/login.html` to sign in or register.

## Deploy on Vercel (3 Steps — Enables Built-In AI)

PriBudget includes a zero-dependency serverless proxy at [`api/ai.js`](api/ai.js) using native Node.js `fetch()`. No `npm install` or build step is needed.

1. **Import to Vercel:** Go to [vercel.com/new](https://vercel.com/new), import this GitHub repository, and keep Framework Preset as **Other** (no build command, output directory `.`).
2. **Add Server Environment Variable:** In **Vercel → Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your free key from [Google AI Studio](https://aistudio.google.com/apikey)
   *(Server-side only — never committed to Git or exposed to browser clients.)*
3. **Redeploy:** Click **Deploy / Redeploy**. Open your Vercel URL — **Settings → AI Assistant** will automatically show **"Built-In AI Active — Ready to use"**, and both the AI Assistant and **Fetch AI Market Estimate** work instantly with zero user setup.

> Note: [`vercel.json`](vercel.json) enforces strict CSP (`style-src-attr 'none'`, allowing `*.supabase.co`, `generativelanguage.googleapis.com`, and `*.vercel.app`) with no rewrites shadowing `/api/*`. The service worker (`sw.js`) strictly bypasses caching for all `/api/` requests.

## Alternative hosting & optional setup

### 1. GitHub Pages (Static + Offline / Bring-Your-Own-Key)
Push this repository to GitHub and enable **Settings → Pages → Deploy from branch (`main`, `/root`)**. Because all paths are relative (`./...`), subpath deployments like `https://<your-username>.github.io/<repo>/` work out of the box.

On static GitHub Pages without a server backend, PriBudget gracefully runs in **Offline Smart Mode**. Users can optionally:
- Save their own free Gemini API key in **Settings → AI Assistant**, **or**
- Paste a Vercel PriBudget URL into **Settings → Custom AI Proxy URL** to connect GitHub Pages to their `/api/ai` endpoint (CORS already allows `https://pritam710.github.io`).

### 2. Optional cloud sync (Supabase)
By default (`src/js/config.js` blank), accounts and ledgers persist locally in `localStorage` inside your browser profile. Passwords and Quick PINs are hashed with Web Crypto PBKDF2 (never stored in plaintext). Note that local browser mode does **not** encrypt ledger JSON or send password-reset emails.

To enable cross-device sync and email recovery:
1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) (enables owner-only RLS: `auth.uid() = owner_id`).
2. Enable Email/Password authentication and add your deployed `index.html?mode=private` and `login.html` URLs to Supabase Auth redirect URLs.
3. Add your project URL and browser-public anon/publishable key to [`src/js/config.js`](src/js/config.js). Never put a `service_role` or secret key in client code.

## Legal & disclaimers

PriBudget is a personal finance record-keeping and calculation tool only — not a bank, lender, investment, tax, or legal adviser. AI market value estimates are indicative only, not certified appraisals. Always verify balances and terms against official bank statements. Review operator contact details in [`src/js/i18n.js`](src/js/i18n.js) before public launch.

## License

Released under the [Apache License 2.0](LICENSE). The Apache 2.0 license permits open-source use and modification while preserving trademark rights to the **PriBudget** name (Section 6).

See [CHANGELOG.md](CHANGELOG.md) for release history.
