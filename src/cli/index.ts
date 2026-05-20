import { Command } from 'commander';
import chalk from 'chalk';

import { loadConfig, TASKS_FILE_PATH, CONFIG_FILE_PATH, USAGE_LOG_PATH } from '../services/config.service.js';
import { JsonStorageAdapter } from '../storage/json-storage.adapter.js';
import { TaskService } from '../services/task.service.js';
import { FocusTimerService } from '../services/focus-timer.service.js';
import { CorruptedDataError } from '../models/errors.js';
import { initUsageLogger } from '../utils/usage-logger.js';
import { registerTaskCommands } from './commands/task.command.js';
import { registerPriorityCommands } from './commands/priority.command.js';
import { registerFocusCommands, handleInterruptedFocus } from './commands/focus.command.js';
import { registerDependencyCommands } from './commands/dependency.command.js';
import { registerConfigCommands } from './commands/config.command.js';
import { confirm } from './commands/shared.js';

async function main(): Promise<void> {
  // 1. 設定読み込み・chalk初期化
  const config = loadConfig();

  // 2. usage.log 初期化
  initUsageLogger(USAGE_LOG_PATH);

  // 3. ストレージ初期化
  const storage = new JsonStorageAdapter(TASKS_FILE_PATH);
  storage.initialize();

  // 4. tasks.json 破損チェック
  try {
    storage.read();
  } catch (e) {
    if (e instanceof CorruptedDataError) {
      process.stderr.write(chalk.red(`Error: ${e.message}\n`));
      const bakPath = storage.getBakPath();
      const ok = await confirm(`Restore from ${bakPath}? [y/N] `);
      if (ok) {
        const fs = await import('fs');
        if (fs.default.existsSync(bakPath)) {
          fs.default.copyFileSync(bakPath, TASKS_FILE_PATH);
          process.stderr.write(chalk.green('✓ Restored from backup.\n'));
        } else {
          process.stderr.write(chalk.red('No backup found.\n'));
          process.exit(1);
        }
      } else {
        process.exit(1);
      }
    } else {
      throw e;
    }
  }

  // 5. サービス初期化
  const taskService = new TaskService(storage);
  const focusTimer = new FocusTimerService(taskService);

  // 6. 中断フォーカスセッションのリカバリ確認
  await handleInterruptedFocus(focusTimer);

  // 7. CLI プログラム定義
  const program = new Command();
  program
    .name('task')
    .description('DevTask - Developer-focused CLI task manager')
    .version('0.1.0');

  // 8. コマンド登録
  registerTaskCommands(program, taskService, config.scoring, config.git.auto_detect_branch);
  registerPriorityCommands(program, taskService, config.scoring);
  registerFocusCommands(program, focusTimer);
  registerDependencyCommands(program, taskService);
  registerConfigCommands(program, config, storage, CONFIG_FILE_PATH);

  // 9. 実行
  await program.parseAsync(process.argv);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(chalk.red(`Fatal: ${message}\n`));
  process.exit(1);
});
