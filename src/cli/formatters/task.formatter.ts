import chalk from 'chalk';

import { Task, TaskStatus } from '../../models/task.model.js';
import { ScoreResult } from '../../models/score.model.js';
import { formatScoreBreakdown } from './score.formatter.js';

const SEP = chalk.dim('━'.repeat(52));

function badge(task: Task): string {
  const parts: string[] = [];
  if (task.snoozed_until && new Date(task.snoozed_until) > new Date()) {
    parts.push(chalk.cyan('[snz]'));
  }
  if (task.boosted) parts.push(chalk.magenta('[bst]'));
  return parts.length > 0 ? ' ' + parts.join(' ') : '';
}

function statusColor(status: TaskStatus): string {
  switch (status) {
    case TaskStatus.DONE:
      return chalk.green(status);
    case TaskStatus.IN_PROGRESS:
      return chalk.yellow(status);
    default:
      return chalk.white(status);
  }
}

function priorityColor(priority: string): string {
  switch (priority) {
    case 'high':
      return chalk.red('HIGH');
    case 'low':
      return chalk.dim('LOW ');
    default:
      return chalk.white('MED ');
  }
}

export function formatTaskList(tasks: Task[], scores: Map<number, ScoreResult>): string {
  if (tasks.length === 0) {
    return chalk.dim('  No tasks found.');
  }

  const header =
    chalk.bold(
      `${'ID'.padEnd(4)} ${'Title'.padEnd(34)} ${'Status'.padEnd(12)} ${'Pri'.padEnd(5)} ${'Score'.padEnd(6)} Due`,
    );
  const divider = chalk.dim('─'.repeat(80));

  const rows = tasks.map((task) => {
    const score = scores.get(task.id);
    const scoreStr = score ? String(score.score).padStart(5) : '    -';
    const title = task.title.length > 33 ? task.title.slice(0, 30) + '...' : task.title;
    const blockedMark = score?.isBlocked ? chalk.dim(' [blk]') : '';
    return (
      `${chalk.cyan(`#${task.id}`.padEnd(4))} ` +
      `${title.padEnd(34)} ` +
      `${statusColor(task.status).padEnd(12)} ` +
      `${priorityColor(task.priority)} ` +
      `${chalk.yellow(scoreStr)} ` +
      `${task.due_date ?? '-'}` +
      badge(task) +
      blockedMark
    );
  });

  return [header, divider, ...rows].join('\n');
}

export function formatTaskDetail(task: Task, scoreResult: ScoreResult, showWhy: boolean): string {
  const lines: string[] = [
    SEP,
    `  ${chalk.bold.cyan(`#${task.id}`)}  ${chalk.bold(task.title)}`,
    SEP,
    `  ${chalk.dim('Status   :')} ${statusColor(task.status)}`,
    `  ${chalk.dim('Priority :')} ${priorityColor(task.priority)}`,
    `  ${chalk.dim('Score    :')} ${chalk.yellow(String(scoreResult.score))}`,
    `  ${chalk.dim('Due      :')} ${task.due_date ?? '-'}`,
    `  ${chalk.dim('Branch   :')} ${task.branch ?? '-'}`,
    `  ${chalk.dim('Blocks   :')} ${task.blocks.length > 0 ? task.blocks.map((id) => `#${id}`).join(', ') : '-'}`,
    `  ${chalk.dim('Blocked  :')} ${task.blocked_by.length > 0 ? task.blocked_by.map((id) => `#${id}`).join(', ') : '-'}`,
    '',
    `  ${chalk.dim('Time Spent:')} ${task.time_spent} min`,
  ];

  if (task.focus_sessions.length > 0) {
    lines.push(`  ${chalk.dim('Sessions:')}`);
    for (const s of task.focus_sessions) {
      const start = s.started_at.slice(0, 16).replace('T', ' ');
      const end = s.ended_at ? s.ended_at.slice(0, 16).replace('T', ' ') : 'active';
      const dur = s.duration !== null ? `${s.duration} min` : '...';
      lines.push(`    ${chalk.dim(start)} → ${chalk.dim(end)}  (${dur})  [${s.end_reason ?? 'active'}]`);
    }
  }

  if (task.description) {
    lines.push('', `  ${chalk.dim('Description:')}`, `  ${task.description}`);
  }

  lines.push('', `  ${chalk.dim('Created :')} ${task.created_at.slice(0, 10)}`);
  lines.push(`  ${chalk.dim('Updated :')} ${task.updated_at.slice(0, 10)}`);
  lines.push(SEP);

  if (showWhy) {
    lines.push(formatScoreBreakdown(scoreResult));
    lines.push(SEP);
  }

  return lines.join('\n');
}

export function formatNextTask(task: Task, scoreResult: ScoreResult, showWhy: boolean): string {
  const lines: string[] = [
    SEP,
    `  ${chalk.bold('Next Task')}  ${chalk.cyan(`#${task.id}`)}`,
    `  ${chalk.bold(task.title)}`,
    `  Score: ${chalk.yellow(String(scoreResult.score))}  |  Priority: ${priorityColor(task.priority)}  |  Due: ${task.due_date ?? '-'}`,
    SEP,
  ];

  if (showWhy) {
    lines.push(formatScoreBreakdown(scoreResult));
    lines.push(SEP);
  }

  return lines.join('\n');
}
