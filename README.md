# ArthaNote

ArthaNote is a mobile-friendly household ledger with English, Hindi, and Marathi interfaces. The public homepage opens a generic sample ledger. Private records require an authenticated Supabase account.

## Features

- Six views for overview, income, assets, loans and due dates, household bills, and household groups and policies.
- Manual rupee inputs, stepper controls, monthly return and rent calculations, and month-end snapshots.
- Grocery checklist with offers/notes, plus a due-date tracker for one-off lending and borrowing.
- Warm Beige, Crisp Light, Matte Dark, large text, responsive navigation, and PWA install assets.
- Public sample data in separate local browser storage. Private ledgers are stored per authenticated account and sync to Supabase under owner-only RLS.

## Run locally

Serve this folder over HTTP so ES modules and the service worker load:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. The homepage is the public sample demo. Open `http://localhost:8000/login.html` for private owner sign-in. A private account requires Supabase configuration; no local PIN is used because a PIN in a public static app cannot protect bundled household data.

## Configure private sign-in

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql).
2. In Supabase Auth, disable public sign-ups and create the owner account from the dashboard. Configure the project Site URL and allowed redirects to include the deployed `index.html?mode=private` URL and `http://localhost:8000/index.html?mode=private` for local use.
3. Configure the email template if you want numeric email codes. Magic links and password sign-in are also available.
4. Put the project URL and browser-public anon/publishable key in [`src/js/config.js`](src/js/config.js). These values are visible to visitors; the service-role/secret key must never be used in this file.
5. Sign in at `login.html`. A new account begins with a blank private ledger. Enter the household values after sign-in; do not add personal figures to `state.js`, HTML, SQL migrations, or other public files.

The public demo and private account use separate local storage keys. Legacy local records are not imported automatically because their owner cannot be established safely. Browser local storage is not encrypted and remains accessible to someone using the same browser profile. Sign out before leaving a shared device.

Family access codes are not enabled. The existing group and person selectors are local view previews, not server-side sharing permissions. The database currently permits only the authenticated owner to read or change a ledger. Adding real members requires an invitation model and database policies that enforce the exact intended record-level access.

## Deployment

The repository has Vercel headers in `vercel.json` and a `_headers` file for hosts that support that format. GitHub Pages does not apply either file as response headers; use Vercel or Cloudflare Pages for the supplied CSP and security headers. Set `src/js/config.js` and Supabase Auth redirect URLs before enabling private sign-in. Replace the `YOUR-DOMAIN.example` sitemap placeholder before publishing.

The local workspace has no GitHub remote or `gh` CLI. After creating an empty public GitHub repository named `arthanote` under `pritam710`, push the local `main` branch with:

```powershell
git remote add origin https://github.com/pritam710/arthanote.git
git push -u origin main
```

Then enable GitHub Pages in that repository's Settings if you want the public sample demo hosted there. Private sign-in can only work after the Supabase setup above. GitHub Pages does not provide the configured security response headers.

## Privacy and legal text

The in-app notice describes the browser storage and authenticated cloud paths and lists the operator contact details. Review the notice, retention settings, and support process before inviting anyone to use a hosted copy. The policy text is a template, not legal advice.
