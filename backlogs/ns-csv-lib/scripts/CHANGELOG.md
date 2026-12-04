# Changelog

## 0.1.1 (2026-12-04)

- `parse` now throws `CSV_MALFORMED` when text follows a closing quote (`"ab"cd`, `"a" ,b`) instead of silently merging it. Stray quotes inside an unquoted value (`a"b`) are still accepted as literal text.
- `parseToObjects` now throws `CSV_MALFORMED` for a row with more cells than the header and for duplicate header names (previously the extra cell / earlier column was dropped silently). A header named `__proto__` is kept as a normal property. Use `parse` for files with blank or repeated header cells.

## 0.1.0 (2026-12-04)

- `build`, `parse`, `parseToObjects` (RFC 4180 style, BOM, CRLF/LF/CR, newlines inside quotes).
- `buildWithLayout`, `parseLayout`, `loadLayout` (column layouts: type X/9/D, quote, digits, decimals).
- `getFolderId`, `getFolderPath` (one SuiteQL query on `mediaitemfolder.appfolder`).
- `save` (UTF_8 / SHIFT_JIS via `encoding`, folder by id or path), `load`.
- `rowsFromSearch`, `rowsFromSuiteQL`.
- `save` rejects a BOM combined with a non-UTF-8 encoding (verified in a sandbox: it corrupts the first cell).
- Sandbox-verified (2026-12-04): encoding names, UTF-8/BOM, Shift-JIS read-back, folder lookup, row fetch. Shift-JIS download bytes confirmed. See `docs/sb-verification.md`.
