# CSV ライブラリ（ns_csv）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 案件をまたいで使い回せる、NetSuite 用の CSV 作成・読み込み・保存・フォルダ ID 解決の AMD ファイル `ns_csv.js` を、テスト付きの新規リポジトリとして作る。

**Architecture:** 成果物は 1 ファイル（`src/ns_csv.js`）。純粋関数（作成・パース・レイアウト）と、NetSuite モジュールを使う関数（保存・読み込み・フォルダ・検索）を同じファイルに置く。Jest では、`define()` の差し替え用ヘルパーで、`N/file`・`N/log`・`N/query` をモックして読み込む。

**Tech Stack:** SuiteScript 2.1（AMD）、Node 25、pnpm 10、Jest 29。

**Spec:** `docs/superpowers/specs/2026-12-03-csv-library-design.md`

## Global Constraints

- SuiteScript 2.1、AMD の `define()`、`@NModuleScope Public`。
- NetSuite モジュールへの依存は `N/file`、`N/log`、`N/query` のみ。
- JKC 固有の記述（`sw_`、`cm_if_cmn_`、`/IF/`、`jkc`、案件固有のカスタム ID）を一切入れない。
- 握りつぶさない。エラーは `log.error` してから throw する。
- 純粋関数（`build`、`parse`、`parseToObjects`、`buildWithLayout`、`parseLayout`）は NetSuite に依存しない。
- ファイル先頭に `@version`。`CHANGELOG.md` とタグで管理する。
- 配布は 1 ファイルのコピー（案 A）。

## 決定事項（計画での私の判断。変更があれば指摘してください）

1. リポジトリは `/Users/truegentlaman/Codebase/ns-csv-lib`（名前 `ns-csv-lib`）。
2. `build` と `buildWithLayout` の出力は、**末尾に改行を付けない**（JKC の既存 `toCsvString` と同じ）。
3. 型 `9`（数値）の列で、空文字・null・undefined は空文字のまま出す。数値でない文字列は throw する（`WriteCsv` は `NaN` を出力する）。
4. レイアウトの小数桁が**空欄**のときは、小数桁なし（そのまま出力）とする。`WriteCsv` は空欄を `0` として扱い、整数に丸める。**この違いは意図的**で、README に明記する。
5. 例外は、`name` を持つ `Error` を throw する（`N/error` は使わない）。
6. `getFolderId` は、末尾の階層名で検索し、親をたどって照合する方式で実装する。`appfolder` 列を使う 1 回検索は v1 では実装しない。

## Review Focus

1. **値の中に改行・カンマ・引用符がある CSV** が、`build` → `parse` で元の値に戻る（先頭・末尾の空白も保つ）。→ Task 2・3
2. **空入力**: `parse('')` は `[]`、`build([])` は `''`、ヘッダのみの CSV は `[]`（`parseToObjects` では `[]`）。→ Task 2・3
3. **閉じていない引用符**は、黙って読み飛ばさず throw する。→ Task 3
4. **型 `9` に数値でない値**を渡しても `NaN` を出力せず、throw する。→ Task 4
5. **フォルダのパス**: 前後のスラッシュ・空白は無視する。同名フォルダが別の親の下にあっても、パス全体で一致したものだけを返す。見つからなければ `null`。→ Task 5

---

### Task 1: リポジトリの雛形とテスト用ヘルパー

**Files:**
- Create: `/Users/truegentlaman/Codebase/ns-csv-lib/package.json`、`jest.config.js`、`.gitignore`
- Create: `src/ns_csv.js`（ヘッダ、`VERSION = '0.1.0'`、空の `return`）
- Create: `tests/helpers/loadModule.js`
- Test: `tests/load.test.js`

**Interfaces:**
- Produces: `loadModule(mocks?) -> module`。`src/ns_csv.js` を読み、グローバルの `define(deps, factory)` を差し替えて、`factory` を `mocks`（キーは `'N/file'`・`'N/log'`・`'N/query'`。未指定のキーは `{}`、`N/log` は `error`・`debug`・`audit` が `jest.fn()`）で呼び出し、戻り値を返す。モジュールは `VERSION`（文字列）を持つ。

