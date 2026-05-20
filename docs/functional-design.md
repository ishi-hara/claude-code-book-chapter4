# 機能設計書（Functional Design Document）

**プロダクト名：** DevTask  
**バージョン：** 1.0  
**作成日：** 2026-05-20  
**ステータス：** Draft

---

## 1. システム構成図

DevTaskはシングルバイナリのCLIツールとして動作する。すべての処理はローカルで完結し、外部通信は行わない。

```mermaid
graph TB
    subgraph Input["入力層"]
        CLI[CLI Entry Point<br/>task コマンド]
    end

    subgraph Parsing["解析層"]
        AP[Argument Parser]
        CR[Command Router]
    end

    subgraph Handlers["コマンドハンドラ層"]
        TH[Task Handler<br/>add/list/show/edit/done/delete]
        PH[Priority Handler<br/>next/context/boost/snooze]
        FH[Focus Handler<br/>focus start/stop]
        DH[Dependency Handler<br/>blocks/unblocks]
        CH[Config Handler<br/>setup/config/export/import]
    end

    subgraph Services["サービス層"]
        TS[Task Service]
        SE[Score Engine]
        GC[Git Context Service]
        FT[Focus Timer Service]
        CS[Config Service]
    end

    subgraph Storage["ストレージ層"]
        JSA[JSON Storage Adapter]
        YSA[YAML Config Adapter]
        UL[Usage Logger]
    end

    subgraph Files["ファイル"]
        TF[(~/.devtask/tasks.json)]
        BF[(~/.devtask/tasks.json.bak)]
        CF[(~/.devtask/config.yaml)]
        LF[(~/.devtask/usage.log)]
    end

    CLI --> AP --> CR
    CR --> TH & PH & FH & DH & CH
    TH & PH & DH --> TS
    PH --> SE
    TH & PH --> GC
    FH --> FT
    FT --> TS
    CH --> CS
    TS --> JSA
    CS --> YSA
    TS --> UL
    JSA --> TF
    JSA --> BF
    YSA --> CF
    UL --> LF
```

---

## 2. コンポーネント設計

### 2.1 コンポーネント責務一覧

| コンポーネント | 責務 | 依存先 |
|---|---|---|
| Argument Parser | コマンドライン引数の解析・バリデーション | - |
| Command Router | サブコマンドに応じたハンドラへのルーティング | Argument Parser |
| Task Handler | タスクCRUD操作のオーケストレーション | Task Service, Git Context Service |
| Priority Handler | 優先度スコア計算・next/context/boost/snooze操作 | Task Service, Score Engine, Git Context Service |
| Focus Handler | フォーカスセッションの開始・停止・リカバリ | Focus Timer Service |
| Dependency Handler | タスク間依存関係の追加・解除・循環検出 | Task Service |
| Config Handler | 設定確認・更新・データ入出力 | Config Service, Task Service |
| Task Service | タスクのCRUD・永続化・ビジネスルール適用 | JSON Storage Adapter, Usage Logger |
| Score Engine | 優先度スコアの算出・シグナル内訳の生成 | Config Service |
| Git Context Service | カレントブランチ取得・git環境の検出 | - |
| Focus Timer Service | セッション開始/停止・中断リカバリ | Task Service |
| Config Service | config.yamlの読み書き・スキーマ検証 | YAML Config Adapter |
| JSON Storage Adapter | tasks.jsonのatomic読み書き・スキーマ検証 | - |
| YAML Config Adapter | config.yamlの読み書き | - |
| Usage Logger | 利用統計のローカルログ記録 | - |

### 2.2 Score Engine 詳細設計

Score Engine はConfig Serviceから重みを読み込み、以下の順序でスコアを算出する。

```mermaid
flowchart TD
    A[タスク受け取り] --> B{snoozed_until\n> 現在時刻?}
    B -- Yes --> Z1[score = 0\nreason: snoozed]
    B -- No --> C{boosted = true?}
    C -- Yes --> Z2[score = 999\nreason: boosted]
    C -- No --> D{blocked_byに\n未完了タスクあり?}
    D -- Yes --> Z3[score = 0\nnext対象外\nreason: blocked]
    D -- No --> E[base_score算出\nhigh=50 / medium=30 / low=10]
    E --> F{due_date\nあり?}
    F -- No --> F2[deadline_score = 0]
    F -- Yes --> F1{期限まで\n何日?}
    F1 -- 1日以内 --> G1[+40]
    F1 -- 3日以内 --> G2[+20]
    F1 -- 7日以内 --> G3[+10]
    F1 -- 超過 --> G4[+60]
    G1 & G2 & G3 & G4 & F2 --> H[blocking_score算出\n未完了ブロック中タスク数×15\n上限60]
    H --> I[staleness_score算出\n最終更新からの日数×1\n上限30]
    I --> J[context_score算出\nカレントブランチ一致で+20\ngit未検出は0]
    J --> K[score = 合計値]
    K --> L[ScoreBreakdown生成\n各シグナルの値と理由を保持]
```

