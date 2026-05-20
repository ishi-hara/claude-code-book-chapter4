# リポジトリ構造定義書（Repository Structure Document）

**プロダクト名：** DevTask  
**バージョン：** 1.0  
**作成日：** 2026-05-20  
**ステータス：** Draft

---

## 1. フォルダ・ファイル構成（全体）

```
devtask/
├── .github/
│   └── workflows/
│       ├── ci.yml                     # PR時：型検査・テスト・Lint
│       └── release.yml                # mainマージ時：バイナリビルド・npm publish
│
├── .steering/                         # 作業単位のステアリングドキュメント
│   └── [YYYYMMDD]-[開発タイトル]/
│       ├── requirements.md
│       ├── design.md
│       └── tasklist.md
│
├── docs/                              # 永続的ドキュメント
│   ├── product-requirements.md
│   ├── functional-design.md
│   ├── architecture.md
│   ├── repository-structure.md        # 本ファイル
│   ├── development-guidelines.md
│   └── glossary.md
│
├── src/
│   ├── cli/                           # CLIレイヤー（入出力のみ担当）
│   │   ├── index.ts                   # エントリーポイント・Commanderルート定義
│   │   ├── commands/                  # サブコマンドの登録とハンドラ
│   │   │   ├── task.command.ts        # add / list / show / edit / done / delete
│   │   │   ├── priority.command.ts    # next / context / boost / snooze
│   │   │   ├── focus.command.ts       # focus <id> / focus stop
│   │   │   ├── dependency.command.ts  # blocks / unblocks
│   │   │   └── config.command.ts      # setup / config / export / import
│   │   └── formatters/                # stdoutへの出力フォーマット
│   │       ├── task.formatter.ts      # task list / task show の表示
│   │       └── score.formatter.ts     # --why スコア内訳の表示
│   │
│   ├── services/                      # ビジネスロジック（CLIに非依存）
│   │   ├── task.service.ts            # タスクCRUD・ビジネスルール適用
│   │   ├── score.engine.ts            # 優先度スコア算出・内訳生成
│   │   ├── git-context.service.ts     # カレントブランチ取得・git環境検出
│   │   ├── focus-timer.service.ts     # フォーカスセッション管理・リカバリ
│   │   └── config.service.ts          # config.yaml読み書き・スキーマ検証
│   │
│   ├── storage/                       # I/O抽象化（ファイル操作のみ担当）
│   │   ├── json-storage.adapter.ts    # tasks.json atomic読み書き・スキーマ検証
│   │   └── yaml-config.adapter.ts     # config.yaml読み書き
│   │
│   ├── models/                        # 型定義・zodスキーマ定義
│   │   ├── task.model.ts              # Task, FocusSession, TaskStatus, TaskPriority
│   │   ├── config.model.ts            # AppConfig, ScoringConfig, OutputConfig
│   │   └── score.model.ts             # ScoreResult, ScoreBreakdown, SignalScore
│   │
│   └── utils/                         # 汎用ユーティリティ
│       ├── atomic-write.ts            # atomic書き込みユーティリティ
│       └── usage-logger.ts            # usage.log NDJSONロガー
│
├── tests/
│   ├── unit/                          # 単体テスト（サービス・ストレージ・ユーティリティ）
│   │   ├── services/
│   │   │   ├── score.engine.test.ts   # 全シグナル境界値テスト（必須）
│   │   │   ├── task.service.test.ts
│   │   │   ├── focus-timer.test.ts
│   │   │   └── git-context.test.ts
│   │   ├── storage/
│   │   │   ├── json-storage.test.ts   # atomic書き込み・破損検出テスト（必須）
│   │   │   └── yaml-config.test.ts
│   │   └── utils/
│   │       └── atomic-write.test.ts
│   │
│   └── integration/                   # 統合テスト（CLIコマンド→ファイルI/Oまで）
│       ├── task.integration.test.ts   # add/list/show/edit/done/delete
│       ├── priority.integration.test.ts  # next/context/boost/snooze
│       └── focus.integration.test.ts  # focus start/stop・リカバリ
│
├── dist/                              # esbuildコンパイル済みJS（gitignore対象）
├── bin/                               # pkgスタンドアロンバイナリ（gitignore対象）
│
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── vitest.config.ts
├── .eslintrc.js
├── .prettierrc
├── .gitignore
├── CHANGELOG.md                       # Changesetsが自動生成
└── README.md
```

---

## 2. ディレクトリの役割

### 2.1 `src/cli/` — CLIレイヤー

**役割：** ユーザーとのインターフェースのみを担当する。ビジネスロジックを持たない薄いレイヤー。

