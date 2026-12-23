# Changelog

All notable changes to PriBudget are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-12-23 (Phase 3)

### Added
- **In-App AI Assistant (`src/js/ai.js`)**: Floating AI Assistant drawer accessible from every view with a chat prompt interface and structured JSON output via the Gemini REST Interactions API (`x-goog-api-key`).
- **Privacy-First API Key Setup**: Optional user-supplied Gemini API key input in **Settings → AI Assistant** (`localStorage` only, never hardcoded or exported in backups) with **Save Key**, **Test Key**, **Clear Key**, model selector (`gemini-3.5-flash-lite` default), and link to Google AI Studio.
- **Mandatory 1-Tap Confirmation Cards**: Every proposed AI ledger mutation (`add_loan`, `edit_loan`, `delete_loan`, `add_income`, `add_asset`, `add_bill`, `edit_bill`, `add_expense`, `log_emi`, `log_part_payment`) displays exact preview fields with **Confirm & Apply** and **Cancel** buttons. Never silently mutates user data.
- **Offline Smart Mode & Bank SMS/CSV Importer**: Works without an API key for totals/FOIR Q&A, structured commands, and parsing Indian bank SMS alerts (SBI, HDFC, ICICI, Axis, Kotak, etc.) or uploaded RFC-4180 bank CSV statements with selectable import checkboxes and destination pickers (optionally enhanced by Gemini when a key is saved).
- **Full Data Portability**: Added **Import / Restore JSON Backup** (with schema validation and confirmation dialog showing record counts) and **Export to CSV** (Excel-ready UTF-8 BOM download with formula-injection protection) alongside JSON export.
- **PWA Install & Auto-Update Experience**: Added **Install PriBudget App** button in Settings, dismissible `beforeinstallprompt` install banner, iOS Safari **Share → Add to Home Screen** guidance, and a controlled service worker update banner (`pribudget-shell-v3`).
- **Open-Source Hygiene**: Added Apache License 2.0 (`LICENSE`), `CHANGELOG.md`, and polished `README.md`.

### Changed
- Updated Content-Security-Policy in `vercel.json` and `_headers` to allow `https://generativelanguage.googleapis.com` in `connect-src`.
- Bumped service worker cache in `sw.js` to `pribudget-shell-v3` and precached `./src/js/ai.js`.

## [1.1.0] - 2026-12-23 (Phase 2)

### Added
- **Bank-Grade Loan Engine (`src/js/finance.js`)**: Support for **Reducing Balance (Standard EMI)**, **Interest-Only / Bullet**, and **Flat Rate** loans (with effective reducing APR insight), plus **Monthly**, **Quarterly**, and **Annually** compounding frequencies.
- **Prepayment Simulator & Amortization Schedule**: True month-by-month simulation loop, live extra-payment range slider, **Reduce Tenure vs. Reduce EMI** toggle, exact interest/time savings, payoff date, principal part-payment recorder, and collapsible **Year-by-Year Amortization Schedule** table.
- **Banker Financial Ratios**: Home Overview upgraded to calculate **Net Worth** (`Total Assets − Total Outstanding Debt`) and **EMI-to-Income Ratio (FOIR %)** with Healthy (`< 35%`), Moderate (`35–50%`), and High (`> 50%`) indicators across all themes.
- **Full Add / Edit / Delete CRUD**: Mobile-friendly modals and safe in-app **Confirm delete** dialog across Loans, Income & Rent, Assets (`Real Estate`, `FD / RD`, `Mutual Funds / Stocks`, `Gold`, `Cash / Bank`, `Other`), and Home Bills.

### Changed
- Migrated ledger schema to `schemaVersion: 2` in `src/js/state.js` so built-in bill categories are not re-injected after deletion.
- Completed EN / HI / MR translations for all Phase 2 banking terms and bumped service worker cache to `pribudget-shell-v2`.

## [1.0.0] - 2026-12-22 (Phase 1)

### Added
- Rebranded application, manifest, icons, social preview, docs, and storage keys to **PriBudget** with zero personal info and relative `./` paths for GitHub Pages.
- Decluttered top header to strictly 3 items (**PriBudget** brand, **Active Profile / Circle** pill, and **Settings** gear button).
- Organized **Settings Hub** containing Theme switcher (`Warm Beige`, `Crisp Light`, `Matte Dark`), Language selector (`English`, `Hindi`, `Marathi`), Font Size toggle, Groups/Circles & Access Matrix, JSON Export/Backup, 4-digit Quick PIN lock, Legal modal links, and Log Out.
- Mobile-first Home Overview redesign with single-column `375px` rupee cards, zero truncation, and a crisp 5-tab mobile bottom navigation bar.
- Upgraded `login.html` with **Sign In**, **Register** (requiring unchecked-by-default Terms & Privacy checkbox with clickable modal popups), and **Forgot Password** tabs, persistent sessions, and PBKDF2-hashed Quick PIN lock.