- [ ] **Step 1:** `git init`、`pnpm init`、`pnpm add -D jest@29`。`package.json` の `scripts.test` を `jest` にする。`jest.config.js` の `testEnvironment` は `node`。
- [ ] **Step 2: 失敗するテストを書く** — `tests/load.test.js`: `loadModule().VERSION` が `'0.1.0'` であること。
- [ ] **Step 3:** `pnpm test` を実行し、`loadModule` が無いため失敗することを確認する。
- [ ] **Step 4:** `src/ns_csv.js` を、`/** @NApiVersion 2.1 @NModuleScope Public @version 0.1.0 */ define(['N/file','N/log','N/query'], function (file, log, query) { const VERSION = '0.1.0'; return { VERSION }; });` で作る。`loadModule` は `new Function('define', source)` で読み込む。
- [ ] **Step 5:** `pnpm test` で通ることを確認し、コミットする（`chore: scaffold ns-csv-lib`）。

### Task 2: `build`

**Files:** Modify `src/ns_csv.js`。Test: `tests/build.test.js`

**Interfaces:**
- Produces: `build(rows: any[][], opts?: { header?: string[], delimiter?: string, eol?: string, quoteAll?: boolean, bom?: boolean }) -> string`。既定: `delimiter=','`、`eol='\r\n'`、`quoteAll=false`、`bom=false`。`null`・`undefined` は空文字。区切り文字・`"`・`\r`・`\n` を含む値だけ `"` で囲み、`"` は `""` にする。`bom` が true なら先頭に `'﻿'`。末尾に改行は付けない。

- [ ] **Step 1: 失敗するテストを書く** — 次の期待値を、それぞれ別の `test` にする。
  - `build([['a','b'],['1','2']])` → `'a,b\r\n1,2'`
  - `build([['a,b','c"d','e\nf']])` → `'"a,b","c""d","e\nf"'`
  - `build([['x']], { header: ['h'] })` → `'h\r\nx'`
  - `build([['x',null,undefined]])` → `'x,,'`
  - `build([['x']], { quoteAll: true })` → `'"x"'`
  - `build([['x']], { bom: true })` → `'﻿x'`
  - `build([['x','y']], { delimiter: '\t', eol: '\n' })` → `'x\ty'`
  - `build([])` → `''`
- [ ] **Step 2:** `pnpm test tests/build.test.js` で失敗を確認する。
- [ ] **Step 3:** `build` を実装し、返却オブジェクトに追加する。内部の値のエスケープ関数は、Task 4 でも使うので、`escapeField(value, delimiter, forceQuote)` として切り出す。
- [ ] **Step 4:** テストが通ることを確認し、コミットする（`feat: add build`）。

### Task 3: `parse` と `parseToObjects`

**Files:** Modify `src/ns_csv.js`。Test: `tests/parse.test.js`

**Interfaces:**
- Consumes: なし
- Produces: `parse(text: string, opts?: { delimiter?: string, skipEmptyLines?: boolean }) -> string[][]`。既定は `delimiter=','`、`skipEmptyLines=true`。先頭の BOM を除去する。行の区切りは `\r\n`・`\n`・`\r` のどれでもよく、引用符で囲んだ値の中の改行はそのまま値に含める。`""` は `"`。末尾の改行で空の行を作らない。閉じていない引用符は、`log.error` のあと、`name` が `'CSV_UNTERMINATED_QUOTE'` の `Error` を throw する。
- Produces: `parseToObjects(text, opts?) -> Object[]`。1 行目をキーにする。ヘッダのみ・空入力は `[]`。

- [ ] **Step 1: 失敗するテストを書く**
  - `parse('a,b\r\n1,2')` → `[['a','b'],['1','2']]`
  - `parse('"a,b","c""d"')` → `[['a,b','c"d']]`
  - `parse('"x\r\ny",z')` → `[['x\r\ny','z']]`（値内の改行）
  - `parse('﻿a,b\n')` → `[['a','b']]`（BOM と末尾の改行）
  - `parse('a\nb\r\nc\rd')` → 4 行（改行の混在）
  - `parse('a,\n,b')` → `[['a',''],['','b']]`
  - `parse('a\n\nb')` → `[['a'],['b']]`、`{ skipEmptyLines: false }` では `[['a'],[''],['b']]`
  - `parse('')` → `[]`
  - `parse('"abc')` が `CSV_UNTERMINATED_QUOTE` で throw し、`log.error` が呼ばれる
  - ラウンドトリップ: `parse(build(rows))` が、`' a '`（前後の空白）と改行・カンマ・引用符を含む `rows` と等しい
  - `parseToObjects('k,v\r\na,1')` → `[{k:'a',v:'1'}]`、`parseToObjects('k,v')` → `[]`
