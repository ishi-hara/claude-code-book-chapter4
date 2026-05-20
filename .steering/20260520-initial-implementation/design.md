# 設計（Design）

**作業タイトル：** DevTask 初回実装（MVP）  
**作成日：** 2026-05-20  
**参照：** `docs/functional-design.md`, `docs/architecture.md`

---

## 1. 実装アプローチ

初回実装のため「ゼロから新規作成」となる。以下の4フェーズで順番に実装する。後続フェーズは前フェーズの成果物に依存するため、順序を守る。

```
Phase 1: 基盤構築        → 設定ファイル・型定義・ストレージ・エラークラス
Phase 2: コアロジック    → Score Engine・Task Service・Git Context Service・Focus Timer Service
Phase 3: CLIコマンド実装 → コマンドハンドラ・フォーマッタ・エントリーポイント
Phase 4: テスト実装      → Score Engine境界値・ストレージ・統合テスト
```

---

## 2. 実装するコンポーネントと実装内容

### Phase 1: 基盤構築

#### 設定ファイル群（リポジトリルート）

| ファイル | 主な内容 |
|---|---|
| `package.json` | devtask, bin: task, scripts: build/test/lint/format, dependencies 4つ + devDependencies |
| `tsconfig.json` | strict: true, target: ES2022, module: NodeNext, outDir: dist |
| `vitest.config.ts` | テストディレクトリ指定、カバレッジ設定（80%以上） |
| `.eslintrc.js` | @typescript-eslint/recommended-type-checked, no-console, import/order |
| `.prettierrc` | singleQuote: true, printWidth: 100, trailingComma: all |
| `.gitignore` | dist/, bin/, node_modules/, coverage/ |

#### `src/models/` — 型定義・zodスキーマ

**`task.model.ts`**
```typescript
// TaskStatus, TaskPriority の enum
// FocusEndReason の enum（completed / stopped / recovered / skipped）
// FocusSession インターフェース
// Task インターフェース（PRD FR-01の全フィールド）
// TasksFile インターフェース（schema_version + tasks[]）
// 各zodスキーマ（TaskSchema, FocusSessionSchema, TasksFileSchema）
```

**`config.model.ts`**
```typescript
// ScoringConfig, OutputConfig, GitConfig, StorageConfig, AppConfig インターフェース
// AppConfigSchema（zodスキーマ + デフォルト値）
```

**`score.model.ts`**
```typescript
// SignalScore インターフェース（value: number, reason: string）
// ScoreBreakdown インターフェース（base/deadline/blocking/staleness/context: SignalScore）
// ScoreResult インターフェース（score: number, breakdown: ScoreBreakdown）
```

**`errors.ts`**
```typescript
// DevTaskError（基底）
// TaskNotFoundError
// CircularDependencyError
// CorruptedDataError
// InvalidDateFormatError
// FocusAlreadyActiveError
```

#### `src/utils/`

**`atomic-write.ts`**
- `writeFileAtomic(filePath: string, content: string): void`
- tmp ファイル（`${filePath}.tmp`）に書き込み → `fs.renameSync` でリネーム
- 書き込み前に `.bak` へコピー

**`usage-logger.ts`**
- `logCommand(command: string, metadata?: Record<string, unknown>): void`
- NDJSON形式で `usage.log` に追記（エラーは無視して継続）

**`duration-parser.ts`**（スヌーズ用）
- `parseDuration(input: string): Date`
- `"1h"` → 現在時刻 + 1時間
- `"2h"` → 現在時刻 + 2時間
- `"1d"` → 現在時刻 + 1日
- `"until YYYY-MM-DD"` → 指定日の23:59:59
- 不正フォーマット → `InvalidDateFormatError`

#### `src/storage/`

**`json-storage.adapter.ts`**
```typescript
class JsonStorageAdapter {
  read(): TasksFile           // 読み込み + zod検証
  write(data: TasksFile): void // bak保存 + atomic書き込み
  exists(): boolean
  initialize(): void          // 初回ディレクトリ・ファイル作成
}
```

**`yaml-config.adapter.ts`**
```typescript
class YamlConfigAdapter {
  read(): Partial<AppConfig>  // 読み込み（ファイルなし → {}を返す）
  write(config: AppConfig): void
}
```

---

### Phase 2: コアロジック

#### `src/services/config.service.ts`

