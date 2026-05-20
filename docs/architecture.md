# 技術仕様書（Architecture Document）

**プロダクト名：** DevTask  
**バージョン：** 1.0  
**作成日：** 2026-05-20  
**ステータス：** Draft

---

## 1. テクノロジースタック

### 1.1 言語・ランタイム

| 技術 | バージョン | 選定理由 |
|---|---|---|
| **TypeScript** | 5.x | 型安全なデータモデル定義・IDEサポート・実装ミスの早期検出 |
| **Node.js** | 20.x LTS | 安定したLTSリリース・クロスプラットフォーム・npm生態系 |

**TypeScriptを選定した理由：**
- `tasks.json` のデータモデル（Task, FocusSession等）をインターフェースで厳密に定義できる
- Score Engineの複数シグナル計算を型安全に実装できる
- リファクタリング時の安全性が高い

### 1.2 主要ライブラリ

| ライブラリ | 用途 | 選定理由 |
|---|---|---|
| **commander** `^12` | CLI引数パース・サブコマンド定義 | 最も普及したNode.js CLIフレームワーク。TypeScript対応が充実 |
| **chalk** `^5` | ターミナルカラー出力 | `NO_COLOR` 環境変数を標準サポート。ESM対応 |
| **js-yaml** `^4` | config.yaml読み書き | YAML 1.2準拠。型定義が完備 |
| **zod** `^3` | tasks.json / config.yaml スキーマ検証 | TypeScriptネイティブ。スキーマ定義から型推論が可能 |

**意図的に採用しないライブラリ：**

| 対象 | 不採用理由 |
|---|---|
| `simple-git` | gitブランチ取得は1コマンドのみのため、Node.js組み込みの `child_process` で十分。依存を増やすコストが高い |
| `sqlite3` / `lowdb` | JSONファイルで十分な規模。依存追加によるインストール複雑化を避ける |
| `ink` (React for CLI) | フルスクリーンUIは不要。シンプルなテキスト出力で十分 |

### 1.3 開発・ビルドツール

| ツール | バージョン | 用途 |
|---|---|---|
| **pnpm** | 9.x | パッケージマネージャ（高速・ディスク効率が良い） |
| **esbuild** | `^0.21` | TypeScript→JavaScriptへの高速バンドル |
| **pkg** `@vercel/pkg` | `^5` | Node.jsアプリをスタンドアロンバイナリ化（macOS/Linux/Windows） |
| **Vitest** | `^1` | ユニットテスト（TypeScriptネイティブ・Jest互換API） |
| **ESLint** | `^9` | 静的解析 |
| **Prettier** | `^3` | コードフォーマット |

### 1.4 CI/CD

| ツール | 用途 |
|---|---|
| **GitHub Actions** | テスト・ビルド・リリースの自動化 |
| **Changesets** | セマンティックバージョニング・CHANGELOGの自動生成 |

---

## 2. プロジェクト構造

```
devtask/
├── src/
│   ├── cli/
│   │   ├── index.ts                   # エントリーポイント・Commanderルート定義
│   │   ├── commands/                  # コマンドハンドラ（Commander登録とサービス呼び出し）
│   │   │   ├── task.command.ts        # add/list/show/edit/done/delete
│   │   │   ├── priority.command.ts    # next/context/boost/snooze
│   │   │   ├── focus.command.ts       # focus start/stop
│   │   │   ├── dependency.command.ts  # blocks/unblocks
│   │   │   └── config.command.ts      # setup/config/export/import
│   │   └── formatters/                # CLIへの出力フォーマット
│   │       ├── task.formatter.ts      # task list / task show の表示
│   │       └── score.formatter.ts     # --why のスコア内訳表示
│   ├── services/                      # ビジネスロジック
│   │   ├── task.service.ts
│   │   ├── score.engine.ts
│   │   ├── git-context.service.ts
│   │   ├── focus-timer.service.ts
│   │   └── config.service.ts
│   ├── storage/                       # I/O抽象化
│   │   ├── json-storage.adapter.ts    # tasks.json atomic読み書き
│   │   └── yaml-config.adapter.ts     # config.yaml読み書き
│   ├── models/                        # 型定義・zodスキーマ
│   │   ├── task.model.ts              # Task, FocusSession, TaskStatusなど
│   │   ├── config.model.ts            # ScoringConfig, OutputConfigなど
│   │   └── score.model.ts             # ScoreResult, ScoreBreakdown
│   └── utils/
│       ├── atomic-write.ts            # atomic書き込みユーティリティ
│       └── usage-logger.ts            # usage.log NDJSONロガー
├── tests/
│   ├── unit/
│   │   ├── services/
│   │   │   ├── score.engine.test.ts   # 全シグナル境界値テスト
│   │   │   ├── task.service.test.ts
│   │   │   └── focus-timer.test.ts
│   │   └── storage/
│   │       └── json-storage.test.ts   # atomic書き込み・破損検出テスト
│   └── integration/
│       └── commands/                  # コマンド統合テスト
├── dist/                              # esbuildコンパイル済みJS
├── bin/                               # pkgスタンドアロンバイナリ出力先
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .eslintrc.js
├── .prettierrc
└── README.md
```

