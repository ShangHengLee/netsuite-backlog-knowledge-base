# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

NetSuiteに関する社内ナレッジベース（Backlog）を蓄積・整理するためのドキュメントリポジトリ。
開発（SuiteScript、カスタマイズ）のみならず、NetSuiteの運用・設定・機能全般にわたる社内ノウハウを文章化する。

## 目的

- 社内メンバーが参照できるNetSuiteのナレッジを体系的にドキュメント化
- テーマごとにフォルダを分けて管理
- 将来的な社内オンボーディングや業務標準化への活用

## 関連リソース

- **既存Backlog整理スクリプト**:
  `/Users/truegentlaman/Library/CloudStorage/GoogleDrive-lee.heng@shearwaterasia.com/マイドライブ/document/NSKnowledgeBase/scripts`
  → 社内Backlogをダウンロード・整理するPJフォルダ。ドキュメント構成の参考として必要に応じて参照すること。

## ドキュメント構成方針

- テーマ（機能・領域）ごとにサブフォルダを作成
- 各フォルダ内にMarkdown形式でドキュメントを配置
- 想定読者：社内のNetSuite関係者（スキルレベルは文書ごとに明記）

## 現在のフォルダ構成

```
backlogPJ/
└── backlogs/
    ├── netsuite-rest-metadata/              # 記事フォルダ（記事名 = フォルダ名）
    │   ├── netsuite-rest-metadata.md        # REST APIによるメタデータ取得の解説
    │   └── scripts/                         # 解説で紹介しているサンプルスクリプト群
    │       ├── .env.example                 # 認証情報テンプレート（.envにコピーして使う）
    │       ├── netsuite_client.py           # OAuth 1.0a 認証の共通モジュール
    │       ├── export_metadata_from_rest.py # メタデータ取得・エクスポート
    │       ├── query_metadata.py            # メタデータ検索・SuiteQL生成
    │       └── requirements.txt
    ├── csv-import-migration-form/           # CSVインポートによるデータ移行の考え方
    │   ├── csv-import-migration-form.md     # 移行専用フォーム作成〜SDF deploy〜CSVインポートの解説
    │   └── skills/
    │       └── customform-migration-for-csv.md  # AIスキル：移行用フォーム作成手順
    ├── role-customrecord-entry-permission/  # 保存検索に必要なロール権限とカスタムレコードのアクセス・タイプ設定
    │   └── role-customrecord-entry-permission.md
    ├── sdf-instance-1000-limit/             # SDFでカスタムレコードのデータ(instance)を移行できるのは1デプロイ1,000件まで・分割デプロイ
    │   ├── sdf-instance-1000-limit.md          # Markdown版
    │   └── sdf-instance-1000-limit.backlog.txt # Backlog記法版（Backlogにそのまま貼り付け可）
    ├── sdf-account-specific-value/          # SDF移行で標準レコード参照が [ACCOUNT_SPECIFIC_VALUE] になる問題と回避策
    │   ├── sdf-account-specific-value.md          # Markdown版
    │   └── sdf-account-specific-value.backlog.txt # Backlog記法版（Backlogにそのまま貼り付け可）
    ├── sdf-workflow-fullwidth-parenthesis/  # ワークフローのパラメータ名に全角括弧があると「condition builder parameter is not specified」になる問題と対処
    │   ├── sdf-workflow-fullwidth-parenthesis.md          # Markdown版
    │   └── sdf-workflow-fullwidth-parenthesis.backlog.txt # Backlog記法版（Backlogにそのまま貼り付け可）
    ├── sdf-object-migration-general/        # SDF環境間移行の汎用AIスキルと解説（旧版は残し、v2で更新）
    │   ├── sdf-object-migration-general.md                 # 解説記事（Markdown版）
    │   ├── sdf-object-migration-general-v2-changes.md          # 旧版→v2の差分解説（Markdown版）
    │   ├── sdf-object-migration-general-v2-changes.backlog.txt # 同上 Backlog記法版（Backlogにそのまま貼り付け可）
    │   └── skills/
    │       ├── sdf-object-migration-general.md     # AIスキル本体（旧版・2026-09時点）
    │       └── sdf-object-migration-general.v2.md  # AIスキル本体（更新版・2026-12）
    ├── sdf-japanese-path/                   # 【未公開】Windowsで日本語パスだと object:import / file:import が失敗する問題（ミラープロジェクト・Javaラッパー）
    │   ├── sdf-japanese-path.md             # Markdown版
    │   ├── sdf-japanese-path.backlog.txt    # Backlog記法版（Backlogにそのまま貼り付け可）
    │   └── scripts/
    │       └── SdfArgsFileWrapper.java      # UTF-8引数ファイル経由でSDKを呼ぶラッパー
    ├── sdf-includeinstances-date-offset/    # 【未公開】--includeinstances でエクスポートした日付が1日早くなる問題と対処
    │   ├── sdf-includeinstances-date-offset.md          # Markdown版
    │   └── sdf-includeinstances-date-offset.backlog.txt # Backlog記法版（Backlogにそのまま貼り付け可）
    └── ns-csv-lib/                          # NetSuite向けCSVライブラリ ns_csv.js（作成・読込・保存・フォルダ検索）の紹介記事と一式
        ├── ns-csv-lib.md                    # Markdown版
        ├── ns-csv-lib.backlog.txt           # Backlog記法版（Backlogにそのまま貼り付け可）
        └── scripts/                         # ライブラリ本体（src/ns_csv.js）・テスト・実機確認用スクリプト・README
```

## scripts/ の実行方法

スクリプトを実際に動かす場合は `.env.example` をコピーして `.env` を作成し、認証情報を設定する。

```bash
cp backlogs/netsuite-rest-metadata/scripts/.env.example backlogs/netsuite-rest-metadata/scripts/.env
```

```bash
# 依存パッケージのインストール
pip3 install requests requests-oauthlib python-dotenv

# 接続テスト
python3 backlogs/netsuite-rest-metadata/scripts/export_metadata_from_rest.py --test-auth

# メタデータ取得
python3 backlogs/netsuite-rest-metadata/scripts/export_metadata_from_rest.py --env SB --select salesorder,customer
```
