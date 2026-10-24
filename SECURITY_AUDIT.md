# ArthaNote security audit

**Review date:** 25 October 2026. **Scope:** Static code review plus local HTTP/browser review of the public demo. This is not a penetration test.

| # | Check | Status | Evidence / remaining work |
|---:|---|---|---|
| 1 | Ignore environment files, local credentials, backups, and generated folders | **PASS** | `.gitignore` ignores `.env*`, local config, private profile JSON, backups, build output, and scratch folders; `.env.example` is the only exception. |
| 2 | Keep privileged keys out of browser code | **PASS** | `src/js/config.js` contains blank project settings. There is no service-role key in the client. The public anon key may be added only with RLS enabled. |
| 3 | Keep real household figures out of public assets | **PASS** | The public state contains generic sample values. No real financial profile is embedded or auto-loaded. The first private ledger starts blank. |
| 4 | Separate demo and private browser storage | **PASS** | Demo data uses its own key; private browser cache is keyed by authenticated user ID. Legacy shared storage is not silently imported. |
| 5 | Provide owner sign-in without public account creation | **PASS, CONFIG REQUIRED** | Password, magic-link, and email-code flows set `shouldCreateUser: false`. Configure Supabase Auth and its redirect allow-list before use. |
| 6 | Validate authenticated identity before cloud reads | **PASS, CONFIG REQUIRED** | Online startup verifies the session with `auth.getUser()`. Offline access uses the existing Supabase session and per-user local cache; local cache is not encrypted. |
| 7 | Enforce family/member access on the server | **NOT IMPLEMENTED** | Group and person selectors are local preview filters only. Family codes are disabled; no client-side sharing UI grants cloud access. Add server-verified member policies before sharing records. |
| 8 | Enable owner-only row-level security | **READY, NOT APPLIED** | `supabase/schema.sql` scopes select/insert/update/delete to `auth.uid() = owner_id`. Apply it to an active Supabase project before production. |
| 9 | Deny anonymous database access | **READY, NOT APPLIED** | The schema revokes table privileges from `anon` and grants CRUD only to `authenticated`, with matching RLS policies. Verify after applying it. |
| 10 | Constrain stored payloads | **PASS IN SCHEMA** | The table requires an object payload and limits its stored size to 1 MiB. The constraint has not been exercised against a live database. |
| 11 | Escape user-controlled HTML output | **PASS BY CODE REVIEW** | User strings inserted into rendered templates are escaped; icon markup comes from a fixed SVG map. No automated XSS scanner was run. |
| 12 | Keep translated text out of HTML parsing | **PASS** | `translateDom` uses `textContent`; it does not interpret translations as HTML. |
| 13 | Validate amounts and dates | **PASS BY CODE REVIEW** | Numeric controls reject negative/non-finite values; due dates are checked as calendar dates before submission. |
| 14 | Limit local data exposure | **LIMITATION DOCUMENTED** | Private offline cache is ordinary browser localStorage and is readable by someone with the same browser profile. Sign out on shared devices. |
| 15 | Avoid debug secrets and unsafe error rendering | **PASS BY CODE REVIEW** | No `console.log` debug mode or credential output is present. Cloud errors are rendered as escaped text. |
| 16 | Restrict scripts, connections, and framing with CSP | **CONFIGURED, DEPLOYMENT CHECK REQUIRED** | Vercel and `_headers` define a restrictive CSP, including `style-src-attr 'none'`. Confirm the response header on the chosen host. |
| 17 | Add transport and browser security headers | **CONFIGURED, DEPLOYMENT CHECK REQUIRED** | HSTS, `nosniff`, frame denial, referrer policy, and permissions policy are configured for supported hosts. GitHub Pages does not apply these files. |
| 18 | Keep offline caching limited to app resources | **PASS BY CODE REVIEW** | The service worker precaches static app assets; ledger data is read from localStorage and Supabase, not added to the static cache. |
| 19 | Check installability, error page, and sharing metadata | **PARTIAL** | PWA icons, manifest, 404 page, and social preview exist. Replace `YOUR-DOMAIN.example` in `index.html`, `robots.txt`, and `sitemap.xml` after choosing a public domain. |
| 20 | Review Git history and publish a live build | **LOCAL COMMIT PASS, PUBLISH BLOCKED** | This workspace started without Git history or a remote; the local review commit records the code with no credentials. No GitHub repository, `gh` CLI, active Supabase project, or deployment target is available to publish or validate a live HTTPS URL. |

## Before production

1. Create or resume an active Supabase project, configure Auth URLs, add the project URL and public anon key in `src/js/config.js`, apply `supabase/schema.sql`, and verify owner-only policies.
2. Replace the domain placeholders. Deploy to a host that applies the supplied headers, then inspect its response headers and test sign-in/RLS with separate owner and anonymous sessions.
3. Create an empty `arthanote` repository under `pritam710`, then push this local `main` branch:

```sh
git remote add origin https://github.com/pritam710/arthanote.git
git push -u origin main
```