**設計原則：**

- `commands/` はCLIレイヤーのみ担当し、ビジネスロジックを持たない（薄いハンドラ）
- `services/` は独立してテスト可能（CLI依存なし）
- `storage/` はファイル操作を抽象化し、テスト時にモック可能にする

---

## 3. 技術的制約と要件

### 3.1 クロスプラットフォーム対応

| 対象環境 | 対応方針 |
|---|---|
| macOS 12以降 | Node.js 20 LTS + npm配布 / pkg バイナリ |
| Linux (Ubuntu 20.04以降) | 同上 |
| Windows WSL2 | 同上（WSL2内のNode.js実行） |
| ネイティブWindows | v1.0スコープ外（パス解決・改行コードの差異対応が必要なため） |

**パス解決の注意点：**

`~/.devtask/` のパス展開はNode.js組み込みの `os.homedir()` を使用し、`~` の手動展開は行わない。

```typescript
import os from 'os';
import path from 'path';

const DEVTASK_DIR = path.join(os.homedir(), '.devtask');
```

### 3.2 Atomic書き込みの実装

`tasks.json` の書き込みは以下の手順でatomicに行う：

```
1. 現在の tasks.json の内容を tasks.json.bak にコピー
2. 新しい内容を tasks.json.tmp に書き込む
3. tasks.json.tmp を tasks.json にリネーム（OS依存のatomic操作）
```

リネーム操作（`fs.renameSync`）はUNIXファイルシステム上でatomicであり、中断時のファイル破損を防ぐ。

### 3.3 Gitブランチ取得

`simple-git` 等の外部ライブラリは使用せず、Node.js組み込みの `child_process` でgitコマンドを実行する。

```typescript
import { execSync } from 'child_process';

function getCurrentBranch(): string | null {
  try {
    const result = execSync('git rev-parse --abbrev-ref HEAD', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return result.trim();
  } catch {
    // git未インストール、またはgitリポジトリ外
    return null;
  }
}
```

### 3.4 カラー出力制御

`chalk` の設定により、以下の優先順位でカラー出力を制御する：

1. 環境変数 `NO_COLOR` が設定されている場合 → カラーなし（`chalk.level = 0`）
2. `config.yaml` の `output.color: false` の場合 → カラーなし
3. TTYでない場合（パイプ・リダイレクト時）→ chalkが自動的にカラーなし
4. 上記以外 → カラーあり

### 3.5 スキーマバリデーション

起動時（`tasks.json` 読み込み時）にzodでスキーマ検証を行う。スキーマ不適合の場合は処理を中断してエラーを表示する。

```typescript
const TaskSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(200),
  status: z.enum(['todo', 'in_progress', 'done']),
  priority: z.enum(['high', 'medium', 'low']),
  // ...
});

const TasksFileSchema = z.object({
  schema_version: z.literal(1),
  tasks: z.array(TaskSchema),
});
```

---

## 4. パフォーマンス要件と実現方法

### 4.1 パフォーマンス目標

| 条件 | 目標 | 根拠 |
|---|---|---|
| タスク1,000件以下 | 全コマンドが200ms以内 | PRD 非機能要件 |
| タスク10,000件 | `task next` が1秒以内 | PRD 非機能要件 |

### 4.2 ボトルネック分析と対策

`task next` コマンドのレイテンシ内訳（1,000件での推定）：

| 処理 | 推定時間 | 対策 |
|---|---|---|
| `tasks.json` ファイル読み込み | 〜20ms | OS page cacheにより2回目以降は高速化 |
| JSON.parse | 〜10ms（500KB想定） | 対策不要（Node.jsのネイティブJSONパーサーは十分高速） |
| 全タスクのスコア算出（O(n)） | 〜5ms | 対策不要 |
| ソート（O(n log n)） | 〜1ms | 対策不要 |
| 出力フォーマット・表示 | 〜5ms | 対策不要 |
| **合計** | **〜41ms** | 200ms目標に対して余裕あり |

10,000件の場合はJSON.parseが〜100ms程度になるが、1秒目標に対して余裕あり。

**採用しない最適化：**
- 増分更新（インメモリキャッシュ）：デーモンプロセスが不要であることがCLIの価値。プロセス間共有の複雑さを避ける
- インデックス構築：現規模では不要

### 4.3 起動時間の最適化

