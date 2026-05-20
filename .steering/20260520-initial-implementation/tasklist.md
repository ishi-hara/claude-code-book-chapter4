# タスクリスト（Task List）

**作業タイトル：** DevTask 初回実装（MVP）  
**作成日：** 2026-05-20  
**ステータス凡例：** `[ ]` 未着手 / `[x]` 完了

---

## Phase 1: 基盤構築

### 1-1. プロジェクト設定ファイル
- [ ] `package.json` 作成（name/bin/scripts/dependencies/devDependencies）
- [ ] `tsconfig.json` 作成（strict/target:ES2022/module:NodeNext）
- [ ] `vitest.config.ts` 作成（カバレッジ80%設定）
- [ ] `.eslintrc.js` 作成
- [ ] `.prettierrc` 作成
- [ ] `.gitignore` 作成

### 1-2. 型定義・zodスキーマ（`src/models/`）
- [ ] `src/models/errors.ts` — DevTaskError・TaskNotFoundError・CircularDependencyError・CorruptedDataError・InvalidDateFormatError・FocusAlreadyActiveError
- [ ] `src/models/task.model.ts` — TaskStatus/TaskPriority/FocusEndReason enum、FocusSession/Task/TasksFile インターフェース・zodスキーマ
- [ ] `src/models/config.model.ts` — ScoringConfig/OutputConfig/GitConfig/StorageConfig/AppConfig インターフェース・zodスキーマ・デフォルト値定数
- [ ] `src/models/score.model.ts` — SignalScore/ScoreBreakdown/ScoreResult インターフェース

### 1-3. ユーティリティ（`src/utils/`）
- [ ] `src/utils/atomic-write.ts` — writeFileAtomic（bak保存 + tmp書き込み + rename）
- [ ] `src/utils/usage-logger.ts` — logCommand（NDJSON追記、エラーは無視）
- [ ] `src/utils/duration-parser.ts` — parseDuration（1h/2h/1d/until YYYY-MM-DD 形式）

### 1-4. ストレージアダプタ（`src/storage/`）
- [ ] `src/storage/json-storage.adapter.ts` — read/write/exists/initialize（zodスキーマ検証・atomic書き込み）
- [ ] `src/storage/yaml-config.adapter.ts` — read/write（ファイルなし時は空オブジェクト返却）

---

## Phase 2: コアロジック

### 2-1. Config Service
- [ ] `src/services/config.service.ts` — loadConfig（YAMLアダプタ読み込み + デフォルト値マージ + NO_COLOR 対応 + chalk.level 設定）

### 2-2. Score Engine
- [ ] `src/services/score.engine.ts` — calculateScore（5シグナル算出・isBlocked フラグ付き ScoreResult 返却）
  - snoozed / boosted / blocked の特殊ケース処理
  - base_score（priority → 固定値）
  - deadline_score（残り日数の境界値判定）
  - blocking_score（未完了ブロックタスク数 × weight、上限適用）
  - staleness_score（updated_at からの経過日数 × weight、上限適用）
  - context_score（ブランチ一致判定）

### 2-3. Git Context Service
- [ ] `src/services/git-context.service.ts` — getCurrentBranch（execSync・例外 → null・detached HEAD → null）

### 2-4. Task Service
- [ ] `src/services/task.service.ts`
  - createTask（ID採番 + updated_at/created_at 付与）
  - getTask（TaskNotFoundError）
  - listTasks（フィルタ対応）
  - updateTask（updated_at 更新）
  - completeTask（status: done + updated_at 更新）
  - deleteTask
  - addDependency（DFS循環依存チェック・自己参照チェック）
  - removeDependency
  - setSnooze / setBoost
  - getActiveFocusSession（ended_at = null のセッション検索）
  - startFocus（既存アクティブセッションがあれば FocusAlreadyActiveError）
  - stopFocus（経過時間算出 + end_reason 設定）

