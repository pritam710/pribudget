# PriBudget

PriBudget is a clean, mobile-first personal finance and household ledger with English, Hindi, and Marathi interfaces. It works seamlessly on static hosting (including GitHub Pages) with a public sample demo and supports persistent accounts with optional Supabase cloud sync.

## Features

- **Mobile-first overview**: Clean top summary card (Net Worth + Monthly Cashflow), single-column scannable rupee cards for Monthly Inflow, Monthly EMIs, Bills, and Net Saved, plus quick glance lists and a bottom navigation bar on mobile.
- **Decluttered header & Settings hub**: Minimal 3-item top header (PriBudget brand, active profile/circle pill, and Settings gear). Theme switcher (Warm Beige, Crisp Light, Matte Dark), language selector (EN / HI / MR), font size toggle, Groups & Circles management, JSON backup/export, optional 4-digit Quick PIN lock, Terms & Privacy links, and Log Out all live in Settings.
- **Full ledger views**: Overview, Income & Rent, Properties & Assets, Loans & EMIs (with short-term lending/borrowing timeline), and Home Bills & Monthly History (with grocery checklist).
- **Persistent auth & Quick PIN**: Dedicated Sign In, Register (with Terms & Privacy agreement modals), and Forgot Password tabs. Sessions persist automatically across browser reloads and app restarts until explicit Log Out. Optional 4-digit Quick PIN lock keeps your device conveniently locked without repeated email/password logins.
- **GitHub Pages ready**: All asset paths use relative URLs (`./src/...`, `./assets/...`, `./manifest.json`) and an offline-ready service worker cache.

## Run locally

Serve this folder over HTTP so ES modules and the service worker load:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` for the public sample demo, or `http://localhost:8000/login.html` to sign in or register.

## Authentication & storage modes

1. **Local browser mode (default when `src/js/config.js` is blank):**
   - Accounts and ledger data stay in separate per-account `localStorage` entries inside the current browser profile.
   - Passwords and Quick PINs are hashed with Web Crypto PBKDF2 (never stored in plaintext). Note that browser-local mode is convenient for personal static use, does **not** encrypt ledger JSON in `localStorage`, and cannot send password-reset emails.
2. **Cloud mode (Supabase):**
   - Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql).
   - Enable email/password sign-in (and sign-ups if allowing self-registration) in Supabase Auth.
   - Add your deployed `index.html?mode=private`, `login.html`, and local dev URLs to Supabase Auth redirect URLs.
   - Add your Supabase project URL and public anon/publishable key to [`src/js/config.js`](src/js/config.js). Never put a `service_role` or secret key in client code.
   - Once configured, Sign In, Register, Forgot Password emails, persistent session refresh, and owner-only RLS cloud sync work automatically.

The public demo and private accounts use separate storage keys. Always sign out on shared devices.

Family/group selectors in the header pill are local view filters for organizing your ledger, not server-side multi-user sharing permissions. Row-level security in `supabase/schema.sql` restricts cloud records strictly to `auth.uid() = owner_id`.

## Deployment

All asset references are relative (`./...`), so PriBudget deploys cleanly to GitHub Pages subpaths (such as `https://<username>.github.io/<repo>/`), Vercel, or Cloudflare Pages.

```sh
git remote add origin https://github.com/<your-username>/pribudget.git
git push -u origin main
```

Note that `vercel.json` and `_headers` provide strict CSP and security response headers on hosts that support them (GitHub Pages does not apply those files as response headers). Update `YOUR-DOMAIN.example` in `index.html`, `robots.txt`, and `sitemap.xml` before publishing.

## Privacy and legal text

The in-app Terms & Conditions, Privacy Policy, and Storage & Cookies notices describe personal-finance disclaimers, browser storage, and cloud sync. Review and update the operator contact details in [`src/js/i18n.js`](src/js/i18n.js) before inviting external users. Policy copy is provided as a template, not legal advice.