```typescript
function loadConfig(): AppConfig
// YamlConfigAdapter.read() の結果をデフォルト値とdeep mergeして返す
// NO_COLOR 環境変数 → output.color: false を強制
// chalk.level を設定する副作用も担当
```

#### `src/services/score.engine.ts`

```typescript
function calculateScore(
  task: Task,
  config: ScoringConfig,
  currentBranch: string | null,
  now?: Date  // テスト用（省略時は new Date()）
): ScoreResult
```

**算出ロジック（優先順位）：**
1. `snoozed_until` が現在時刻より未来 → score = 0, reason = "snoozed"
2. `boosted = true` → score = 999, reason = "boosted"
3. `blocked_by` に未完了タスクが存在 → score = 0, reason = "blocked" （`task next` 対象外フラグも付与）
4. 通常算出：base + deadline + blocking + staleness + context

**staleness の基準：** `updated_at` からの経過日数

**deadline の境界値（当日 = 超過扱い）：**
```
残り日数 ≤ 0（当日含む過去）→ overdue (+60)
残り日数 = 1               → +40
残り日数 ≤ 3               → +20
残り日数 ≤ 7               → +10
それ以外                    → 0
```

#### `src/services/git-context.service.ts`

```typescript
function getCurrentBranch(): string | null
// child_process.execSync('git rev-parse --abbrev-ref HEAD')
// 例外 → null を返す（git未インストール・リポジトリ外どちらも同じ扱い）
// "HEAD" が返った場合（detached HEAD状態）→ null 扱い
```

#### `src/services/task.service.ts`

```typescript
class TaskService {
  constructor(private storage: JsonStorageAdapter) {}

  createTask(dto: CreateTaskDTO): Task
  getTask(id: number): Task               // 見つからない → TaskNotFoundError
  listTasks(filter?: TaskFilter): Task[]
  updateTask(id: number, dto: UpdateTaskDTO): Task
  completeTask(id: number): Task
  deleteTask(id: number): void

  addDependency(fromId: number, toId: number): void    // 循環依存チェック付き
  removeDependency(fromId: number, toId: number): void

  setSnooze(id: number, until: Date): Task
  setBoost(id: number, boosted: boolean): Task

  getActiveFocusSession(): { taskId: number; session: FocusSession } | null
  startFocus(id: number): Task
  stopFocus(durationOverride?: number): Task  // リカバリ時はdurationを直接指定
}

// ID採番: tasks配列の max(id) + 1（空の場合は1）
// 循環依存チェック: fromId から DFS でたどって toId に到達できるか確認
```

**アクティブフォーカスセッションの判定：**  
`ended_at` が `null` の `FocusSession` を持つタスクを探す。これが進行中 or 中断セッション。

#### `src/services/focus-timer.service.ts`

```typescript
class FocusTimerService {
  constructor(private taskService: TaskService) {}

  checkInterruptedSession(): InterruptedSession | null
  // 全タスクから ended_at = null のセッションを検索

  startFocus(taskId: number): void
  stopFocus(): void
  recoverFocus(taskId: number, durationMinutes: number): void
  skipRecovery(taskId: number): void  // end_reason = "skipped" で記録
}
```

---

### Phase 3: CLIコマンド実装

#### `src/cli/formatters/`

**`task.formatter.ts`**
- `formatTaskList(tasks: Task[], scores: ScoreResult[]): string` — テーブル形式
- `formatTaskDetail(task: Task, scoreResult: ScoreResult): string` — 詳細表示
- `formatNextTask(task: Task, scoreResult: ScoreResult, showWhy: boolean): string`

**`score.formatter.ts`**
- `formatScoreBreakdown(breakdown: ScoreBreakdown): string` — `--why` 用の内訳表示

#### `src/cli/commands/` — 各コマンドの実装方針

| ファイル | 担当コマンド | 主な注意点 |
|---|---|---|
| `task.command.ts` | add/list/show/edit/done/delete | `delete` は blocks中なら `readline` で確認プロンプト |
| `priority.command.ts` | next/context/boost/snooze | `context` はgit検出なしの場合に警告を stderr に表示 |
| `focus.command.ts` | focus/focus stop | 起動時に `checkInterruptedSession()` を呼ぶのはここ |
| `dependency.command.ts` | blocks/unblocks | エラーは全て stderr + exit 1 |
| `config.command.ts` | setup/config/export/import | `setup` は初回セットアップの対話的プロンプト |

#### `src/cli/index.ts` — エントリーポイント

