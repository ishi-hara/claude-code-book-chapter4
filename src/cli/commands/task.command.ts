import { Command } from 'commander';
import chalk from 'chalk';

import { TaskService } from '../../services/task.service.js';
import { TaskStatus, TaskPriority } from '../../models/task.model.js';
import { ScoringConfig } from '../../models/config.model.js';
import { calculateScore } from '../../services/score.engine.js';
import { getCurrentBranch } from '../../services/git-context.service.js';
import { formatTaskList, formatTaskDetail } from '../formatters/task.formatter.js';
import { handleError, confirm, parseId } from './shared.js';
import { logCommand } from '../../utils/usage-logger.js';

export function registerTaskCommands(
  program: Command,
  taskService: TaskService,
  scoringConfig: ScoringConfig,
  autoDetectBranch: boolean,
): void {
  // task add
  program
    .command('add <title>')
    .description('新しいタスクを追加する')
    .option('-p, --priority <level>', '優先度 (high|medium|low)', 'medium')
    .option('-d, --due <date>', '期限日 (YYYY-MM-DD)')
    .option('-b, --branch <name>', 'Gitブランチ名')
    .action(async (title: string, options: { priority: string; due?: string; branch?: string }) => {
      try {
        const branch =
          options.branch ?? (autoDetectBranch ? getCurrentBranch() : null);
        const task = taskService.createTask({
          title,
          priority: options.priority as TaskPriority,
          due_date: options.due ?? null,
          branch,
        });
        process.stdout.write(chalk.green(`✓ Created: #${task.id} "${task.title}"\n`));
        logCommand('add', { task_id: task.id });
      } catch (e) {
        handleError(e);
      }
    });

  // task list
  program
    .command('list')
    .description('タスク一覧を表示する')
    .option('-s, --status <status>', 'ステータスでフィルタ (todo|in_progress|done)')
    .option('-b, --branch <name>', 'ブランチでフィルタ')
    .action(async (options: { status?: string; branch?: string }) => {
      try {
        const filter: { status?: TaskStatus; branch?: string } = {};
        if (options.status) filter.status = options.status as TaskStatus;
        if (options.branch) filter.branch = options.branch;

        const tasks = taskService.listTasks(filter);
        const allTasks = taskService.listTasks();
        const currentBranch = getCurrentBranch();

        const sortedTasks =
          options.status === TaskStatus.DONE
            ? [...tasks].sort(
                (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
              )
            : [...tasks].sort((a, b) => {
                const sa = calculateScore(a, allTasks, scoringConfig, currentBranch).score;
                const sb = calculateScore(b, allTasks, scoringConfig, currentBranch).score;
                return sb - sa;
              });

        const scores = new Map(
          sortedTasks.map((t) => [
            t.id,
            calculateScore(t, allTasks, scoringConfig, currentBranch),
          ]),
        );

        process.stdout.write(formatTaskList(sortedTasks, scores) + '\n');
        logCommand('list');
      } catch (e) {
        handleError(e);
      }
    });

  // task show
  program
    .command('show <id>')
    .description('タスク詳細を表示する')
    .option('-w, --why', 'スコア内訳を表示する')
    .action(async (rawId: string, options: { why?: boolean }) => {
      try {
        const id = parseId(rawId);
        const task = taskService.getTask(id);
        const allTasks = taskService.listTasks();
        const currentBranch = getCurrentBranch();
        const scoreResult = calculateScore(task, allTasks, scoringConfig, currentBranch);
        process.stdout.write(formatTaskDetail(task, scoreResult, options.why ?? false) + '\n');
        logCommand('show', { task_id: id });
      } catch (e) {
        handleError(e);
      }
    });

  // task edit
  program
    .command('edit <id>')
    .description('タスクを編集する')
    .option('-t, --title <title>', 'タイトル')
    .option('-p, --priority <level>', '優先度 (high|medium|low)')
    .option('-d, --due <date>', '期限日 (YYYY-MM-DD)')
    .option('-b, --branch <name>', 'Gitブランチ名')
    .action(
      async (
        rawId: string,
        options: { title?: string; priority?: string; due?: string; branch?: string },
      ) => {
        try {
          const id = parseId(rawId);
          taskService.updateTask(id, {
            title: options.title,
            priority: options.priority as TaskPriority | undefined,
            due_date: options.due,
            branch: options.branch,
          });
          process.stdout.write(chalk.green(`✓ Updated: #${id}\n`));
          logCommand('edit', { task_id: id });
        } catch (e) {
          handleError(e);
        }
      },
    );

  // task done
  program
    .command('done <id>')
    .description('タスクを完了にする')
    .action(async (rawId: string) => {
      try {
        const id = parseId(rawId);
        const task = taskService.completeTask(id);
        process.stdout.write(chalk.green(`✓ Done: #${task.id} "${task.title}"\n`));
        logCommand('done', { task_id: id });
      } catch (e) {
        handleError(e);
      }
    });

  // task delete
  program
    .command('delete <id>')
    .description('タスクを削除する')
    .option('-f, --force', '確認なしで削除する')
    .action(async (rawId: string, options: { force?: boolean }) => {
      try {
        const id = parseId(rawId);
        const task = taskService.getTask(id);

        if (!options.force && task.blocks.length > 0) {
          const blockList = task.blocks.map((bid) => `#${bid}`).join(', ');
          const ok = await confirm(
            `Warning: #${id} is blocking ${blockList}. Delete anyway? [y/N] `,
          );
          if (!ok) {
            process.stdout.write(chalk.dim('Cancelled.\n'));
            return;
          }
        }

        taskService.deleteTask(id);
        process.stdout.write(chalk.green(`✓ Deleted: #${id} "${task.title}"\n`));
        logCommand('delete', { task_id: id });
      } catch (e) {
        handleError(e);
      }
    });
}