- [ ] **Step 2:** 失敗を確認する。
- [ ] **Step 3:** `parse` を、1 文字ずつ読む状態機械（引用符の内外）で実装する。`parseToObjects` は `parse` を使う。
- [ ] **Step 4:** テストが通ることを確認し、コミットする（`feat: add parse and parseToObjects`）。

### Task 4: レイアウト（`buildWithLayout`、`parseLayout`）

**Files:** Modify `src/ns_csv.js`。Test: `tests/layout.test.js`

**Interfaces:**
- Consumes: `escapeField`（Task 2）、`parse`（Task 3）
- Produces: 型 `Layout = Array<{ name: string, type: 'X'|'9'|'D', quote: boolean, digits: number, decimals?: number }>`
- Produces: `buildWithLayout(rows: any[][], layout: Layout, opts?: { header?: boolean, delimiter?: string, eol?: string }) -> string`。各行は、`layout` と行の長さの**短いほう**の列数だけ出力する。`header` が true なら、`layout` の全列の `name` を 1 行目に出す。変換は設計書「`buildWithLayout` の列ごとの変換」に従う。ただし決定事項 3 により、型 `9` で空・null・undefined は空文字、数値でない文字列は `name` が `'INVALID_NUMBER'` の `Error` を throw する。
- Produces: `parseLayout(text: string) -> Layout`。1 行目はヘッダとして飛ばす。列は「列名, 型, 引用符(`T`/`F`), 桁数, 小数桁」。小数桁が空欄なら `decimals` は付けない（決定事項 4）。不正な行は、行番号を含むメッセージで `name` が `'INVALID_CONFIG'` の `Error` を throw する（列名が空、型が `X`・`D`・`9` 以外、桁数が数値でない、項目が 4 つ未満、小数桁が空欄でなく数値でない）。

- [ ] **Step 1: 失敗するテストを書く**
  - 型 `X`: `digits: 3` の列に `'abcdef'` → `'abc'`
  - 型 `9`: `decimals: 2` に `'1.5'` → `'1.50'`、`decimals` なしに `'1.5'` → `'1.5'`、`''` → `''`、`'abc'` で `INVALID_NUMBER` の throw
  - 型 `D`: `'2026-12-03'` → そのまま
  - `quote: true` の列に `'a"b'` → `'"a""b"'`。`quote: false` の列に `'a,b'` → **そのまま `a,b`**（`WriteCsv` と同じ挙動。README の注意点にする）
  - 行が `layout` より短い → 短いほうの列数
  - `{ header: true }` で 1 行目が全列の `name`
  - `parseLayout('name,type,quote,digits,decimals\r\nid,9,F,10,2\r\nnote,X,T,20,')` → `[{name:'id',type:'9',quote:false,digits:10,decimals:2},{name:'note',type:'X',quote:true,digits:20}]`
  - `parseLayout` の不正な 5 通り（列名が空、型が `Z`、桁数が `abc`、項目が 3 つ、小数桁が `x`）が、それぞれ `INVALID_CONFIG` で throw
- [ ] **Step 2:** 失敗を確認する。
- [ ] **Step 3:** 実装する。型 `X` の切り捨ては文字数（`substring`）。バイト数は v1 では扱わず、README に明記する。
- [ ] **Step 4:** テストが通ることを確認し、コミットする（`feat: add layout build and parse`）。

### Task 5: フォルダ（`getFolderId`、`getFolderPath`）

**Files:** Modify `src/ns_csv.js`。Create `docs/sb-verification.md`。Test: `tests/folder.test.js`

