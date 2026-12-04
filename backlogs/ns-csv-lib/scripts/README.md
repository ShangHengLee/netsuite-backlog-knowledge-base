# ns-csv-lib

CSV helpers for NetSuite SuiteScript 2.1, shipped as **one AMD file**: `src/ns_csv.js`. Depends only on `N/file`, `N/log` and `N/query`. Contains nothing project-specific.

## Use it in a project

1. Copy `src/ns_csv.js` into the project (for example `SuiteScripts/lib/ns_csv.js`).
2. Note the copied version (`@version` in the file header) in your project docs.
3. `define(['./lib/ns_csv'], (csv) => { ... })`

```js
const text = csv.build([[1, 'a,b']], { header: ['id', 'name'] });  // 'id,name\r\n1,"a,b"'
const fileId = csv.save({ contents: text, fileName: 'out.csv', folderPath: '/SuiteScripts/Out', encoding: 'SHIFT_JIS' });
const rows = csv.load(fileId);                       // string[][]
const layout = csv.parseLayout('name,type,quote,digits,decimals\r\nid,9,F,10,2');
const fixed = csv.buildWithLayout([['1.5']], layout);  // '1.50'
```

## Functions

| Function | Purpose |
|---|---|
| `build(rows, opts)` / `parse(text, opts)` / `parseToObjects(text, opts)` | Create and read CSV text. Pure functions. |
| `buildWithLayout(rows, layout, opts)` / `parseLayout(text)` / `loadLayout(fileId)` | Column-layout output (type `X` text, `9` number, `D` date; quote; digits; decimals). |
| `getFolderId(path)` / `getFolderPath(id)` | File Cabinet folder lookup (one SuiteQL query, cached). |
| `save({contents,fileName,folderId,folderPath,encoding})` / `load(fileId,opts)` | File Cabinet I/O. |
| `rowsFromSearch(search,opts)` / `rowsFromSuiteQL({query,params})` | Fetch all rows as a 2-D array. |

Errors are logged with `N/log` and thrown with a `name`: `CSV_UNTERMINATED_QUOTE`, `CSV_MALFORMED`, `INVALID_CONFIG`, `INVALID_NUMBER`, `INVALID_ENCODING`, `FOLDER_NOT_FOUND`.

## Differences from a typical layout-driven writer (read before migrating)

- A column with `quote: false` is **not escaped**, so a value containing the delimiter breaks the row. Use `quote: true` for free-text columns.
- A type `9` column with a non-numeric value **throws** `INVALID_NUMBER` (it does not print `NaN`).
- A blank decimals cell in a layout means "no fixed decimals" (the value is kept as is), not "round to an integer".
- `digits` counts **characters**, not bytes (matters for fixed-length Shift-JIS specs).
- `build` / `buildWithLayout` add no trailing newline; the header row of a layout is written as plain column names.
- Type `9` accepts plain decimal numbers only (`12`, `-3.5`, `.5`); thousands separators (`1,234`), exponents (`1e3`), hex and `Infinity` throw `INVALID_NUMBER`.
- A layout line is validated: quote flag `T`/`F` (blank means `F`), `digits` an integer >= 0, `decimals` an integer 0-100; anything else throws `INVALID_CONFIG`.

## Known limits

- The delimiter must be exactly one character other than `"`, CR or LF (`INVALID_CONFIG` otherwise).
- A one-cell row with an empty value is written as `""` so it survives `parse` (which skips blank lines by default).
- `load(fileId, opts)` has no `encoding` option: NetSuite decodes the file with the encoding stored on the file, and a Shift-JIS file written by `save` read back without corruption (verified, see `docs/sb-verification.md`).
- `bom: true` is only valid with UTF-8. `save` throws `INVALID_CONFIG` if the contents start with a BOM and the encoding is not UTF-8 (verified: with `SHIFT_JIS` the BOM turns into `?` and corrupts the first cell). `parse` strips a leading BOM, and `getContents()` keeps it.
- `getFolderId` is **case-sensitive** (`/SUITESCRIPTS/...` does not find `/SuiteScripts/...`).
- `save` with an existing file name in the same folder **replaces** that file (same internal id is returned). Empty contents are accepted.
- `file.Encoding` has `UTF_8`, `WINDOWS_1252`, `ISO_8859_1`, `GB18030`, `SHIFT_JIS`, `MAC_ROMAN`, `GB2312`, `BIG5`. There is no `UTF8` (code using `file.Encoding.UTF8` gets `undefined`).
- A `SHIFT_JIS` file downloaded from the File Cabinet contains real Shift-JIS bytes (verified: 39 bytes, `日本語のテスト` = `93FA 967B 8CEA 82CC 8365 8358 8367`). The SDK's `file:import` re-encodes text to UTF-8, so do not use it to inspect encodings.
- Values that start with `=`, `+`, `-` or `@` are written as is; sanitize them yourself if the CSV will be opened in a spreadsheet.

## Development

```bash
pnpm install
pnpm test
```

Open verification items (Shift-JIS and BOM behaviour in NetSuite, `Encoding` constant names) are tracked in `docs/sb-verification.md`; run `sb/verify_ns_csv.js` in a sandbox to settle them.
