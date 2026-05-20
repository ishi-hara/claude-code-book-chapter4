# 開発ガイドライン（Development Guidelines）

**プロダクト名：** DevTask  
**バージョン：** 1.0  
**作成日：** 2026-05-20  
**ステータス：** Draft

---

## 1. コーディング規約

### 1.1 TypeScript 基本方針

**厳格な型チェックを維持する**

```typescript
// tsconfig.json の必須設定
{
  "strict": true,           // strict モードを必ず有効化
  "noImplicitAny": true,    // any の暗黙的な使用を禁止
  "noUnusedLocals": true,   // 未使用変数はエラー
  "noUnusedParameters": true
}
```

**`any` 型の使用禁止**

```typescript
// NG: any を使わない
function parse(data: any): any { ... }

// OK: 型を明示する
function parse(data: unknown): TasksFile {
  return TasksFileSchema.parse(data);  // zod で実行時検証
}
```

**パブリック関数は戻り値型を明示する**

```typescript
// NG: 戻り値型の省略
export function calculateScore(task: Task, branch: string | null) {
  ...
}

// OK: 戻り値型を明示
export function calculateScore(task: Task, branch: string | null): ScoreResult {
  ...
}
```

### 1.2 関数設計

**単一責任の原則**

- 1関数は1つのことだけを行う
- 関数の長さは目安として50行以内。超える場合はサブ関数への分割を検討する

**純粋関数を優先する（サービス層）**

```typescript
// OK: 副作用なし・引数のみに依存
export function calculateScore(task: Task, config: ScoringConfig, branch: string | null): ScoreResult {
  // ...
}

// NG: サービス層でグローバル状態や直接I/Oを参照しない
export function calculateScore(task: Task): ScoreResult {
  const config = fs.readFileSync('~/.devtask/config.yaml'); // NG: 直接I/O
  // ...
}
```

**マジックナンバー・マジック文字列の禁止**

```typescript
// NG
if (daysDiff <= 3) score += 20;

// OK: 意味を持つ定数に切り出す
const DEADLINE_3_DAYS_SCORE = 20;
const DEADLINE_3_DAYS_THRESHOLD = 3;
if (daysDiff <= DEADLINE_3_DAYS_THRESHOLD) score += DEADLINE_3_DAYS_SCORE;
```

### 1.3 エラーハンドリング

**CLIレイヤーでのエラー処理パターン**

```typescript
// コマンドハンドラでのパターン
async function handleTaskAdd(title: string, options: AddOptions): Promise<void> {
  try {
    const task = taskService.createTask({ title, ...options });
    console.log(chalk.green(`✓ Created: #${task.id} "${task.title}"`));
  } catch (error) {
    if (error instanceof DevTaskError) {
      console.error(`Error: ${error.message}`);
    } else {
      console.error('Error: 予期せぬエラーが発生しました');
      if (process.env.DEBUG) console.error(error);
    }
    process.exit(1);
  }
}
```

**カスタムエラークラス**

```typescript
// src/models/errors.ts（エラー定義を一元管理）
export class DevTaskError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DevTaskError';
  }
}

export class TaskNotFoundError extends DevTaskError {
  constructor(id: number) {
    super(`Task #${id} not found.`);
  }
}

export class CircularDependencyError extends DevTaskError {
  constructor(chain: string) {
    super(`Circular dependency detected. ${chain}`);
  }
}

export class CorruptedDataError extends DevTaskError {
  constructor(filePath: string) {
    super(`${filePath} is corrupted.`);
  }
}
```

**エラーは握りつぶさない**

```typescript
// NG: エラーを無視する
try {
  doSomething();
} catch (_) {}

// OK: 少なくともログに残すか、上位に再スローする
try {
  doSomething();
} catch (error) {
  throw new DevTaskError(`処理に失敗しました: ${error}`);
}
```

### 1.4 I/O の同期・非同期

CLIツールとして単一ユーザー・単一プロセス前提のため、**ファイルI/Oは同期API（`fs.readFileSync` / `fs.writeFileSync`）を使用する**。

```typescript
// OK: 同期I/O（CLIでは可読性・シンプルさが優先）
const raw = fs.readFileSync(tasksFilePath, 'utf8');

