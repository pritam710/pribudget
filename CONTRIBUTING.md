# Contributing to PriBudget

Thank you for your interest in improving PriBudget! Contributions of bug reports, translations (EN / HI / MR), documentation improvements, accessibility audits, and pull requests are welcome.

## Guiding Principles

- **Zero build step, zero runtime dependencies:** Keep frontend code pure ES modules (`./src/js/...`), pure CSS (`./src/css/themes.css`), and relative `./` paths so PriBudget runs everywhere (Vercel, GitHub Pages, Cloudflare Pages, static servers).
- **Privacy & Security First:**
  - Never add analytics SDKs, trackers, ads, or hardcoded secrets/API keys.
  - Never add inline `style=` attributes or inline `<script>` / event handlers (`style-src-attr 'none'` is enforced).
  - Escape all untrusted/user-entered HTML via `escapeHtml()` from `src/js/access.js`.
  - Keep `sw.js` excluding `/api/` and `/.well-known/` from caching.
- **Trilingual Parity:** Any user-visible label added in `src/js/i18n.js` must include English (`en`), Hindi (`hi`), and Marathi (`mr`) keys.
- **Clean Fictional Demo Data:** Demo fixtures (`src/js/state.js`) must use clearly fictional `"Demo Person"` data — never commit real names, cities, emails, or financial records.

## Local Development

```sh
git clone https://github.com/pritam710/pribudget.git
cd pribudget
python3 -m http.server 8000
```

Open:
- `http://localhost:8000/` (unauthenticated redirect check → `login.html`)
- `http://localhost:8000/index.html?mode=demo` (interactive Demo Person sandbox)
- `http://localhost:8000/download.html` (dedicated install/download page)

## Pull Request Checklist

1. Bump `CACHE_NAME` in `sw.js` if you add/remove shell assets or ship user-facing updates.
2. Verify zero inline `style=` attributes across HTML and JS.
3. Verify EN / HI / MR translation parity in `src/js/i18n.js`.
4. Test on both **desktop (`1280×800`)** and **mobile (`375×812`)** in Slate Clean (light) and Obsidian Pro (dark) themes with zero console/CSP errors.
5. Keep commits focused with clear, descriptive messages.
6. Never include personal data, `.env` files, or API keys in diffs or screenshots.

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](LICENSE).