Node.jsの起動オーバーヘッドを最小化するため：
- esbuildで単一ファイルにバンドルし、`require` の解決コストを削減
- 不要なモジュールの遅延読み込み（`import()` の動的利用）は行わず、シンプルな静的インポートを維持

---

## 5. ビルドと配布

### 5.1 ビルドフロー

```mermaid
graph LR
    A[TypeScript ソース\nsrc/] -->|tsc型検査| B{型エラー?}
    B -- あり --> ERR[ビルド失敗]
    B -- なし --> C[esbuild バンドル\n→ dist/index.js]
    C --> D[npm publish\n@devtask/cli]
    C --> E[pkg バイナリ化\n→ bin/task-macos\n→ bin/task-linux\n→ bin/task-win.exe]
    E --> F[GitHub Release\nバイナリ添付]
```

### 5.2 package.json の主要設定

```json
{
  "name": "devtask",
  "bin": {
    "task": "./dist/index.js"
  },
  "engines": {
    "node": ">=20.0.0"
  },
  "scripts": {
    "build":     "tsc --noEmit && esbuild src/cli/index.ts --bundle --platform=node --outfile=dist/index.js",
    "test":      "vitest run",
    "test:cov":  "vitest run --coverage",
    "lint":      "eslint src tests",
    "format":    "prettier --write src tests",
    "pkg":       "pkg dist/index.js --targets node20-macos-x64,node20-linux-x64,node20-win-x64 --output bin/task"
  }
}
```

### 5.3 配布チャネル

| チャネル | コマンド | 対象ユーザー |
|---|---|---|
| npm | `npm install -g devtask` | Node.js環境がある開発者（主要） |
| GitHub Releases | バイナリ直接ダウンロード | Node.js未インストール環境 |
| Homebrew (v1.1以降) | `brew install devtask` | macOSユーザー（将来対応） |

---

## 6. テスト戦略

### 6.1 テスト構成

```
テスト種別          カバレッジ目標   対象
─────────────────  ─────────────   ────────────────────────────────────────
ユニットテスト       80%以上         services/, storage/, utils/
統合テスト          主要コマンド網羅  CLIコマンド→ファイル書き込みまでのE2Eフロー
```

### 6.2 必須テストケース

**Score Engine（境界値テスト）：**

| テストケース | 検証内容 |
|---|---|
| スヌーズ中タスク | score = 0 になること |
| ブーストタスク | score = 999 になること |
| blocked_byに未完了あり | score = 0・next対象外であること |
| deadline: 7日前ちょうど | deadline_score = +10 |
| deadline: 3日前ちょうど | deadline_score = +20 |
| deadline: 1日前ちょうど | deadline_score = +40 |
| deadline: 期限当日 | deadline_score = +60（超過扱い） |
| staleness: 30日超 | staleness_score = 30（上限）で打ち止め |
| blocking_score: 4タスクブロック | 4×15=60（上限）で打ち止め |
| カレントブランチ一致 | context_score = +20 |
| git未検出 | context_score = 0 |

**JSON Storage Adapter：**

| テストケース | 検証内容 |
|---|---|
| 正常書き込み | tasks.json に正しい内容が書かれること |
| バックアップ | 書き込み前に tasks.json.bak が作成されること |
| atomic性 | 書き込み中断（モック）でファイルが破損しないこと |
| 破損JSON | エラーが返され処理が中断されること |

### 6.3 テスト実行コマンド

```bash
pnpm test              # 全テスト実行
pnpm test:cov          # カバレッジ計測
pnpm test src/services # 特定ディレクトリのみ実行
```

---

## 7. 依存パッケージ管理方針

### 7.1 追加基準

新しい依存パッケージを追加する場合は以下の基準をすべて満たすこと：

1. Node.js組み込みAPIまたは既存依存で代替できないこと
2. 週間ダウンロード数が100万以上、またはメンテナンスが活発であること
3. TypeScript型定義が公式または `@types/` パッケージで提供されていること
4. ライセンスがMIT / Apache-2.0 / ISC のいずれかであること

### 7.2 依存更新

- セキュリティアップデート：発見後48時間以内に対応
- マイナー・パッチ更新：月次でまとめて更新
- メジャーバージョン更新：動作確認後に更新（スケジュール外）

---

## 8. セキュリティ考慮事項

| 項目 | 対応方針 |
|---|---|
| コードインジェクション | `child_process.execSync` へのユーザー入力を渡さない（ブランチ名はgitコマンドの引数ではなくstdoutを解析） |
| ファイルパストラバーサル | `task import` のパスは `path.resolve` で正規化し、想定外の場所へのアクセスを防ぐ |
| 機密情報 | タスクデータはプレーンテキスト保存。機密情報をタスクに記載しないようREADMEで明示 |
| 依存サプライチェーン | `pnpm audit` をCI（GitHub Actions）で自動実行 |
