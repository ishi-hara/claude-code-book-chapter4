import { Command } from 'commander';
import chalk from 'chalk';

import { TaskService } from '../../services/task.service.js';
import { ScoringConfig } from '../../models/config.model.js';
import { calculateScore } from '../../services/score.engine.js';
import { getCurrentBranch } from '../../services/git-context.service.js';
import { formatNextTask, formatTaskList } from '../formatters/task.formatter.js';
import { parseDuration } from '../../utils/duration-parser.js';
import { handleError, parseId } from './shared.js';
import { logCommand } from '../../utils/usage-logger.js';

export function registerPriorityCommands(
  program: Command,
  taskService: TaskService,
  scoringConfig: ScoringConfig,
): void {
  // task next
  program
    .command('next')
    .description('次にやるべきタスクを表示する')
    .option('-w, --why', 'スコア内訳を表示する')
    .action(async (options: { why?: boolean }) => {
      try {
        const allTasks = taskService.listTasks();
        const activeTasks = allTasks.filter((t) => t.status !== 'done');
        const currentBranch = getCurrentBranch();

        const scored = activeTasks
          .map((t) => ({ task: t, result: calculateScore(t, allTasks, scoringConfig, currentBranch) }))
          .filter((x) => !x.result.isBlocked)
          .sort((a, b) => b.result.score - a.result.score);

        if (scored.length === 0) {
          process.stdout.write(chalk.dim('  No available tasks.\n'));
          return;
        }

        const top = scored[0]!;
        process.stdout.write(formatNextTask(top.task, top.result, options.why ?? false) + '\n');
        logCommand('next', { task_id: top.task.id, why: options.why ?? false });
      } catch (e) {
        handleError(e);
      }
    });

  // task context
  program
    .command('context')
    .description('現在のブランチに紐づくタスクを表示する')
    .action(async () => {
      try {
        const currentBranch = getCurrentBranch();
        const allTasks = taskService.listTasks();

        if (currentBranch === null) {
          process.stderr.write(
            chalk.yellow('Warning: Not in a git repository. Showing all tasks.\n'),
          );
          const scores = new Map(
            allTasks.map((t) => [t.id, calculateScore(t, allTasks, scoringConfig, null)]),
          );
          process.stdout.write(formatTaskList(allTasks, scores) + '\n');
          return;
        }

        const contextTasks = allTasks.filter((t) => t.branch === currentBranch);
        if (contextTasks.length === 0) {
          process.stdout.write(chalk.dim(`  No tasks for branch: ${currentBranch}\n`));
          return;
        }

        const scores = new Map(
          contextTasks.map((t) => [t.id, calculateScore(t, allTasks, scoringConfig, currentBranch)]),
        );
        process.stdout.write(chalk.dim(`Branch: ${currentBranch}\n`));
        process.stdout.write(formatTaskList(contextTasks, scores) + '\n');
        logCommand('context');
      } catch (e) {
        handleError(e);
      }
    });

  // task boost
  program
    .command('boost [id]')
    .description('タスクをブーストする（最優先化）')
    .option('-c, --clear', 'ブーストを解除する')
    .action(async (rawId: string | undefined, options: { clear?: boolean }) => {
      try {
        if (!rawId) {
          process.stderr.write(chalk.red('Error: Task ID is required.\n'));
          process.exit(1);
        }
        const id = parseId(rawId);
        taskService.setBoost(id, !options.clear);
        const action = options.clear ? 'Boost cleared' : 'Boosted';
        process.stdout.write(chalk.green(`✓ ${action}: #${id}\n`));
        logCommand('boost', { task_id: id, clear: options.clear ?? false });
      } catch (e) {
        handleError(e);
      }
    });

  // task snooze
  program
    .command('snooze <id> <duration>')
    .description('タスクをスヌーズする（例: 1h, 2h, 1d, until 2026-06-01）')
    .action(async (rawId: string, duration: string) => {
      try {
        const id = parseId(rawId);
        const until = parseDuration(duration);
        taskService.setSnooze(id, until);
        process.stdout.write(
          chalk.green(`✓ Snoozed: #${id} until ${until.toISOString().slice(0, 16)}\n`),
        );
        logCommand('snooze', { task_id: id, duration });
      } catch (e) {
        handleError(e);
      }
    });
}
