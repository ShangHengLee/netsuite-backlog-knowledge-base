# SB verification notes

## Folder lookup (`mediaitemfolder`) — verified 2026-12-03 (SuiteQL, read-only)

- `mediaitemfolder` is queryable with SuiteQL. Columns used: `id`, `name`, `parent`, `appfolder`.
- `appfolder` holds the **full path**, segments separated by `" : "` (e.g. `Reports : Archive : 2026 : Out`), and can be used in a `WHERE` clause for an exact match.
- Top-level folders have `parent = null`. System folders can have **negative ids** (e.g. `SuiteScripts` is `-15`).
- Same-named folders are common (25 names appear more than once; `In` and `Out` 14 times each, `ui` 16), so a name-only lookup is ambiguous.
- Decision: `getFolderId` uses one `WHERE appfolder = ?` query (not the "leaf name + walk up" approach in the plan); `getFolderPath` reads `appfolder` for an id.

## Encoding, BOM, file I/O — verified 2026-12-04 (training account, scheduled script run by the user)

Script: `sb/verify_ns_csv.js`. Account type reported by the SDK: Production (a TSTDRV training account).

- `Object.keys(file.Encoding)`: `UTF_8, WINDOWS_1252, ISO_8859_1, GB18030, SHIFT_JIS, MAC_ROMAN, GB2312, BIG5`. **No `UTF8`.**
- UTF-8: saved and read back identically. UTF-8 + BOM: bytes `EF BB BF` written (49 vs 46 bytes); `getContents()` returns the BOM; `parse` strips it.
- `SHIFT_JIS`: Japanese text read back identically through `load`/`getContents()`. `f.size` was the UTF-8 size (46), and the SDK's `file:import` returned UTF-8 text, so the real stored/downloaded bytes are **not confirmed**.
- `SHIFT_JIS` + BOM: U+FEFF became `?` (first cell read back as `?id`). `save` now rejects this combination.
- `save` with empty contents succeeded. Saving the same name twice returned the same file id; the content was replaced.
- `getFolderId('/SuiteScripts/ns-csv-verify')` = 5926; `getFolderPath(5926)` = `/SuiteScripts/ns-csv-verify`; the upper-cased path returned `null` (case-sensitive); a missing path returned `null`.
- `rowsFromSuiteQL` and `rowsFromSearch` (with header) returned rows as expected. Remaining governance: 9,760.

## Download bytes of a SHIFT_JIS file — verified 2026-12-04

`verify_sjis.csv` downloaded from the File Cabinet UI: 39 bytes (25 ASCII + 7 Japanese characters x 2 bytes), `日本語のテスト` = `93 FA 96 7B 8C EA 82 CC 83 65 83 58 83 67`; `iconv -f SHIFT_JIS -t UTF-8` reads it correctly. `f.size` in the script (46) and the SDK's `file:import` (UTF-8 text) do not reflect the stored encoding — use a real download to check bytes.

## Still open

Nothing for v0.1.0.
