# 要求内容（Requirements）

**作業タイトル：** DevTask 初回実装（MVP）  
**ステアリングディレクトリ：** `.steering/20260520-initial-implementation/`  
**作成日：** 2026-05-20  
**対応ドキュメント：** `docs/product-requirements.md` v1.1

---

## 1. 実装スコープ

### 対象機能（MVP v1.0）

| # | 機能 | 概要 |
|---|---|---|
| 1 | プロジェクトセットアップ | TypeScript + Node.js + pnpm 環境構築・設定ファイル一式 |
| 2 | タスクCRUD | add / list / show / edit / done / delete |
| 3 | Score Engine | 5シグナル（base/deadline/blocking/staleness/context）によるスコア自動算出 |
| 4 | task next | 最優先タスクの表示（`--why` オプション含む） |
| 5 | Gitブランチ連携 | カレントブランチ自動検出・context_score の反映 |
| 6 | 依存関係管理 | blocks / unblocks コマンド・循環依存検出 |
| 7 | スヌーズ・ブースト | snooze / boost / boost --clear コマンド |
| 8 | フォーカスモード | focus start / stop・異常終了リカバリ |
| 9 | ローカルストレージ | JSON atomic書き込み・バックアップ・スキーマ検証 |
| 10 | Config | config.yaml の読み込み・スコア重みのカスタマイズ |
| 11 | エラーハンドリング | カスタムエラークラス・適切な exit code |
| 12 | データ管理 | export / import コマンド |

### 対象外（今回の実装スコープ外）

- GitHub Issues 連携
- チーム共有機能
- ML/AI による重み自動学習
- ネイティブ Windows 対応（WSL2 は対象）
- Homebrew 配布（npm + バイナリのみ）

---

## 2. 今回の実装で達成する受け入れ条件

### AC-01: プロジェクトセットアップ

- `pnpm install` でエラーなく依存が解決できること
- `pnpm build` で型エラー・バンドルエラーなくビルドできること
- `pnpm test` でテストが実行できること（初期は0件でも可）
- `pnpm lint` が通ること

### AC-02: タスクCRUD

- `task add "タイトル"` でタスクが作成され、IDが表示されること
- `task add` に `--due`, `--priority`, `--branch` オプションが指定できること
- `--branch` 未指定時はカレントブランチを自動紐付けすること（`auto_detect_branch: true` のとき）
- `task list` で未完了タスクがスコア降順で一覧表示されること
- `task show <id>` でタスク詳細（スコア・作業時間・フォーカスセッション履歴）が表示されること
- `task edit <id>` でタイトル・期限・優先度・ブランチを変更できること
- `task done <id>` でステータスが `done` になること
- `task delete <id>` でタスクが削除されること（他タスクをブロック中の場合は確認プロンプトを表示）

### AC-03: Score Engine

- 5シグナルのスコアが正しく算出されること
- スヌーズ中タスクのスコアが強制的に `0` になること
- ブーストタスクのスコアが強制的に `999` になること
- `blocked_by` に未完了タスクがある場合スコアが `0` になり `task next` の対象外になること
- 各シグナルの上限値が正しく適用されること（staleness: 30、blocking: 60）

### AC-04: task next

- `task next` でスコア最上位の未完了・非ブロックタスクが1件表示されること
- `task next --why` でスコア内訳が表示されること
- `task show <id> --why` でも同様の内訳が表示されること

### AC-05: Gitブランチ連携

- `task context` でカレントブランチに紐づくタスクのみ表示されること
- gitリポジトリ外では警告を表示して全タスクを表示すること
- gitが未インストールの場合 context_score = 0 として動作継続すること

### AC-06: 依存関係管理

- `task blocks <id> <target>` でブロック関係が設定されること
- `task unblocks <id> <target>` でブロック関係が解除されること
- 循環依存を検出してエラーを返すこと
- 自己参照（`task blocks 1 1`）をエラーで返すこと

### AC-07: スヌーズ・ブースト

- `task snooze <id> <duration>` で指定期間スヌーズされること（`1h`, `2h`, `1d`, `until YYYY-MM-DD` 形式）
- スヌーズ期限が過ぎると自動的に解除されること（次回起動時）
- `task boost <id>` でブーストが有効になること
- `task boost --clear <id>` でブーストが解除されること
- `task list` でスヌーズ中・ブースト中タスクが `[snz]` / `[bst]` で識別表示されること

### AC-08: フォーカスモード

- `task focus <id>` で作業開始が記録されること
- `task focus stop` で経過時間がタスクに記録されること
- `task done <id>` 実行時にフォーカス中なら自動停止して記録されること
- 同時に複数タスクのフォーカスを開始しようとした場合、警告と確認を表示すること
- プロセス異常終了後の次回起動時に、未記録セッションのリカバリプロンプトを表示すること

### AC-09: ストレージ

- `tasks.json` へのatomic書き込みが行われること（tmp → rename）
- 書き込み前に `tasks.json.bak` が作成されること
- `tasks.json` が破損している場合、復元の確認プロンプトを表示すること
- 起動時に zodスキーマ検証が行われること

### AC-10: Config

- `~/.devtask/config.yaml` が存在しない場合はデフォルト設定で動作すること
- `config.yaml` のスコア重みを変更するとスコア算出に反映されること
- `NO_COLOR` 環境変数でカラー出力が無効化されること

### AC-11: エラーハンドリング

- 存在しないタスクIDの操作で `Error: Task #X not found.` が stderr に出力されること
- エラー時は exit code 1 で終了すること
- 正常終了は exit code 0 であること

### AC-12: データ管理

- `task export` で `tasks.json` の内容をファイルにエクスポートできること
- `task import <file>` で JSON ファイルからタスクをインポートできること

---

## 3. 制約事項

- TypeScript 5.x + Node.js 20.x LTS で実装すること
- 外部ライブラリは `docs/architecture.md` で定義した4ライブラリ（commander / chalk / js-yaml / zod）に限定すること
- 単体テストカバレッジは80%以上を目標とすること（Score Engine の境界値テストは必須）
- `docs/development-guidelines.md` のコーディング規約・命名規則に従うこと
- 外部サービスへの通信を一切行わないこと

---

## 4. 完了条件

以下がすべて満たされた状態を「完了」とする：

1. 上記AC-01〜AC-12がすべて満たされていること
2. `pnpm build` / `pnpm test` / `pnpm lint` がすべてパスすること
3. `node dist/index.js --help` でヘルプが表示されること
4. Score Engineの全境界値テストがパスすること