| ファイル/ディレクトリ | 役割 |
|---|---|
| `index.ts` | Commanderのルートプログラムを定義し、各サブコマンドを登録する。アプリのエントリーポイント |
| `commands/` | 各サブコマンドのCommanderオプション定義・引数バリデーション・サービス呼び出し・終了コード設定 |
| `formatters/` | サービス層が返したデータをターミナル用テキストにフォーマットする。chalk/cli-table3を使う箇所はここのみ |

**配置ルール：**
- `commands/` のファイルはサービスを呼び出すだけで、計算・判定ロジックを持たない
- `formatters/` はデータを受け取り文字列を返す純粋な変換のみ行う（副作用なし）

### 2.2 `src/services/` — サービス層（ビジネスロジック）

**役割：** アプリケーションのコアロジック。CLIフレームワーク・ファイルシステムに非依存でテスト可能。

| ファイル | 役割 |
|---|---|
| `task.service.ts` | タスクの作成・読み取り・更新・削除。ビジネスルール（依存関係整合性・ID採番など）を適用する |
| `score.engine.ts` | 5シグナル（base/deadline/blocking/staleness/context）のスコアを算出し、ScoreResultを返す |
| `git-context.service.ts` | `git rev-parse --abbrev-ref HEAD` を実行してカレントブランチを取得。git非対応環境では `null` を返す |
| `focus-timer.service.ts` | フォーカスセッションの開始・停止・中断リカバリを管理する |
| `config.service.ts` | config.yamlを読み込み、デフォルト値とマージしてAppConfigを返す |

**配置ルール：**
- `import` で `commander` や `chalk` を使わない
- ストレージアダプタは引数経由（DIパターン）またはインポートで依存する
- 全パブリック関数は単体テストを持つ

### 2.3 `src/storage/` — ストレージ層

**役割：** ファイルシステムとのI/Oのみを担当する。ビジネスロジックを持たない。

| ファイル | 役割 |
|---|---|
| `json-storage.adapter.ts` | `tasks.json` の読み書き。zodによるスキーマ検証・atomic書き込み・バックアップ生成を行う |
| `yaml-config.adapter.ts` | `config.yaml` の読み書き。ファイルが存在しない場合はデフォルト設定を返す |

**配置ルール：**
- ストレージアダプタはテスト時にモック可能なインターフェースを公開する
- `json-storage.adapter.ts` 以外のファイルが `tasks.json` を直接読み書きしない

### 2.4 `src/models/` — 型定義・スキーマ

**役割：** TypeScript型定義とzodスキーマを一元管理する。

| ファイル | 役割 |
|---|---|
| `task.model.ts` | `Task`, `FocusSession`, `TaskStatus`, `TaskPriority` などのインターフェース・enum・zodスキーマ |
| `config.model.ts` | `AppConfig`, `ScoringConfig`, `OutputConfig` などのインターフェース・zodスキーマ |
| `score.model.ts` | `ScoreResult`, `ScoreBreakdown`, `SignalScore` などのインターフェース |

**配置ルール：**
- 型定義は必ず `models/` に集約し、各サービスで重複定義しない
- zodスキーマから TypeScript型を `z.infer<>` で導出する（型とスキーマを二重管理しない）

### 2.5 `src/utils/` — 汎用ユーティリティ

**役割：** 特定のサービスに属さない汎用関数。

| ファイル | 役割 |
|---|---|
| `atomic-write.ts` | ファイルのatomic書き込み（tmp書き込み→rename）を実装する |
| `usage-logger.ts` | `usage.log` にNDJSON形式でコマンド利用統計を追記する |

### 2.6 `tests/` — テスト

**役割：** 自動テスト。ソースツリーのディレクトリ構造を鏡像で反映する。

| ディレクトリ | 役割 |
|---|---|
| `tests/unit/` | 単体テスト。外部依存（ファイルシステム・git）はモックする |
| `tests/integration/` | 統合テスト。実際のテンポラリディレクトリを使ってCLI→ファイルI/Oまでを検証する |

**配置ルール：**
- `src/services/foo.service.ts` のテストは `tests/unit/services/foo.service.test.ts` に配置する（パスの鏡像原則）
- 統合テストは各テスト実行前後にテンポラリの `~/.devtask/` ディレクトリをセットアップ・クリーンアップする

### 2.7 `docs/` — 永続的ドキュメント

**役割：** アプリケーション全体の「何を作るか」「どう作るか」を定義する恒久ドキュメント。

| ファイル | 役割 |
|---|---|
| `product-requirements.md` | プロダクトビジョン・ユーザーストーリー・機能要件・非機能要件 |
| `functional-design.md` | システム構成図・コンポーネント設計・データモデル・ユースケース図・出力デザイン |
| `architecture.md` | テクノロジースタック・ビルド構成・テスト戦略・セキュリティ考慮事項 |
| `repository-structure.md` | 本ファイル。フォルダ構成・ディレクトリ役割・ファイル配置ルール |
| `development-guidelines.md` | コーディング規約・命名規則・Git規約 |
| `glossary.md` | ドメイン用語・英日対応表 |

