# PriBudget security notes

**Scope:** Static client code review for the PriBudget personal finance web app. This is not a penetration test.

| # | Check | Status | Evidence / notes |
|---:|---|---|---|
| 1 | Ignore environment files, local credentials, and backups | **PASS** | `.gitignore` ignores `.env*`, local config, private profile JSON, backups, and build output; `.env.example` is the only exception. |
| 2 | Keep privileged keys out of browser code | **PASS** | `src/js/config.js` ships blank. Only the public anon/publishable key may be placed here, paired with RLS. |
| 3 | Keep real household figures out of public assets | **PASS** | Public demo uses generic sample values only. New private accounts start blank. |
| 4 | Separate demo and private browser storage | **PASS** | Demo data and per-account private caches use separate `localStorage` keys. |
| 5 | Support Sign In, Register & Forgot Password | **READY** | Uses Supabase Auth when configured, including persistent session (`persistSession: true`, `autoRefreshToken: true`). When unconfigured, supports local browser accounts with salted PBKDF2 hashes and honestly notes that email recovery requires Supabase. |
| 6 | Legal acceptance on registration | **PASS** | Register requires an unchecked-by-default checkbox agreeing to Terms & Conditions and Privacy Policy with clickable modal popups. |
| 7 | Optional 4-digit Quick PIN lock | **CONVENIENCE LOCK** | Stored per account as a salted PBKDF2 SHA-256 hash; unlocks for the active browser tab session (`sessionStorage`) and re-locks on restart or manual Lock Now. Does not encrypt `localStorage` payloads. |
| 8 | Server-side circle/member sharing | **NOT IMPLEMENTED** | Profile/Circle selectors are local view filters only. `supabase/schema.sql` strictly scopes cloud rows to `auth.uid() = owner_id`. |
| 9 | Escape user-controlled HTML output | **PASS BY CODE REVIEW** | All user strings rendered into HTML go through `escapeHtml`; icons come from a static SVG map. |
| 10 | Keep translated text out of HTML parsing | **PASS** | `translateDom` assigns `textContent`, not `innerHTML`. |
| 11 | Strict CSP without inline styles | **PASS** | `vercel.json` and `_headers` include `style-src-attr 'none'`. No inline `style=""` attributes are used; progress meters use native `<progress>`. |
| 12 | Relative paths for GitHub Pages | **PASS** | HTML, manifest, service worker, and JS modules use relative `./` paths. |

## Before production deployment

1. Configure a Supabase project, run `supabase/schema.sql`, enable email/password auth and redirect URLs, and fill `src/js/config.js`.
2. Update `YOUR-DOMAIN.example` placeholders in `index.html`, `robots.txt`, and `sitemap.xml`, and configure operator contact details in `src/js/i18n.js`.
3. Deploy to a host supporting response headers (`vercel.json` / `_headers`) if strict CSP headers are required, and verify RLS with owner and anonymous sessions.
