# NetSuiteのCSV処理を使い回せる1ファイルのライブラリにした（ns_csv.js）

## 目次

1. [概要](#概要)
2. [何ができるか](#何ができるか)
3. [使い方](#使い方)
4. [実機で確認して分かったNetSuiteの挙動](#実機で確認して分かったnetsuiteの挙動)
5. [注意点](#注意点)
6. [入手とバージョン管理](#入手とバージョン管理)

---

## 概要

**CSVの作成・読み込み・ファイルキャビネットへの保存を、案件に依存しない1ファイル（`ns_csv.js`）にまとめた。** 案件ごとに似たCSV処理を作り直すのをやめるためのライブラリ。

- SuiteScript 2.1（AMD）。依存するNetSuiteモジュールは `N/file`、`N/log`、`N/query` だけ。
- 案件固有のID・フォルダ・接頭辞は一切含まない（テストで検査している）。
- 配布は「ファイルをコピーする」方式。バージョンは、ファイル先頭の `@version` と CHANGELOG、gitのタグで管理する。
- テストは Jest（105件）。NetSuiteのモジュールはモックし、実機の挙動は別途、サンドボックスで確認した。

対象読者：SuiteScriptでCSVを読み書きする開発者（SuiteScript 2.1の基礎が分かる人）

---

## 何ができるか

| 関数 | 役割 |
|---|---|
| `build(rows, opts)` | 2次元配列からCSV文字列を作る。カンマ・引用符・改行を含む値は自動でエスケープする |
| `parse(text, opts)` | CSV文字列を2次元配列にする。値の中の改行、`""`、BOM、CRLF/LF/CRの混在に対応する |
| `parseToObjects(text, opts)` | 1行目をキーにして、オブジェクトの配列にする |
| `buildWithLayout(rows, layout, opts)` | 列ごとの指定（型・引用符・桁数・小数桁）に従ってCSV文字列を作る |
| `parseLayout(text)` / `loadLayout(fileId)` | レイアウト定義のCSVを読み込み、検証する |
| `getFolderId(path)` / `getFolderPath(id)` | ファイルキャビネットのフォルダを、パスと内部IDで相互に引く（SuiteQL 1回） |
| `save({ contents, fileName, folderId, folderPath, encoding })` | ファイルキャビネットに保存する。出力先は内部IDかパス、文字コードは引数で選ぶ（`UTF_8` / `SHIFT_JIS`） |
| `load(fileId, opts)` | ファイルを読み込んでパースする |
| `rowsFromSearch(search, opts)` / `rowsFromSuiteQL({ query, params })` | 保存検索やSuiteQLの結果を、全件取得して2次元配列にする |

エラーは `N/log` に出力したうえで、`name` 付きの `Error` として投げる（握りつぶさない）。

| name | 発生する場面 |
|---|---|
| `CSV_UNTERMINATED_QUOTE` | 引用符が閉じていない |
| `CSV_MALFORMED` | 閉じ引用符のあとに文字がある。ヘッダより長い行がある。ヘッダ名が重複している |
| `INVALID_CONFIG` | 区切り文字が不正。レイアウト定義が不正。BOMとUTF-8以外の文字コードの組み合わせ |
| `INVALID_NUMBER` | 数値型の列に、数値でない値が入っている |
| `INVALID_ENCODING` | 存在しない文字コード名 |
| `FOLDER_NOT_FOUND` | 保存先のフォルダが見つからない |

---

## 使い方

### 1. 案件にコピーする

`scripts/src/ns_csv.js` を、案件の `SuiteScripts/lib/ns_csv.js` などにコピーする。使ったバージョン（ファイル先頭の `@version`）を、案件のドキュメントに控えておく。

```javascript
define(['./lib/ns_csv'], (csv) => {
  // ...
});
```

### 2. CSVを作って保存する

```javascript
const text = csv.build([[1, 'a,b']], { header: ['id', 'name'] });
// 'id,name\r\n1,"a,b"'

const fileId = csv.save({
  contents: text,
  fileName: 'out.csv',
  folderPath: '/SuiteScripts/Out',   // 内部IDなら folderId: 123
  encoding: 'SHIFT_JIS'              // 省略すると UTF_8
});
```

### 3. 読み込む

```javascript
const rows = csv.load(fileId);               // string[][]
const objs = csv.parseToObjects(text);       // [{ id: '1', name: 'a,b' }]
```

### 4. 列ごとのレイアウトで出力する

レイアウト定義のCSV（1行目はヘッダ）。

```
name,type,quote,digits,decimals
id,9,F,10,2
note,X,T,20,
```

```javascript
const layout = csv.parseLayout(layoutText);
const text = csv.buildWithLayout([['1.5', 'abc']], layout);
// '1.50,"abc"'
```

| 型 | 動作 |
|---|---|
| `X`（文字列） | `digits` の文字数で切り捨てる |
| `9`（数値） | `decimals` があれば小数桁をそろえる（`toFixed`）。数値でない値はエラー |
| `D`（日付・時刻） | そのまま出す |

`quote` が `T` の列だけ、値を `"` で囲む（値の中の `"` は `""` にする）。`F` の列は**エスケープしない**。

### 5. 検索結果をそのままCSVにする

```javascript
const rows = csv.rowsFromSuiteQL({ query: 'SELECT id, name FROM customer WHERE ROWNUM <= 100' });
const text = csv.build(rows, { header: ['id', 'name'] });
```

---

## 実機で確認して分かったNetSuiteの挙動

サンドボックスで確認した結果。**ライブラリ以外の用途でも役に立つ内容。**

### 文字コードの定数（`file.Encoding`）

| 定数 | 文字コード |
|---|---|
| `UTF_8` | Unicode |
| `WINDOWS_1252` | 西欧 |
| `ISO_8859_1` | 西欧 |
| `GB18030` | 簡体字中国語 |
| `SHIFT_JIS` | 日本語 |
| `MAC_ROMAN` | 西欧 |
| `GB2312` | 簡体字中国語 |
| `BIG5` | 繁体字中国語 |

**`UTF8` という定数は無い。** `file.Encoding.UTF8` は `undefined` になる。UTF-8は `file.Encoding.UTF_8` と書く。

### BOMはUTF-8でだけ使う。Shift-JISと組み合わせると先頭のセルが壊れる

| 組み合わせ | 結果 |
|---|---|
| UTF-8 + BOM | `EF BB BF` が書き込まれる。`getContents()` はBOMを含めて返す |
| Shift-JIS + BOM | BOMの文字（U+FEFF）が `?` に化ける。読み戻すと先頭のセルが `?id` になる |

このライブラリでは、`save` がこの組み合わせを `INVALID_CONFIG` で拒否する。`parse` は先頭のBOMを取り除く。

### Shift-JISで保存したファイルは、画面からダウンロードすると本物のShift-JIS

`file.create` に `encoding: file.Encoding.SHIFT_JIS` を渡して保存し、ファイルキャビネットからダウンロードすると、実際にShift-JISのバイト列になる（「日本語のテスト」が `93FA 967B 8CEA 82CC 8365 8358 8367`）。`iconv -f SHIFT_JIS -t UTF-8` で正しく読める。

文字コードの確認は、**画面からダウンロードしたファイル**で行う。`file.load(...).size`（UTF-8換算の値が返る）や、SuiteCloud CLIの `file:import`（UTF-8に変換して取り込む）では判別できない。

### 読み込みに文字コードの指定は要らない

Shift-JISで保存したファイルを `file.load(...).getContents()` で読むと、日本語が文字化けせずに読めた。NetSuiteが、ファイルに保存された文字コードで読み込む。

### フォルダは `mediaitemfolder` の `appfolder` で、パスから1回で引ける

SuiteQLで `mediaitemfolder` が引ける。`appfolder` 列にフルパスが入り、区切りは ` : `（スペース、コロン、スペース）。

```sql
SELECT id FROM mediaitemfolder WHERE appfolder = 'SuiteScripts : Out'
```

- 同名のフォルダはとても多い（確認した環境では `In`・`Out` が14個ずつ）。名前だけでは決まらないので、フルパスで一致させる。
- 最上位フォルダの `parent` は `null`。システムフォルダのIDは**負の値**になる（`SuiteScripts` は `-15`）。
- **大文字・小文字は区別される。** `/SUITESCRIPTS/Out` では見つからない。

### その他

- 同じフォルダに同じ名前でファイルを保存すると、**同じ内部IDのまま内容が置き換わる**。
- 空の内容でも保存できる。

---

## 注意点

### 引用符なしの列はエスケープされない（レイアウト出力）

`buildWithLayout` は、`quote` が `T` の列だけ引用符で囲む。`F` の列の値にカンマが入ると、列がずれる。自由入力の列は、`quote` を `T` にする。

### 数値型は「普通の10進数」だけ

`12`、`-3.5`、`.5` は通る。`1,234`（桁区切り）、`1e3`、`0x1A`、`Infinity` は `INVALID_NUMBER` になる。空文字は空文字のまま出す。

### レイアウトの桁数は「文字数」

型 `X` の `digits` は文字数で数える（バイト数ではない）。Shift-JISで固定長（バイト数）の仕様を満たす必要がある場合は、別途対応が要る。

### `parseToObjects` が止まるケース

ヘッダより長い行、ヘッダ名の重複は、`CSV_MALFORMED` で止まる（黙ってデータを落とさないため）。ヘッダに空欄や重複がある実データは、`parse`（2次元配列）で読む。

### CSVインジェクション

`=`、`+`、`-`、`@` で始まる値は、そのまま出力する。出力したCSVを表計算ソフトで開く場合は、呼び出し側で対策する。

### このライブラリが扱わないもの

- 大きなCSVの逐次読み込み（ストリーミング）。`getContents()` で全体を読む。
- フォルダの作成（引くだけで、作らない）。
- 特定の案件のレイアウト（レイアウトを指定する仕組みだけを持つ）。

---

## 入手とバージョン管理

| 項目 | 内容 |
|---|---|
| 本体 | `scripts/src/ns_csv.js`（1ファイル） |
| バージョン | 0.1.1（2026-12-04）。ファイル先頭の `@version` |
| 変更履歴 | `scripts/CHANGELOG.md` |
| 使い方・制限の詳細 | `scripts/README.md` |
| 実機確認の記録 | `scripts/docs/sb-verification.md` |
| テスト | `scripts/tests/`（`pnpm install` のあと `pnpm test`） |
| 実機確認用スクリプト | `scripts/sb/verify_ns_csv.js` |

配布は**ファイルのコピー**。更新されたら、案件のファイルを差し替える。コピー先のバージョンを控えておけば、古さが分かる。
