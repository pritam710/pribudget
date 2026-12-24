# Security Policy

PriBudget is designed as a **local-first, privacy-respecting personal finance ledger**. Because household financial records are sensitive, this document describes our security architecture, threat model, cryptographic parameters, HTTP defenses, AI proxy boundaries, and responsible disclosure process.

## Supported Versions

| Version | Supported | Notes |
| --- | --- | --- |
| `v2.0.x` | Yes | Current production release line |
| `< v2.0.0` | No | Please upgrade to `v2.0.0` for PBKDF2-SHA256 metadata, 5-minute idle auto-lock, and hardened headers |

## Threat Model & Data Boundaries

PriBudget protects user privacy through **data minimization and local-first architecture**:

- **Zero central financial database:** By default, accounts and financial entries reside exclusively inside the user's browser `localStorage` under scoped keys (`pribudget_user_v1:<id>`). Demo data (`?mode=demo`) is isolated under `pribudget_demo_v1` and contains only fictional `"Demo Person"` records.
- **No auto-demo on `/`:** Visiting `./` or `./index.html` without an active session and without explicit `?mode=demo` redirects immediately to `./login.html`.
- **No advertising or analytics SDKs:** Zero third-party tracking pixels, telemetry scripts, or marketing cookies.
- **No banking credentials stored:** PriBudget never connects to bank accounts and users must never store bank passwords, card CVVs, Aadhaar/PAN numbers, or UPI PINs in the ledger.

### Explicit Non-Goals (Important Limitation)

- **Browser storage encryption:** The optional 4-digit Quick PIN is a **convenience screen lock** (not full-disk or IndexedDB encryption). Ledger JSON inside `localStorage` is readable by anyone with physical/OS access to an unlocked browser profile or malicious browser extensions. Always use device-level screen locks/full-disk encryption and log out on shared devices.
- **Not a regulated financial service:** PriBudget is an independent Apache 2.0 budgeting tool — not a bank, NBFC, RBI-regulated entity, or SEBI-registered advisor.

## Authentication, Hashing & Screen Lock Specs

Implemented in [`src/js/security.js`](src/js/security.js):

- **Password & Quick PIN Hashing:** Web Crypto API **`PBKDF2-SHA256`** with:
  - **Iterations:** `100,000`
  - **Salt:** Cryptographically random **16-byte** (`128-bit`) salt per account and per PIN via `crypto.getRandomValues()`
  - **Derived Key:** `256-bit` (`64` hex chars)
  - **Algorithm tag:** `algo: "PBKDF2-SHA256"`
  - **Constant-time comparison:** XOR accumulator loop preventing timing leaks
- **Backward-Compatible Transparent Upgrade:** If an existing local account password or Quick PIN uses an older hash format (missing `algo`, iterations `< 100,000`, or legacy SHA-256 hex/string), PriBudget verifies the secret and immediately re-hashes and persists it as `PBKDF2-SHA256` (`100,000` iterations + fresh random 16-byte salt).
- **Brute-Force Lockout:** 5 consecutive wrong Quick PIN attempts trigger a 30-second client-side cooldown.
- **5-Minute Idle Auto-Lock:** When Quick PIN is enabled, PriBudget tracks user interaction (`pointerdown`, `keydown`, `touchstart`, `scroll`) in `sessionStorage` and automatically locks the UI after **5 minutes (300,000 ms)** of inactivity — including immediately on tab return (`visibilitychange` / `focus`) after 5+ minutes hidden or suspended.
- **Platform Biometrics (Optional):** Uses WebAuthn (`PublicKeyCredential`, `authenticatorAttachment: "platform"`, `userVerification: "required"`) for Fingerprint / Face ID / Windows Hello unlock over HTTPS. Only the non-secret credential ID is stored locally.
- **Export Exclusion:** JSON and CSV exports **never** include password hashes, Quick PIN hashes, WebAuthn credentials, or personal Gemini API keys.

## HTTP Security Headers & Content Security Policy

Enforced identically in [`vercel.json`](vercel.json) and [`_headers`](_headers):

| Header | Value / Purpose |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' https://esm.sh; style-src 'self' https://fonts.googleapis.com; style-src-attr 'none'; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co https://esm.sh https://generativelanguage.googleapis.com https://*.vercel.app; upgrade-insecure-requests` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |

- **Zero inline styles (`style-src-attr 'none'`):** All HTML/JS templates avoid inline `style=` attributes and inline event handlers.
- **Digital Asset Links:** `/.well-known/assetlinks.json` is explicitly served with `Content-Type: application/json; charset=utf-8` without redirects for Android TWA/APK verification.
- **HTML escaping:** Dynamic values rendered into HTML templates are passed through `escapeHtml()` in [`src/js/access.js`](src/js/access.js).

## Serverless AI Proxy (`/api/ai`) Privacy Boundaries

Implemented in [`api/ai.js`](api/ai.js) (zero npm dependencies):

- **Server-only API key:** `GEMINI_API_KEY` is read exclusively from Vercel server environment variables — never bundled, returned, or logged.
- **Origin allowlist & CORS:** Restricts browser access to same-origin hosts, `https://pribudget.vercel.app`, `https://pritam710.github.io`, and loopback dev servers (`localhost` / `127.0.0.1`). Rejects disallowed origins with HTTP `403`.
- **Payload size & depth limits:** Maximum request size **16 KB** (`413 Payload Too Large` above limit); JSON context sanitized to max depth `4`, max `40` array items, max `180` chars per string.
- **Sensitive key stripping:** Strips `__proto__`, `constructor`, `prototype`, and any key matching `/(password|passwd|secret|apikey|api_key|pin|token|authorization|credential)/i` before forwarding to Gemini.
- **Rate limiting:** Best-effort per-IP limit of **20 requests/minute** (`429` with `Retry-After`).
- **Zero retention & Network-Only:** The proxy stores no prompts, ledgers, or responses on disk/database. [`sw.js`](sw.js) explicitly excludes `/api/` and `/.well-known/` from all service worker caching.

## Optional Cloud Sync (Supabase)

When self-hosted with Supabase via [`supabase/schema.sql`](supabase/schema.sql):

- Only the browser-public `anon` / publishable key belongs in `src/js/config.js` — never a `service_role` key.
- Row-Level Security (RLS) isolates every row strictly to its authenticated owner (`auth.uid() = owner_id`).

## Reporting a Vulnerability

Please **do not** open public GitHub issues for security vulnerabilities.

1. Use **GitHub Private Vulnerability Reporting**: go to the repository's **Security → Advisories → Report a vulnerability** at `https://github.com/pritam710/pribudget/security/advisories/new`.
2. Include steps to reproduce, affected file(s)/version, browser/OS environment, and potential impact.
3. We aim to acknowledge reports within **72 hours** and ship a coordinated fix with credit (if desired) once resolved.