**Interfaces:**
- Produces: `getFolderId(path: string) -> number|null`。前後の空白とスラッシュを除いて `/` で分割する。空なら `null`。SuiteQL（`query.runSuiteQL({ query, params }).asMappedResults()`）で、`SELECT id, name, parent FROM mediaitemfolder WHERE name = ?`（最後の階層名）を 1 回実行し、候補ごとに `parent` をたどって、パス全体と一致するものを選ぶ。最上位の候補の `parent` は null。見つからなければ `null`。
- Produces: `getFolderPath(folderId: number) -> string|null`。`id` から `parent` をたどって、`/A/B/C` を返す。見つからなければ `null`。
- 結果は、モジュール内の `Map` にキャッシュする。テスト用に `_clearFolderCache()` を公開する。

- [ ] **Step 1: SB で事実を確認する（実装の前に）** — NetSuite の SuiteQL（`ns_runCustomSuiteQL` MCP ツール、または SuiteQL ワークベンチ）で次を実行し、結果を `docs/sb-verification.md` に記録する。
  - `SELECT id, name, parent, appfolder FROM mediaitemfolder FETCH FIRST 10 ROWS ONLY`（`mediaitemfolder` が引けるか、`appfolder` の有無と区切り文字）
  - 最上位フォルダ（例: `SuiteScripts`）の `parent` の値（null か、別の表現か）
  - 同名フォルダが別の親の下にあるか（`SELECT name, COUNT(*) FROM mediaitemfolder GROUP BY name HAVING COUNT(*) > 1`）
  - `parent` の表現が null 以外だった場合は、Interfaces の「最上位は null」を、確認した表現に直してから実装する。`mediaitemfolder` が引けない場合は、ここで止めてユーザーに知らせる。
- [ ] **Step 2: 失敗するテストを書く**（`N/query` をモックし、`runSuiteQL` が `{ asMappedResults: () => rows }` を返す）。
  - `/A/B` で、`B` が 2 つ（親が `A` と `X`）あるとき、`A` の下の `B` の ID を返す
  - 前後のスラッシュ・空白（`' /A/B/ '`）は無視する
  - 見つからないパスは `null`
  - `''` と `'/'` は `null`
  - `getFolderPath` が `/A/B` を返す。存在しない ID は `null`
  - 同じ引数で 2 回呼ぶと、`runSuiteQL` の呼び出しが増えない（キャッシュ）
- [ ] **Step 3:** 失敗を確認する。
- [ ] **Step 4:** 実装し、テストが通ることを確認する。
- [ ] **Step 5:** コミットする（`feat: add folder id and path lookup`）。

### Task 6: ファイル入出力（`save`、`load`、`loadLayout`）

**Files:** Modify `src/ns_csv.js`。Test: `tests/file.test.js`

**Interfaces:**
- Consumes: `getFolderId`（Task 5）、`parse`（Task 3）、`parseLayout`（Task 4）
- Produces: `save({ contents: string, fileName: string, folderId?: number, folderPath?: string, encoding?: string }) -> number`（ファイルの内部 ID）。`folderId` を優先し、なければ `folderPath` を `getFolderId` で解決する。どちらも無い、またはパスが解決できない場合は、`log.error` のあと `name` が `'FOLDER_NOT_FOUND'` の `Error` を throw する。`encoding` は `Object.keys(file.Encoding)` に含まれる名前だけ受け付ける（既定は `'UTF_8'`、無ければ `'UTF8'`）。含まれなければ `name` が `'INVALID_ENCODING'` の `Error` を throw する。`file.create({ name, fileType: file.Type.CSV, contents, folder: Number(folderId), encoding: file.Encoding[encoding] })` の `save()` の結果を返す。
- Produces: `load(fileId: number, opts?: parse の opts) -> string[][]`。`file.load({ id }).getContents()` を `parse` に渡す。
- Produces: `loadLayout(fileId: number) -> Layout`。`getContents()` を `parseLayout` に渡す。

- [ ] **Step 1: 失敗するテストを書く**（`N/file` をモック: `create` が `{ save: () => 99 }` を返し、呼び出し引数を検証する。`Encoding` は `{ UTF_8: 'UTF_8', SHIFT_JIS: 'SHIFT_JIS' }`、`Type` は `{ CSV: 'CSV' }`）。
  - `save({ contents:'a', fileName:'x.csv', folderId:5 })` が `create` を `{ name:'x.csv', fileType:'CSV', contents:'a', folder:5, encoding:'UTF_8' }` で呼び、`99` を返す
  - `encoding: 'SHIFT_JIS'` が `create` に渡る
  - `encoding: 'EBCDIC'` で `INVALID_ENCODING`
  - `folderPath` だけ指定すると `getFolderId`（`N/query` のモック）の結果が `folder` に入る。`folderId` と `folderPath` の両方で、`folderId` が優先される
  - どちらも無い、またはパスが見つからない場合は `FOLDER_NOT_FOUND`（`log.error` が呼ばれる）
  - `load(7)` が `file.load({ id: 7 })` の内容を `parse` した結果を返す
  - `loadLayout(8)` が `Layout` を返す
