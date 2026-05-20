import { Command } from 'commander';
import chalk from 'chalk';

import { TaskService } from '../../services/task.service.js';
import { handleError, parseId } from './shared.js';
import { logCommand } from '../../utils/usage-logger.js';

export function registerDependencyCommands(program: Command, taskService: TaskService): void {
  // task blocks <id> <target>
  program
    .command('blocks <id> <target>')
    .description('<id> が <target> をブロックする依存関係を追加する')
    .action(async (rawId: string, rawTarget: string) => {
      try {
        const id = parseId(rawId);
        const targetId = parseId(rawTarget);
        taskService.addDependency(id, targetId);
        process.stdout.write(chalk.green(`✓ #${id} now blocks #${targetId}\n`));
        logCommand('blocks', { from: id, to: targetId });
      } catch (e) {
        handleError(e);
      }
    });

  // task unblocks <id> <target>
  program
    .command('unblocks <id> <target>')
    .description('ブロック関係を解除する')
    .action(async (rawId: string, rawTarget: string) => {
      try {
        const id = parseId(rawId);
        const targetId = parseId(rawTarget);
        taskService.removeDependency(id, targetId);
        process.stdout.write(chalk.green(`✓ #${id} no longer blocks #${targetId}\n`));
        logCommand('unblocks', { from: id, to: targetId });
      } catch (e) {
        handleError(e);
      }
    });
}