### 2.3 Focus Timer Service 詳細設計

```mermaid
stateDiagram-v2
    [*] --> Idle: 起動時

    Idle --> Active: task focus &lt;id&gt;\n開始時刻をtasks.jsonに記録

    Active --> Stopped: task focus stop\nまたは task done &lt;id&gt;\n終了時刻・所要時間を記録

    Active --> Interrupted: プロセス強制終了\nターミナルクローズ\n(started_at のみ記録された状態)

    Stopped --> Idle: 正常完了

    Interrupted --> Recovery: 次回DevTask起動時\nstarted_atのみ存在するセッションを検出

    Recovery --> Idle: ユーザーが時間を手入力\nまたはスキップ（セッション破棄）
```

**FocusSessionオブジェクト構造：**

```
FocusSession {
  started_at:  datetime  (開始時刻, 常に記録)
  ended_at:    datetime  (終了時刻, 正常終了時のみ)
  duration:    number    (所要時間[分], 正常終了時のみ)
  end_reason:  enum      ("completed" | "stopped" | "recovered" | "skipped")
}
```

### 2.4 Dependency Handler 詳細設計

`task blocks <id> <target-id>` 実行時に循環依存を検出するため、DFS（深さ優先探索）を用いる。

```mermaid
flowchart TD
    A[task blocks A B 実行] --> B{A == B?}
    B -- Yes --> ERR1[Error: 自己参照]
    B -- No --> C[BのブロックチェーンをDFSで探索]
    C --> D{チェーン中にAが存在?}
    D -- Yes --> ERR2[Error: 循環依存を検出\nA → ... → B → A になる]
    D -- No --> E[A.blocks に B を追加\nB.blocked_by に A を追加]
    E --> F[保存]
```

---

## 3. データモデル定義

### 3.1 ER図

```mermaid
erDiagram
    TASK {
        number id PK "自動採番連番"
        string title "最大200文字"
        string description "Markdown可"
        enum status "todo|in_progress|done"
        enum priority "high|medium|low"
        date due_date "YYYY-MM-DD, nullable"
        string branch "Gitブランチ名, nullable"
        datetime created_at "ISO 8601"
        datetime updated_at "ISO 8601"
        datetime snoozed_until "nullable"
        boolean boosted "default: false"
        number time_spent "累計分, focus_sessionsから集計"
    }

    TASK_DEPENDENCY {
        number from_task_id FK "blocksする側"
        number to_task_id FK "blocksされる側"
    }

    FOCUS_SESSION {
        datetime started_at "開始時刻"
        datetime ended_at "終了時刻, nullable"
        number duration "所要時間[分], nullable"
        enum end_reason "completed|stopped|recovered|skipped"
    }

    TASK ||--o{ TASK_DEPENDENCY : "blocks (from側)"
    TASK ||--o{ TASK_DEPENDENCY : "blocked_by (to側)"
    TASK ||--o{ FOCUS_SESSION : "has"
```

### 3.2 tasks.json スキーマ

```json
{
  "schema_version": 1,
  "tasks": [
    {
      "id": 42,
      "title": "JWTトークンの有効期限バグ修正",
      "description": "## 概要\n`/api/refresh` エンドポイントで...",
      "status": "todo",
      "priority": "high",
      "due_date": "2026-05-22",
      "branch": "feat/auth",
      "blocks": [43],
      "blocked_by": [],
      "created_at": "2026-05-15T09:00:00Z",
      "updated_at": "2026-05-16T14:30:00Z",
      "snoozed_until": null,
      "boosted": false,
      "focus_sessions": [
        {
          "started_at": "2026-05-16T10:00:00Z",
          "ended_at": "2026-05-16T11:30:00Z",
          "duration": 90,
          "end_reason": "completed"
        }
      ],
      "time_spent": 90
    }
  ]
}
```

### 3.3 config.yaml スキーマ

```yaml
schema_version: 1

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
  date_format: "YYYY-MM-DD"

storage:
  tasks_file: "~/.devtask/tasks.json"
  usage_log: "~/.devtask/usage.log"
```

---

## 4. ユースケース図