- [ ] **Step 2:** 失敗を確認する。
- [ ] **Step 3:** 実装し、テストが通ることを確認する。
- [ ] **Step 4:** コミットする（`feat: add save, load and loadLayout`）。

### Task 7: 検索と SuiteQL の取得（`rowsFromSearch`、`rowsFromSuiteQL`）

**Files:** Modify `src/ns_csv.js`。Test: `tests/rows.test.js`

**Interfaces:**
- Produces: `rowsFromSearch(searchObj: search.Search, opts?: { header?: boolean }) -> string[][]`。`searchObj.runPaged({ pageSize: 1000 })` の各ページ（`pageRanges` の `index` で `fetch`）の `data` を、`result.columns.map(c => value)` で行にする。値が `'- None -'` なら空文字。`header` が true なら、1 行目に `column.label ?? column.name` を入れる。
- Produces: `rowsFromSuiteQL({ query: string, params?: any[] }) -> any[][]`。`query.runSuiteQLPaged({ query, params, pageSize: 1000 })` の各ページの `page.data.results` から、各 `result.values` を集める。

- [ ] **Step 1: 失敗するテストを書く**（モックで 2 ページ分を返す）。
  - 2 ページ分の行が、順に連結される
  - `'- None -'` が空文字になる
  - `header: true` で 1 行目に列名が入る
  - `rowsFromSuiteQL` が、`query` と `params` をそのまま `runSuiteQLPaged` に渡す
  - 0 件で `[]`
- [ ] **Step 2:** 失敗を確認する。
- [ ] **Step 3:** 実装し、テストが通ることを確認する。
- [ ] **Step 4:** コミットする（`feat: add rowsFromSearch and rowsFromSuiteQL`）。

### Task 8: SB での動作確認、README、リリース

**Files:** Create `README.md`、`CHANGELOG.md`、`sb/verify_ns_csv.js`（SB 確認用 Suitelet）、`tests/independence.test.js`。Modify `docs/sb-verification.md`

- [ ] **Step 1: 独立性のテストを書く** — `tests/independence.test.js`: `src/ns_csv.js` の全文に `sw_`・`cm_if_cmn`・`/IF/`・`jkc`（大文字小文字を区別しない）が含まれないこと。
- [ ] **Step 2:** `sb/verify_ns_csv.js` を作る。`ns_csv.js` を `SuiteScripts` の下に置いて呼ぶ Suitelet で、次を実行して結果を画面に出す。
  - `Object.keys(file.Encoding)` の一覧
  - `save` で UTF-8 と Shift-JIS（日本語を含む）、BOM 付き UTF-8 を保存し、`load` で読み戻した結果
  - 存在するフォルダの `getFolderId` と `getFolderPath`
- [ ] **Step 3:** ユーザーが SB にデプロイして実行する（**ユーザー作業**。実行結果を貼ってもらう）。結果を `docs/sb-verification.md` に記録し、次を反映する。
  - `Encoding` の定数名が `UTF_8` でも `UTF8` でも動くことの確認
  - `load` が Shift-JIS を文字化けなく読めない場合は、`load` に `opts.encoding` を足さず、設計書の `load` の記述を更新して README に制約を書く
  - BOM が期待どおり保存されない場合は、`build` の `bom` の説明を更新する
- [ ] **Step 4:** `README.md`（使い方、各関数の例、案件へのコピー方法、`WriteCsv` との違い 4 点）と `CHANGELOG.md`（`0.1.0`）を書く。`WriteCsv` との違い: 引用符なしの列はエスケープしない（同じ）、数値でない値は throw、小数桁の空欄は丸めない、桁数は文字数。
- [ ] **Step 5:** `pnpm test` ですべて通ることを確認し、コミットして `git tag v0.1.0` を付ける。