### 2-5. Focus Timer Service
- [ ] `src/services/focus-timer.service.ts`
  - checkInterruptedSession（ended_at = null のセッション全タスク検索）
  - startFocus / stopFocus
  - recoverFocus（duration を手入力値で記録・end_reason: "recovered"）
  - skipRecovery（end_reason: "skipped"・duration: null）

---

## Phase 3: CLIコマンド実装

### 3-1. フォーマッタ（`src/cli/formatters/`）
- [ ] `src/cli/formatters/score.formatter.ts` — formatScoreBreakdown（--why 用の内訳テキスト生成）
- [ ] `src/cli/formatters/task.formatter.ts`
  - formatTaskList（スコア降順テーブル・[snz]/[bst]/[blk] バッジ）
  - formatTaskDetail（task show 用の詳細表示・フォーカスセッション履歴）
  - formatNextTask（task next 用・showWhy フラグで内訳切り替え）

### 3-2. コマンドハンドラ（`src/cli/commands/`）
- [ ] `src/cli/commands/task.command.ts`
  - `task add` — オプション解析 + createTask + 成功メッセージ
  - `task list` — listTasks + スコア算出 + formatTaskList
  - `task show [--why]` — getTask + calculateScore + formatTaskDetail
  - `task edit` — updateTask
  - `task done` — completeTask（フォーカス中なら自動 stopFocus）
  - `task delete` — ブロック中の場合 readline で確認
- [ ] `src/cli/commands/priority.command.ts`
  - `task next [--why]` — listTasks + スコア算出 + isBlocked=false でフィルタ + 最高スコア選択
  - `task context` — git未検出なら警告 stderr + 全タスク表示
  - `task boost <id>` / `task boost --clear <id>` — setBoost
  - `task snooze <id> <duration>` — parseDuration + setSnooze
- [ ] `src/cli/commands/focus.command.ts`
  - `task focus <id>` — FocusAlreadyActiveError なら readline 確認
  - `task focus stop` — stopFocus + 記録時間を表示
- [ ] `src/cli/commands/dependency.command.ts`
  - `task blocks <id> <target>` — addDependency（CircularDependencyError → stderr + exit 1）
  - `task unblocks <id> <target>` — removeDependency
- [ ] `src/cli/commands/config.command.ts`
  - `task setup` — readline で初回セットアップ対話
  - `task config [--edit]` — 設定表示（--edit は config.yaml をエディタで開く）
  - `task export [--output]` — tasks.json をコピーまたは指定パスへ書き出し
  - `task import <file>` — JSON読み込み + 上書きインポート

### 3-3. エントリーポイント
- [ ] `src/cli/index.ts`
  - loadConfig → chalk 設定 → JsonStorageAdapter 初期化 → checkInterruptedSession → Commander 登録 → parseAsync

---

## Phase 4: テスト実装

### 4-1. テストヘルパー
- [ ] `tests/helpers/builders.ts` — buildTask / buildConfig / buildFocusSession ビルダー関数

### 4-2. 単体テスト（必須）
- [ ] `tests/unit/services/score.engine.test.ts` — design.md §4.1 の全境界値テスト（15ケース以上）
- [ ] `tests/unit/storage/json-storage.test.ts` — design.md §4.2 の全テスト
- [ ] `tests/unit/utils/duration-parser.test.ts` — 全フォーマット + 不正入力
- [ ] `tests/unit/services/task.service.test.ts` — createTask/getTask/addDependency（循環依存含む）

### 4-3. 統合テスト
- [ ] `tests/integration/task.integration.test.ts` — add→list→done フロー
- [ ] `tests/integration/focus.integration.test.ts` — focus start→stop → time_spent 記録

---

## Phase 5: 品質チェック・仕上げ

- [ ] `pnpm build` が通ること（型エラー・バンドルエラーなし）
- [ ] `pnpm test` が通ること（カバレッジ 80% 以上）
- [ ] `pnpm lint` が通ること（ESLint エラーなし）
- [ ] `node dist/index.js --help` でヘルプが表示されること
- [ ] `node dist/index.js add --help` でサブコマンドのヘルプが表示されること
- [ ] `README.md` 作成（インストール手順・クイックスタート）
