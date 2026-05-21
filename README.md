# DevTask

開発者のための文脈対応型CLIタスク管理ツール。  
Gitブランチ・期限・依存関係・放置日数から優先度スコアを自動算出し、**今やるべきタスク**を即座に提示します。

## インストール

```bash
# npm からインストール（Node.js 20+ 必須）
npm install -g devtask

# または pnpm
pnpm add -g devtask
```

## クイックスタート

```bash
# 初回セットアップ
task setup

# タスクを追加
task add "JWTバグ修正" --priority high --due 2026-05-25

# 今やるべきタスクを確認
task next

# なぜそのタスクが最優先か確認
task next --why

# 作業開始
task focus 1

# 完了
task done 1
```

## コマンド一覧

### タスク管理

```bash
task add <title> [--priority high|medium|low] [--due YYYY-MM-DD] [--branch <name>]
task list [--status todo|in_progress|done]
task show <id> [--why]
task edit <id> [--title <t>] [--priority <p>] [--due <d>] [--branch <b>]
task done <id>
task delete <id>
```

### 優先度管理

```bash
task next [--why]        # 最優先タスクを表示
task context             # 現在のブランチのタスクを表示
task boost <id>          # タスクを最優先化（score=999）
task boost --clear <id>  # ブースト解除
task snooze <id> 1h      # 1時間スヌーズ（1h/2h/1d/until YYYY-MM-DD）
```

### フォーカスモード

```bash
task focus <id>     # 作業開始（タイマー起動）
task focus stop     # 作業終了（時間記録）
```

### 依存関係

```bash
task blocks <id> <target>    # id が target をブロック
task unblocks <id> <target>  # ブロック解除
```

### データ管理

```bash
task export [--output <file>]  # エクスポート
task import <file>             # インポート（上書き）
task config                    # 現在の設定を表示
```

## 優先度スコアの仕組み

```
score = base_score + deadline_score + blocking_score + staleness_score + context_score
```

| シグナル | 内容 |
|---|---|
| base_score | high=50 / medium=30 / low=10 |
| deadline_score | 期限超過+60 / 1日前+40 / 3日前+20 / 7日前+10 |
| blocking_score | ブロック中タスク数×15（上限60） |
| staleness_score | 放置日数×1（上限30） |
| context_score | カレントブランチ一致+20 |

スヌーズ中・ブロックされているタスクはスコア=0。ブースト中はスコア=999。

## 設定カスタマイズ

`~/.devtask/config.yaml` でスコア重みを変更できます：

```yaml
scoring:
  base:
    high: 50
    medium: 30
    low: 10
  deadline:
    days_7: 10
    days_3: 20
    days_1: 40
    overdue: 60
  blocking_per_task: 15
  blocking_max: 60
  staleness_per_day: 1
  staleness_max: 30
  context_branch_match: 20
git:
  auto_detect_branch: true
output:
  color: true
```

`NO_COLOR` 環境変数でカラー出力を無効化できます。

## データ保存場所

`~/.devtask/tasks.json`（`DEVTASK_DIR` 環境変数で変更可能）

## 開発

```bash
pnpm install
pnpm build       # ビルド
pnpm test        # テスト
pnpm test:cov    # カバレッジ計測
pnpm lint        # Lint
```
