import { ScoringConfig, BOOST_SCORE, BLOCKED_SCORE, SNOOZED_SCORE } from '../models/config.model.js';
import { Task, TaskStatus, TaskPriority } from '../models/task.model.js';
import { ScoreResult, ScoreBreakdown, SignalScore } from '../models/score.model.js';

export function calculateScore(
  task: Task,
  allTasks: Task[],
  config: ScoringConfig,
  currentBranch: string | null,
  now: Date = new Date(),
): ScoreResult {
  const zeroBreakdown: ScoreBreakdown = {
    base: { value: 0, reason: '-' },
    deadline: { value: 0, reason: '-' },
    blocking: { value: 0, reason: '-' },
    staleness: { value: 0, reason: '-' },
    context: { value: 0, reason: '-' },
  };

  // スヌーズ中
  if (task.snoozed_until !== null && new Date(task.snoozed_until) > now) {
    return {
      score: SNOOZED_SCORE,
      breakdown: { ...zeroBreakdown, base: { value: 0, reason: 'snoozed' } },
      isBlocked: false,
    };
  }

  // ブースト中
  if (task.boosted) {
    return {
      score: BOOST_SCORE,
      breakdown: { ...zeroBreakdown, base: { value: BOOST_SCORE, reason: 'boosted' } },
      isBlocked: false,
    };
  }

  // blocked_by に未完了タスクがある
  const hasActiveBlocker = task.blocked_by.some((blockerId) => {
    const blocker = allTasks.find((t) => t.id === blockerId);
    return blocker !== undefined && blocker.status !== TaskStatus.DONE;
  });
  if (hasActiveBlocker) {
    return {
      score: BLOCKED_SCORE,
      breakdown: { ...zeroBreakdown, base: { value: 0, reason: 'blocked' } },
      isBlocked: true,
    };
  }

  // 通常算出
  const base = calcBaseScore(task, config);
  const deadline = calcDeadlineScore(task, config, now);
  const blocking = calcBlockingScore(task, allTasks, config);
  const staleness = calcStalenessScore(task, config, now);
  const context = calcContextScore(task, currentBranch, config);

  const score = base.value + deadline.value + blocking.value + staleness.value + context.value;

  return {
    score,
    breakdown: { base, deadline, blocking, staleness, context },
    isBlocked: false,
  };
}

function calcBaseScore(task: Task, config: ScoringConfig): SignalScore {
  const value = config.base[task.priority as TaskPriority];
  return { value, reason: `priority: ${task.priority}` };
}

function calcDeadlineScore(task: Task, config: ScoringConfig, now: Date): SignalScore {
  if (task.due_date === null) {
    return { value: 0, reason: 'no due date' };
  }

  const due = new Date(task.due_date);
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffMs = dueDay.getTime() - nowDay.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return { value: config.deadline.overdue, reason: `期限超過 (${diffDays}日)` };
  } else if (diffDays === 1) {
    return { value: config.deadline.days_1, reason: '期限まで1日' };
  } else if (diffDays <= 3) {
    return { value: config.deadline.days_3, reason: `期限まで${diffDays}日` };
  } else if (diffDays <= 7) {
    return { value: config.deadline.days_7, reason: `期限まで${diffDays}日` };
  }
  return { value: 0, reason: `期限まで${diffDays}日` };
}

function calcBlockingScore(task: Task, allTasks: Task[], config: ScoringConfig): SignalScore {
  const activeBlockCount = task.blocks.filter((blockedId) => {
    const blocked = allTasks.find((t) => t.id === blockedId);
    return blocked !== undefined && blocked.status !== TaskStatus.DONE;
  }).length;

  if (activeBlockCount === 0) {
    return { value: 0, reason: 'ブロック中タスクなし' };
  }

  const raw = activeBlockCount * config.blocking_per_task;
  const value = Math.min(raw, config.blocking_max);
  return { value, reason: `${activeBlockCount}タスクをブロック中` };
}

function calcStalenessScore(task: Task, config: ScoringConfig, now: Date): SignalScore {
  const updated = new Date(task.updated_at);
  const diffMs = now.getTime() - updated.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return { value: 0, reason: '本日更新' };
  }

  const raw = diffDays * config.staleness_per_day;
  const value = Math.min(raw, config.staleness_max);
  return { value, reason: `${diffDays}日間更新なし` };
}

function calcContextScore(
  task: Task,
  currentBranch: string | null,
  config: ScoringConfig,
): SignalScore {
  if (currentBranch === null) {
    return { value: 0, reason: 'git未検出' };
  }
  if (task.branch === currentBranch) {
    return { value: config.context_branch_match, reason: `ブランチ一致: ${currentBranch}` };
  }
  return {
    value: 0,
    reason: `ブランチ不一致 (現在: ${currentBranch}, タスク: ${task.branch ?? 'なし'})`,
  };
}