### 2.8 `.steering/` — 作業単位のドキュメント

**役割：** 特定の開発作業における「今回何をするか」を定義する一時ドキュメント。作業完了後も履歴として保持する。

命名規則：`.steering/[YYYYMMDD]-[開発タイトル]/`

```
.steering/
└── 20260520-initial-implementation/
    ├── requirements.md   # 今回の実装スコープ
    ├── design.md         # 実装アプローチ・変更コンポーネント
    └── tasklist.md       # タスクリスト・進捗状況
```

---

## 3. ファイル配置ルール

### 3.1 新機能追加時のファイル配置

新しい機能（例：`task tag` コマンドの追加）を実装する場合の配置先：

| 追加内容 | 配置先 |
|---|---|
| コマンド定義・ルーティング | `src/cli/commands/task.command.ts`（既存ファイルに追記）または新規 `tag.command.ts` |
| 出力フォーマット | `src/cli/formatters/tag.formatter.ts` |
| ビジネスロジック | `src/services/tag.service.ts` |
| 新しい型定義 | `src/models/task.model.ts`（Task関連）または `src/models/tag.model.ts`（独立した概念の場合） |
| 単体テスト | `tests/unit/services/tag.service.test.ts` |
| 統合テスト | `tests/integration/tag.integration.test.ts` |

### 3.2 既存ファイルへの追記 vs 新規ファイル作成

| 判断基準 | 方針 |
|---|---|
| 同じコマンドグループへの操作追加 | 既存の `*.command.ts` に追記 |
| 独立したドメイン概念（例：tag, sprint） | 新規ファイルを作成 |
| 型が既存モデルの拡張 | 既存の `*.model.ts` に追記 |
| 型が新しいドメイン概念 | 新規 `*.model.ts` を作成 |

### 3.3 設定ファイルの配置

設定ファイルはすべてリポジトリルートに配置する。サブディレクトリへの分散は行わない。

| ファイル | 用途 |
|---|---|
| `tsconfig.json` | TypeScriptコンパイラ設定 |
| `vitest.config.ts` | テストランナー設定 |
| `.eslintrc.js` | ESLint設定 |
| `.prettierrc` | Prettier設定 |
| `package.json` | 依存関係・スクリプト定義 |
| `pnpm-lock.yaml` | 依存バージョンロックファイル（コミット対象） |

---

## 4. ファイル命名規則

### 4.1 ソースファイル

| ファイル種別 | 命名規則 | 例 |
|---|---|---|
| コマンドハンドラ | `[feature].command.ts` | `task.command.ts` |
| 出力フォーマッタ | `[feature].formatter.ts` | `score.formatter.ts` |
| サービス | `[feature].service.ts` | `task.service.ts` |
| エンジン（算出ロジック） | `[feature].engine.ts` | `score.engine.ts` |
| ストレージアダプタ | `[feature].adapter.ts` | `json-storage.adapter.ts` |
| モデル・型定義 | `[feature].model.ts` | `task.model.ts` |
| ユーティリティ | `[機能を表す動詞-名詞].ts` | `atomic-write.ts` |

**原則：**
- すべてケバブケース（kebab-case）を使用する
- `index.ts` はエントリーポイントのみに使用し、バレルエクスポート（再エクスポート）目的で使わない

### 4.2 テストファイル

| ファイル種別 | 命名規則 | 例 |
|---|---|---|
| 単体テスト | `[対象ファイル名].test.ts` | `score.engine.test.ts` |
| 統合テスト | `[機能].integration.test.ts` | `task.integration.test.ts` |

### 4.3 ドキュメントファイル

| ファイル種別 | 命名規則 | 例 |
|---|---|---|
| 永続的ドキュメント | `[内容を表す名詞].md` | `product-requirements.md` |
| ステアリングドキュメント | ディレクトリ名 = `YYYYMMDD-[タイトル]` | `20260520-initial-implementation/` |

---

## 5. gitignore 対象

```gitignore
# ビルド成果物
dist/
bin/

# 依存パッケージ
node_modules/

# テストカバレッジ
coverage/

# OS・エディタ固有
.DS_Store
.env
*.local
```

**コミット対象に含めるもの（代表例）：**

- `pnpm-lock.yaml`（依存の再現性確保のため必須）
- `dist/` は除外し、リリース時にGitHub ActionsがCI上でビルドする

---

## 6. ディレクトリ依存関係ルール

各レイヤーは下図の方向にのみ依存する。逆方向の依存（例：`services/` が `cli/` を参照）は禁止。

```
cli/commands/
cli/formatters/
    ↓
services/
    ↓
storage/
models/
utils/
```

**チェック方法：** ESLintの `import/no-restricted-paths` ルールで依存方向を自動検証する。