```typescript
// 1. config.yaml を読み込む（loadConfig()）
// 2. chalk.level を設定
// 3. JsonStorageAdapter を初期化（ディレクトリ/ファイルが無ければ作成）
// 4. 起動時に中断フォーカスセッションを確認（checkInterruptedSession）
// 5. Commander にサブコマンドを登録
// 6. program.parseAsync(process.argv)
```

---

## 3. キー実装決定事項

### 3.1 フォーカスセッションの状態管理

プロセスをまたいだ状態管理が必要なため、JSONファイルに直接記録する。

```
進行中セッション: { started_at: "...", ended_at: null }
完了セッション:  { started_at: "...", ended_at: "...", duration: 90, end_reason: "stopped" }
```

起動時に `ended_at = null` のセッションがあればリカバリプロンプトを表示する。

### 3.2 readline による確認プロンプト

`task delete` や `task focus <id>`（既にフォーカス中）でのインタラクティブ確認には Node.js 組み込みの `readline` を使用する（外部ライブラリ不要）。

```typescript
import readline from 'readline';

async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.toLowerCase() === 'y');
    });
  });
}
```

### 3.3 task list の表示順

`task list` はスコア降順で表示する。ただし `--status done` フィルタ時は `updated_at` 降順（最近完了したものが上）とする。

### 3.4 `task next` で blocked タスクを除外する方法

Score Engine で `ScoreResult` に `isBlocked: boolean` フラグを追加し、`task next` ではこのフラグが `false` のタスクの中で最高スコアを選ぶ。

### 3.5 設定のデフォルト値

`config.yaml` が存在しない場合や一部のキーが未設定の場合は、コードに定義したデフォルト値を使用する。設定ファイルとのマージは `Object.assign` のディープマージで行う。

---

## 4. テスト設計

### 4.1 Score Engine の境界値テスト（必須）

`tests/unit/services/score.engine.test.ts` に以下を実装する：

```
スヌーズ中 → score=0
ブースト中 → score=999
blocked_by未完了あり → score=0, isBlocked=true
deadline: 残り0日（当日）→ +60
deadline: 残り1日 → +40
deadline: 残り3日 → +20
deadline: 残り7日 → +10
deadline: 残り8日 → +0
staleness: 1日 → +1
staleness: 30日 → +30（上限）
staleness: 31日 → +30（上限で打ち止め）
blocking: 1タスク → +15
blocking: 4タスク → +60（上限）
blocking: 5タスク → +60（上限で打ち止め）
context: ブランチ一致 → +20
context: ブランチ不一致 → +0
context: git=null → +0
```

### 4.2 JSON Storage Adapter のテスト（必須）

```
正常読み書き → 内容が一致すること
atomic書き込み → bak が作成されること
破損JSON → CorruptedDataError がスローされること
スキーマ不適合 → CorruptedDataError がスローされること
```

### 4.3 統合テスト（主要フロー）

```
task add → task list → task done の一連フロー
task focus start → task focus stop → time_spent に記録されること
task blocks → task next で対象外になること
```

---

## 5. 影響範囲の分析

初回実装のため既存コードへの影響はなし。  
新規作成するファイル一覧を以下に示す（`docs/repository-structure.md` で定義済みの構造に従う）。

```
新規作成ファイル（src/）:
  cli/index.ts
  cli/commands/task.command.ts
  cli/commands/priority.command.ts
  cli/commands/focus.command.ts
  cli/commands/dependency.command.ts
  cli/commands/config.command.ts
  cli/formatters/task.formatter.ts
  cli/formatters/score.formatter.ts
  services/task.service.ts
  services/score.engine.ts
  services/git-context.service.ts
  services/focus-timer.service.ts
  services/config.service.ts
  storage/json-storage.adapter.ts
  storage/yaml-config.adapter.ts
  models/task.model.ts
  models/config.model.ts
  models/score.model.ts
  models/errors.ts
  utils/atomic-write.ts
  utils/usage-logger.ts
  utils/duration-parser.ts

新規作成ファイル（tests/）:
  unit/services/score.engine.test.ts
  unit/services/task.service.test.ts
  unit/storage/json-storage.test.ts
  unit/utils/duration-parser.test.ts
  integration/task.integration.test.ts
  integration/focus.integration.test.ts
  helpers/builders.ts

新規作成ファイル（ルート）:
  package.json
  tsconfig.json
  vitest.config.ts
  .eslintrc.js
  .prettierrc
  .gitignore
  README.md
```