// NG: 非同期I/Oを使わない（CLIでは不要な複雑さを生む）
const raw = await fs.promises.readFile(tasksFilePath, 'utf8');
```

### 1.5 import の順序

ESLintの `import/order` ルールに従い、以下の順序でインポートを記述する。各グループは空行で区切る。

```typescript
// 1. Node.js 組み込みモジュール
import fs from 'fs';
import path from 'path';
import os from 'os';

// 2. 外部パッケージ
import { Command } from 'commander';
import chalk from 'chalk';
import { z } from 'zod';

// 3. 内部モジュール（相対パス）
import { TaskService } from '../services/task.service.js';
import { TaskSchema } from '../models/task.model.js';
```

---

## 2. 命名規則

### 2.1 TypeScript 識別子

| 種別 | 規則 | 例 |
|---|---|---|
| 変数・パラメータ | camelCase | `taskId`, `currentBranch`, `scoreResult` |
| 定数（module-level） | UPPER_SNAKE_CASE | `DEFAULT_PRIORITY`, `MAX_STALENESS_SCORE` |
| 関数・メソッド | camelCase（動詞始まり） | `calculateScore()`, `createTask()`, `getCurrentBranch()` |
| クラス・型・インターフェース | PascalCase | `TaskService`, `ScoreResult`, `AppConfig` |
| enum（型名） | PascalCase | `TaskStatus`, `TaskPriority` |
| enum（値） | UPPER_SNAKE_CASE | `TaskStatus.IN_PROGRESS`, `TaskPriority.HIGH` |
| zodスキーマ | PascalCase + `Schema` サフィックス | `TaskSchema`, `TasksFileSchema` |

### 2.2 関数名の動詞規約

| 動詞 | 使用場面 | 例 |
|---|---|---|
| `create` | リソースの新規作成 | `createTask()` |
| `get` | 単一リソースの取得 | `getTask(id)` |
| `list` / `getAll` | 複数リソースの取得 | `listTasks()` |
| `update` | リソースの更新 | `updateTask(id, dto)` |
| `delete` | リソースの削除 | `deleteTask(id)` |
| `calculate` | 値の算出 | `calculateScore()` |
| `format` | 表示用文字列への変換 | `formatTaskList()` |
| `validate` | バリデーション | `validateDateFormat()` |
| `is` / `has` / `can` | 真偽値を返す | `isOverdue()`, `hasBlockers()` |
| `build` | オブジェクトの組み立て | `buildScoreBreakdown()` |

### 2.3 ファイル命名

`docs/repository-structure.md` のセクション4に定義済み。要点を再掲：

- すべてケバブケース（kebab-case）
- サフィックスで役割を識別（`.service.ts`, `.command.ts`, `.model.ts` など）

### 2.4 テストの記述名

**`describe` ブロック：** 対象のクラス名・関数名を記述する  
**`it` ブロック：** 「〜の場合、〜になること」という形式で記述する（日本語可）

```typescript
describe('ScoreEngine', () => {
  describe('calculateScore', () => {
    it('スヌーズ中のタスクはスコアが0になること', () => { ... });
    it('ブースト中のタスクはスコアが999になること', () => { ... });
    it('blocked_byに未完了タスクがある場合はスコアが0になること', () => { ... });
    it('期限まで3日の場合はdeadline_scoreが20加算されること', () => { ... });
  });
});
```

---

## 3. スタイリング規約

### 3.1 Prettier 設定（`.prettierrc`）

```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false,
  "arrowParens": "always"
}
```

### 3.2 ESLint 主要ルール（`.eslintrc.js`）

```javascript
module.exports = {
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended-type-checked',
    'prettier',
  ],
  rules: {
    // 型安全
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': ['error', {
      allowExpressions: true,
    }],

    // コード品質
    'no-console': ['error', { allow: [] }],  // console.log は使用禁止（chalk経由のstdout/stderrを使う）
    'no-magic-numbers': ['warn', { ignore: [0, 1, -1] }],

    // インポート
    'import/order': ['error', {
      groups: ['builtin', 'external', 'internal'],
      'newlines-between': 'always',
    }],
    'import/no-restricted-paths': ['error', {
      zones: [
        // services/ が cli/ を参照することを禁止
        { target: './src/services', from: './src/cli' },
        // storage/ が services/ を参照することを禁止
        { target: './src/storage', from: './src/services' },
        { target: './src/storage', from: './src/cli' },
      ],
    }],
  },
};
```

### 3.3 CLI出力規約

**出力先の使い分け：**

| 内容 | 出力先 | 実装 |
|---|---|---|
| コマンドの正常結果 | stdout | `console.log()` または `process.stdout.write()` |
| エラーメッセージ | stderr | `console.error()` または `process.stderr.write()` |
| 警告メッセージ | stderr | `console.error()` |

**`console.log` の直接使用禁止：**  
ESLintで `no-console` を設定し、出力はすべてフォーマッタ経由で行う。フォーマッタ内では `process.stdout.write()` を使用する。

---

## 4. テスト規約

### 4.1 テストの基本構造（AAA パターン）

すべてのテストケースは **Arrange（準備）→ Act（実行）→ Assert（検証）** の3フェーズで記述する。

```typescript
it('期限まで1日の場合はdeadline_scoreが40加算されること', () => {
  // Arrange（テストデータと依存の準備）
  const today = new Date('2026-05-20');
  const task = buildTask({ due_date: '2026-05-21', priority: 'low' });
  const config = buildDefaultConfig();

  // Act（テスト対象の実行）
  const result = calculateScore(task, config, null, today);

  // Assert（結果の検証）
  expect(result.breakdown.deadline).toBe(40);
});
```

### 4.2 テストデータのビルダー

テストデータは **ビルダー関数** を使って最小限のフィールドのみ指定できるようにする。デフォルト値で有効なオブジェクトが生成される。

```typescript
// tests/helpers/builders.ts
export function buildTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'テストタスク',
    description: null,
    status: 'todo',
    priority: 'medium',
    due_date: null,
    branch: null,
    blocks: [],
    blocked_by: [],
    created_at: '2026-05-20T00:00:00Z',
    updated_at: '2026-05-20T00:00:00Z',
    snoozed_until: null,
    boosted: false,
    focus_sessions: [],
    time_spent: 0,
    ...overrides,
  };
}
```

### 4.3 モック規約

**ファイルシステムはモックする（単体テスト）**

```typescript
// Vitestのモック機能を使う
import { vi } from 'vitest';
import fs from 'fs';

