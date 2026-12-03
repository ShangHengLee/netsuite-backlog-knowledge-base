# SDFのプロジェクトパスに日本語が含まれるとimportが失敗する（Windows）対処

> **【未公開】** このページはまだ公開していません（Backlogへの投稿・リポジトリ公開は保留中）。公開が決まったらこの注記を削除する。

## 目次

1. [概要](#概要)
2. [症状](#症状)
3. [原因](#原因)
4. [対処方法：ASCIIパスのミラープロジェクトを使う（object:import）](#対処方法ascii-パスのミラープロジェクトを使うobjectimport)
5. [対処方法：UTF-8の引数ファイルとJavaラッパーを使う（file:import）](#対処方法utf-8-の引数ファイルとjavaラッパーを使うfileimport)
6. [副次的な罠](#副次的な罠)
7. [注意点](#注意点)

---

## 概要

**Windows上のSuiteCloud CLIは、プロジェクトのパスやコマンド引数に日本語などASCII外の文字が含まれると、`object:import` や `file:import` が失敗する。** 原因は2つあり、対処も別。

| 失敗するコマンド | 日本語が含まれる場所 | 対処 |
|---|---|---|
| `object:import` | プロジェクトのフォルダパス | ASCIIパスのミラープロジェクト経由で実行 |
| `file:import --paths` | 引数（File Cabinetのフォルダ名） | UTF-8の引数ファイル + Javaラッパー |

読み取り専用の `object:list` や、パス引数を取らない `project:deploy` などは、日本語パスでも動くことが多い。問題になるのは「書き込みを伴うimport系」。

対象読者：Windows上でSDFプロジェクトを扱う開発者（プロジェクトを「マイドライブ」配下などの日本語パスに置いている人）

関連記事：「NetSuite SDFでオブジェクト移行：AI用SKILLとしての汎用ガイド」では、この問題を「環境依存の対応」として割愛している。本記事はその補足。

---

## 症状

### object:import

プロジェクトが日本語を含むパス（例：`H:\マイドライブ\...`）にあると、次のようなエラーで失敗する。

```
Project folder ... does not exist
```

### file:import

`--paths` に日本語のフォルダ名を渡すと、フォルダ名の日本語部分が `?` に化けて失敗する。

```bash
suitecloud file:import --paths "/SuiteScripts/マスタ/lib"
# → パスが /SuiteScripts/??/lib として解釈され、見つからない
```

`object:import` 側の `--destinationfolder /Objects/clientscript` のようなパスは常にASCIIなので、この問題は起きない。**`file:import` に日本語のFile Cabinetフォルダ名を直接渡した場合だけ**起きる。

---

## 原因

### object:import：プロジェクトパスの解決失敗

日本語を含むプロジェクトパスをSDK側で解決できない。読み取り専用の `object:list` は通るが、書き込みを伴う `object:import` は失敗する。

### file:import：引数の文字化け（不可逆）

確認した環境（`@oracle/suitecloud-cli` v3.1.2）では、CLIはJava実行コマンドを1本の文字列に組み立て、`spawn(cmd, [], { shell: true })`（Windowsでは `cmd.exe` 経由）で起動する。この文字列化の過程で、システムロケールがUnicode非対応だと、ASCII外の文字が `?` に**不可逆的に**化ける。

さらに、Javaランチャー自体がWindowsのANSIコードページで引数を `?` 化するため、次の方法では直らない。

- `cmd.exe` を避ける
- `JAVA_TOOL_OPTIONS` に `sun.jnu.encoding` を指定する

---

## 対処方法：ASCIIパスのミラープロジェクトを使う（object:import）

プロジェクトのコピー（ミラープロジェクト）をASCIIパスに作り、`object:import` はそちらで実行する。取得したXMLは本体のリポジトリへコピーする。

1. ASCIIパスにミラープロジェクトを作る（例：`C:\Temp\myproject-mirror`）
2. 本体プロジェクトの `project.json`（`defaultAuthId`）と `suitecloud.config.js` を、ミラーにも用意する
3. ミラー側で `object:import` を実行する
4. 取得したXMLを、本体の `src/Objects/` 配下へコピーする

### 事前にフォルダを作る

新しいtypeを初めて取得するときは、`--destinationfolder` で指定するフォルダがミラー側に存在しないと、**全件失敗する**。

```
The following objects failed with reason "<path>\src\Objects\<type> does not exist.":
```

エラーの文言がパス絡みで紛らわしいが、原因は「フォルダが無いだけ」。事前に作っておく。

```powershell
New-Item -ItemType Directory -Force C:\Temp\myproject-mirror\src\Objects\<type>
```

---

## 対処方法：UTF-8の引数ファイルとJavaラッパーを使う（file:import）

SDKの `main` を、UTF-8の引数ファイルを読んで呼び出すJavaラッパー経由で実行すると、日本語フォルダ名のまま `file:import` できる。

### 1. ラッパーを用意する

[scripts/SdfArgsFileWrapper.java](scripts/SdfArgsFileWrapper.java)（JDK 17のソースファイル起動で実行。ファイル自体はASCIIのみ）を使う。

```java
public class SdfArgsFileWrapper {
  public static void main(String[] a) throws Exception {
    List<String> lines = Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8);
    lines.removeIf(String::isEmpty);
    Class<?> c = Class.forName("com.netsuite.sdk.cli.SDF");
    c.getMethod("main", String[].class).invoke(null, (Object) lines.toArray(new String[0]));
  }
}
```

### 2. 引数ファイルを書く

UTF-8で保存し、**1行に1引数**を書く。

```
importfiles
-paths
/SuiteScripts/マスタ/lib
/SuiteScripts/販売/lib
-excludeproperties
-authid
<authid>
-project
C:/Temp/myproject-mirror/src
```

- `-paths` の後ろに、取得したいフォルダを1行ずつ並べる
- `-authid` を引数で指定するため、`project.json` の認証に依存せず、取得元の環境を選べる
- `-project` には、ASCIIパスのミラープロジェクトを指定する

### 3. 実行する（Git Bashの例）

```bash
java -DintegrationMode \
     -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 \
     --add-opens java.base/java.io=ALL-UNNAMED \
     -cp "C:/Users/<user>/.suitecloud-sdk/cli/cli-<ver>.jar" \
     SdfArgsFileWrapper.java args.txt < /dev/null
```

- `<user>` と `<ver>` は、自分の環境の値に読み替える（SuiteCloud SDKのJARが置かれている場所）
- `-DintegrationMode` を付けると、結果がJSONで返る
- **`< /dev/null` が無いと、標準入力待ちで止まる**
- パスのスラッシュ変換が起きないよう、パスは必ず引数ファイル経由で渡す

### 4. 取得先はミラーにして、差分を確認してから反映する

取得先はミラープロジェクト（ASCIIパス）にする。本体のリポジトリへは、`cmp` などで差分を確認してから反映する（取得元の環境のほうが新しいことがある）。

### 手動ダウンロードで代替する場合

ラッパーが使えない場合は、NetSuiteのUI（File Cabinet）から手動でダウンロードし、対応するパスに配置する。ただし、次の「副次的な罠」に注意する。

---

## 副次的な罠

### 手動ダウンロードしたファイルが Shift-JIS で保存される

ブラウザ経由で手動ダウンロード・保存したとき、一部のファイルがShift-JIS（cp932）で保存され、UTF-8として不正なバイト列になっていることがあった（実例：19件中8件）。

- 取り込み後に文字コードを確認する
- 該当ファイルは、cp932としてデコードしてUTF-8で書き直す

### ミラー側のXMLが文字化けしたまま残る

ミラープロジェクト側のXMLが、別のコードページでデコードされた**文字化けの状態**で残っていることがあった（実例：ワークフローアクションスクリプトの `<name>` と `<scriptfile>` のパス）。本体のリポジトリ側は正常だった。

**このままデプロイすると、本番のスクリプト名やファイル参照を壊す。**

- ミラー側のファイルを信用しない
- デプロイするバッチには、**本体のリポジトリのファイルで上書きしてから**含める
- 依存解決で自動的にバッチへ引き込まれるファイルほど、見落としやすい

---

## 注意点

- **Git Bashでの `--destinationfolder` の破損は別の問題。** `/` で始まる引数をGit Bash（MSYS2）がUnixの絶対パスと誤認し、Windowsパスへ自動変換してしまう。`object:import --destinationfolder /Objects/xxx` は、Git Bashではなく**PowerShellから実行する**。上のJavaラッパーの実行例はGit Bashだが、パスをすべて引数ファイル経由で渡すので、この変換の影響を受けない。
- 原因不明のエラーが出たら、「既知のバグ」と結論づける前に、**シェルを変えて再現するか**を確認する。
- ラッパーが呼ぶ `com.netsuite.sdk.cli.SDF` は、SuiteCloud SDKの内部クラス。SDKのバージョンによって変わる可能性がある（確認した環境：CLI v3.1.2、2026年11月時点）。
- 最も根本的な対処は、**プロジェクトそのものをASCIIパスに置くこと**。日本語パスに置く必然性が無ければ、これが一番簡単。