```mermaid
graph LR
    Dev["👤 開発者"]

    subgraph UC_CRUD["タスク管理"]
        UC1[タスク作成]
        UC2[タスク一覧確認]
        UC3[タスク詳細確認]
        UC4[タスク編集]
        UC5[タスク完了]
        UC6[タスク削除]
    end

    subgraph UC_PRIORITY["優先度管理"]
        UC7[次のタスク取得]
        UC8[スコア根拠確認]
        UC9[コンテキスト確認]
        UC10[タスクブースト]
        UC11[タスクスヌーズ]
    end

    subgraph UC_FOCUS["フォーカス"]
        UC12[作業開始]
        UC13[作業終了]
        UC14[作業時間確認]
    end

    subgraph UC_DEP["依存関係"]
        UC15[依存関係追加]
        UC16[依存関係解除]
    end

    subgraph UC_CONFIG["設定"]
        UC17[初回セットアップ]
        UC18[設定変更]
        UC19[データエクスポート]
        UC20[データインポート]
    end

    Dev --> UC1 & UC2 & UC3 & UC4 & UC5 & UC6
    Dev --> UC7 & UC8 & UC9 & UC10 & UC11
    Dev --> UC12 & UC13 & UC14
    Dev --> UC15 & UC16
    Dev --> UC17 & UC18 & UC19 & UC20
```

---

## 5. コマンドフロー図（画面遷移）

CLIにおける「画面遷移」はコマンド実行と出力の遷移に相当する。主要フローを示す。

### 5.1 タスク作成フロー

```mermaid
sequenceDiagram
    actor Dev as 開発者
    participant CLI as CLI
    participant GC as Git Context Service
    participant TS as Task Service

    Dev->>CLI: task add "バグ修正" --priority high --due 2026-05-22
    CLI->>GC: getCurrentBranch()
    alt gitリポジトリ内
        GC-->>CLI: "feat/auth"
        CLI->>TS: createTask({title, priority, due_date, branch: "feat/auth"})
    else gitリポジトリ外
        GC-->>CLI: null
        CLI->>TS: createTask({title, priority, due_date, branch: null})
    end
    TS-->>CLI: Task { id: 42, ... }
    CLI-->>Dev: ✓ Created: #42 "バグ修正"
```

### 5.2 task next フロー

```mermaid
sequenceDiagram
    actor Dev as 開発者
    participant CLI as CLI
    participant SE as Score Engine
    participant GC as Git Context Service
    participant TS as Task Service

    Dev->>CLI: task next [--why]
    CLI->>TS: getActiveTasks()
    TS-->>CLI: Task[]
    CLI->>GC: getCurrentBranch()
    GC-->>CLI: "feat/auth" または null
    loop 各タスク
        CLI->>SE: calculateScore(task, currentBranch)
        SE-->>CLI: ScoreResult { score, breakdown }
    end
    CLI->>CLI: blocked_byに未完了タスクあり → 除外
    CLI->>CLI: スコア降順でソート
    alt --why オプションあり
        CLI-->>Dev: タスク情報 + スコア内訳表示
    else
        CLI-->>Dev: タスク情報 + スコアのみ表示
    end
```

### 5.3 フォーカスフロー（正常系・異常系）

```mermaid
sequenceDiagram
    actor Dev as 開発者
    participant CLI as CLI
    participant FT as Focus Timer Service
    participant TS as Task Service

    Note over Dev,TS: 正常系
    Dev->>CLI: task focus 42
    CLI->>FT: startFocus(taskId: 42)
    FT->>TS: addFocusSession({taskId: 42, started_at: now, ended_at: null})
    TS-->>CLI: OK
    CLI-->>Dev: ▶ Focus started: #42 "バグ修正"

    Dev->>CLI: task focus stop
    CLI->>FT: stopFocus()
    FT->>TS: updateFocusSession({ended_at: now, duration: 90, end_reason: "stopped"})
    TS-->>CLI: OK
    CLI-->>Dev: ■ Stopped. Time recorded: 90 min

    Note over Dev,TS: 異常系（プロセス強制終了後）
    Dev->>CLI: task next  (次回起動時)
    CLI->>FT: checkInterruptedSession()
    FT-->>CLI: InterruptedSession { taskId: 42, started_at: ... }
    CLI-->>Dev: ⚠ 前回のフォーカスが記録されていません (#42)\n  作業時間を入力 [分] またはスキップ [Enter]:
    Dev->>CLI: 45
    CLI->>FT: recoverFocus(duration: 45)
    FT->>TS: updateFocusSession({duration: 45, end_reason: "recovered"})
    CLI-->>Dev: ✓ 45 min を記録しました
```

---

## 6. CLI出力デザイン

### 6.1 task list