vi.mock('fs');

beforeEach(() => {
  vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify({
    schema_version: 1,
    tasks: [],
  }));
});
```

**Gitコマンドはモックする（単体テスト）**

```typescript
import { execSync } from 'child_process';

vi.mock('child_process');
vi.mocked(execSync).mockReturnValue('feat/auth\n');
```

### 4.4 統合テストのセットアップ

統合テストでは実際のファイルシステムを使い、テンポラリディレクトリ内で完結させる。

```typescript
import os from 'os';
import path from 'path';
import fs from 'fs';

let testDir: string;

beforeEach(() => {
  // テンポラリディレクトリを作成
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-test-'));
  process.env['DEVTASK_DIR'] = testDir;  // ストレージパスをオーバーライド
});

afterEach(() => {
  // テスト後にクリーンアップ
  fs.rmSync(testDir, { recursive: true, force: true });
  delete process.env['DEVTASK_DIR'];
});
```

### 4.5 テストのアンチパターン

| アンチパターン | 理由 | 対策 |
|---|---|---|
| テスト間で状態を共有する | テストの実行順序依存が生まれる | `beforeEach` で必ず初期化する |
| 実際の `~/.devtask/` を読み書きする | 開発者のデータを破壊しうる | テンポラリディレクトリまたはモックを使う |
| テストのためだけのコードを本番コードに混入する | コードが汚染される | 依存性注入（DI）でモック可能な設計にする |
| 複数の振る舞いを1テストで検証する | 失敗箇所が特定しづらくなる | 1テスト1アサーションを基本とする |

---

## 5. Git 規約

### 5.1 ブランチ命名規則

```
[type]/[issue-number]-[短い説明（英語・kebab-case）]
```

| type | 用途 | 例 |
|---|---|---|
| `feat` | 新機能追加 | `feat/12-add-boost-command` |
| `fix` | バグ修正 | `fix/34-snooze-expiry-not-cleared` |
| `refactor` | リファクタリング | `refactor/56-extract-score-engine` |
| `test` | テスト追加・修正 | `test/78-score-engine-boundary` |
| `docs` | ドキュメント変更 | `docs/add-glossary` |
| `chore` | ビルド・設定変更 | `chore/update-dependencies` |

**規則：**
- `main` ブランチへの直接 push は禁止（PR経由のみ）
- 1ブランチ = 1つのIssueまたは変更単位

### 5.2 コミットメッセージ規約

**Conventional Commits** に従う。

```
<type>(<scope>): <subject>

