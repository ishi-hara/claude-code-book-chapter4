import { Command } from 'commander';
import chalk from 'chalk';

import { FocusTimerService } from '../../services/focus-timer.service.js';
import { FocusAlreadyActiveError } from '../../models/errors.js';
import { handleError, confirm, prompt, parseId } from './shared.js';
import { logCommand } from '../../utils/usage-logger.js';

export function registerFocusCommands(program: Command, focusTimer: FocusTimerService): void {
  const focusCmd = program.command('focus').description('フォーカスモードを管理する');

  // task focus <id>
  focusCmd
    .command('start <id>', { isDefault: true })
    .description('フォーカスを開始する')
    .action(async (rawId: string) => {
      try {
        const id = parseId(rawId);
        try {
          focusTimer.startFocus(id);
          process.stdout.write(chalk.green(`▶ Focus started: #${id}\n`));
          logCommand('focus', { action: 'start', task_id: id });
        } catch (e) {
          if (e instanceof FocusAlreadyActiveError) {
            const ok = await confirm(
              `${e.message} Stop current focus and start new? [y/N] `,
            );
            if (!ok) {
              process.stdout.write(chalk.dim('Cancelled.\n'));
              return;
            }
            focusTimer.stopFocus();
            focusTimer.startFocus(id);
            process.stdout.write(chalk.green(`▶ Focus started: #${id}\n`));
            logCommand('focus', { action: 'start', task_id: id });
          } else {
            throw e;
          }
        }
      } catch (e) {
        handleError(e);
      }
    });

  // task focus stop
  focusCmd
    .command('stop')
    .description('フォーカスを停止する')
    .action(async () => {
      try {
        const active = focusTimer.checkInterruptedSession();
        if (!active) {
          process.stdout.write(chalk.dim('No active focus session.\n'));
          return;
        }
        focusTimer.stopFocus();
        process.stdout.write(chalk.green('■ Focus stopped.\n'));
        logCommand('focus', { action: 'stop', task_id: active.taskId });
      } catch (e) {
        handleError(e);
      }
    });
}

export async function handleInterruptedFocus(focusTimer: FocusTimerService): Promise<void> {
  const interrupted = focusTimer.checkInterruptedSession();
  if (!interrupted) return;

  process.stderr.write(
    chalk.yellow(
      `\n⚠ 前回のフォーカスが記録されていません (#${interrupted.taskId}: ${interrupted.session.started_at.slice(0, 16)})\n`,
    ),
  );
  const input = await prompt('  作業時間を入力してください [分] またはスキップ [Enter]: ');

  if (input === '') {
    focusTimer.skipRecovery();
    process.stderr.write(chalk.dim('  Skipped.\n\n'));
  } else {
    const minutes = parseInt(input, 10);
    if (isNaN(minutes) || minutes < 0) {
      focusTimer.skipRecovery();
      process.stderr.write(chalk.dim('  Invalid input. Skipped.\n\n'));
    } else {
      focusTimer.recoverFocus(minutes);
      process.stderr.write(chalk.green(`  ✓ ${minutes} min を記録しました\n\n`));
    }
  }
}