```
ID   Title                              Status       Pri    Score  Due
──   ─────────────────────────────────  ───────────  ─────  ─────  ──────────
42   JWTトークンの有効期限バグ修正      todo         HIGH      91  2026-05-22
38   ユーザー認証APIの実装              in_progress  MED       67  -
15   READMEの更新                       todo         LOW       23  -
77   パフォーマンス改善                 todo  [snz]  MED        0  2026-06-01
99   セキュリティパッチ適用             todo  [bst]  HIGH     999  -
```

凡例: `[snz]` = スヌーズ中, `[bst]` = ブースト中, `[blk]` = ブロック中

### 6.2 task next

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Next Task  #42
  JWTトークンの有効期限バグ修正
  Score: 91  |  Priority: HIGH  |  Due: 2026-05-22
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### 6.3 task next --why

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Next Task  #42
  JWTトークンの有効期限バグ修正
  Score: 91
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Score Breakdown:
    base       : 50  (priority: high)
    deadline   : 20  (期限まで3日)
    blocking   : 15  (1タスクをブロック中: #43)
    staleness  :  6  (6日間更新なし)
    context    :  0  (現ブランチ: main / タスク: feat/auth)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### 6.4 task show \<id\>

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  #42  JWTトークンの有効期限バグ修正
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Status   : todo
  Priority : HIGH
  Score    : 91
  Due      : 2026-05-22
  Branch   : feat/auth
  Blocks   : #43 (ユーザー認証APIの実装)
  Blocked  : -

  Time Spent: 90 min
  Sessions:
    2026-05-16 10:00 → 11:30  (90 min)  [completed]

  Created : 2026-05-15
  Updated : 2026-05-16
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### 6.5 エラー出力（stderr）

```
Error: Task #99 not found.
Error: Invalid date format. Use YYYY-MM-DD.
Error: Circular dependency detected. A → B → C → A
Error: tasks.json is corrupted. Restore from tasks.json.bak? [y/N]
Warning: Not in a git repository. Context score will be 0.
```

---

## 7. データフロー図

### 7.1 タスク作成時のデータフロー

```mermaid
flowchart LR
    A["CLI引数\ntask add 'title'\n--priority high\n--due 2026-05-22"] -->|parse| B["TaskCreateDTO\n{title, priority, due_date}"]
    B --> C["Git Context Service\ngetCurrentBranch()"]
    C -->|branch: 'feat/auth'| D["Task Service\ncreateTask()"]
    D -->|IDを採番\ntimestamp付与| E["Task Entity\n{id:42, ...}"]
    E -->|atomic write| F["tasks.json"]
    E -->|log| G["usage.log"]
    E -->|stdout| H["✓ Created: #42"]
```

### 7.2 スコア算出時のデータフロー

```mermaid
flowchart LR
    A["tasks.json"] -->|全未完了タスク| B["Task Service"]
    C["config.yaml"] -->|重み設定| D["Score Engine"]
    B -->|Task[]| D
    E["Git Context Service"] -->|currentBranch| D
    D -->|ScoreResult[]| F["Priority Handler"]
    F -->|blocked_by除外\nスコア降順ソート| G["表示用Task"]
    G -->|stdout| H["task next 出力"]
```

---

## 8. ファイルシステム構成

```
~/.devtask/
├── tasks.json          # タスクデータ（メイン）
├── tasks.json.bak      # タスクデータ（直前バックアップ）
├── config.yaml         # ユーザー設定
└── usage.log           # 利用統計ローカルログ
```

**usage.log フォーマット（NDJSON）：**

```json
{"timestamp":"2026-05-20T08:45:00Z","command":"next","result":"found","task_id":42}
{"timestamp":"2026-05-20T08:46:00Z","command":"focus","action":"start","task_id":42}
{"timestamp":"2026-05-20T10:16:00Z","command":"focus","action":"stop","task_id":42,"duration":90}
```

---

## 9. 将来拡張への考慮

### 9.1 v2.0 GitHub Issues連携

v1.0のScore EngineおよびTask Serviceは、外部ソースからインポートされたタスクを `source: "github"` フィールドで識別できるよう拡張可能な設計とする。

```
Task {
  ...
  source: "local" | "github" | "gitlab"   // v2.0で追加予定
  external_id: string                      // v2.0で追加予定
}
```

### 9.2 v3.0 重みの自動学習

Score EngineはConfig Serviceから重みを受け取る疎結合設計のため、v3.0でMLベースの重み推定器をConfig Service経由で注入することが可能。アーキテクチャの変更は不要。

```
現在: Config Service → (固定YAML) → Score Engine
v3.0: ML Weight Estimator → Config Service → Score Engine
```