[body（任意）]

[footer（任意）]
```

**type一覧：**

| type | 用途 |
|---|---|
| `feat` | 新機能追加 |
| `fix` | バグ修正 |
| `refactor` | 動作を変えないコード改善 |
| `test` | テストの追加・修正 |
| `docs` | ドキュメントのみの変更 |
| `chore` | ビルド・依存・設定の変更 |
| `perf` | パフォーマンス改善 |
| `style` | フォーマットのみの変更（機能に影響しない） |

**scope（省略可）：** 変更対象のコンポーネント名（`score-engine`, `task-service`, `storage` など）

**コミットメッセージの例：**

```
feat(score-engine): add context_score based on current git branch

Adds +20 bonus to tasks whose branch field matches the current
git branch. Falls back to 0 when git is not available.

Closes #15
```

```
fix(storage): prevent data loss on concurrent write

Use tmp file + rename pattern to make writes atomic.
```

**規則：**
- `subject` は英語・小文字始まり・命令形（"add" / "fix" / "remove"）
- 50文字以内を目安とする
- 末尾にピリオドをつけない
- `body` は日本語可

### 5.3 PRプロセス

**PR作成時の必須事項：**

1. PRタイトルはコミットメッセージのサブジェクトと同形式（Conventional Commits）
2. PR本文には以下を記載する：
   - **変更内容の概要**（日本語可）
   - **関連Issue番号**（`Closes #XX`）
   - **テスト方法**（手動テスト手順または自動テストの確認方法）
3. CI（型検査・テスト・Lint）がすべてパスしていること

**マージ方針：**
- `Squash and merge` を使用する（mainブランチのコミット履歴をきれいに保つ）
- マージ後はブランチを削除する

### 5.4 バージョニング

**Changesets** を使ったセマンティックバージョニング（SemVer）に従う。

| 変更種別 | バージョン変更 | 例 |
|---|---|---|
| バグ修正 | patch (`0.0.x`) | `0.1.0` → `0.1.1` |
| 後方互換性のある新機能 | minor (`0.x.0`) | `0.1.0` → `0.2.0` |
| 後方非互換の変更 | major (`x.0.0`) | `0.x.0` → `1.0.0` |

**PR作成時に changeset ファイルを追加する：**

```bash
pnpm changeset        # インタラクティブにchangesetを作成
```

---

## 6. CI/CDパイプライン

### 6.1 PR時のCI（`ci.yml`）

すべてのPRで以下をすべてパスすること：

```
1. pnpm install          # 依存インストール
2. pnpm build            # tsc型検査 + esbuildバンドル
3. pnpm lint             # ESLint
4. pnpm test:cov         # テスト + カバレッジ（80%以上でパス）
5. pnpm audit            # 脆弱性チェック
```

### 6.2 mainマージ時のリリース（`release.yml`）

```
1. changeset バージョン確認
2. npm publish（npmレジストリへ公開）
3. pkg でバイナリビルド（macOS/Linux/Windows）
4. GitHub Release 作成（バイナリ添付・CHANGELOG自動生成）
```

---

## 7. 開発環境セットアップ

### 7.1 初回セットアップ

```bash
# 1. リポジトリをクローン
git clone https://github.com/your-org/devtask.git
cd devtask

# 2. pnpm のインストール（未インストールの場合）
npm install -g pnpm

# 3. 依存パッケージのインストール
pnpm install

# 4. ビルド確認
pnpm build

# 5. テスト実行
pnpm test
```

### 7.2 開発中のコマンド

```bash
pnpm build          # ビルド（型検査 + バンドル）
pnpm test           # テスト実行
pnpm test:cov       # テスト + カバレッジ表示
pnpm lint           # ESLint 実行
pnpm format         # Prettier フォーマット
```

### 7.3 ローカルでのCLIテスト

```bash
# ビルド後、直接実行
node dist/index.js add "テストタスク" --priority high

# または npm link でグローバルコマンドとして登録
pnpm link --global
task add "テストタスク"
```
