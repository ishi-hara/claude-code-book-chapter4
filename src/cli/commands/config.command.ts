import fs from 'fs';

import { Command } from 'commander';
import chalk from 'chalk';
import yaml from 'js-yaml';

import { AppConfig } from '../../models/config.model.js';
import { JsonStorageAdapter } from '../../storage/json-storage.adapter.js';
import { handleError } from './shared.js';

export function registerConfigCommands(
  program: Command,
  config: AppConfig,
  storage: JsonStorageAdapter,
  configFilePath: string,
): void {
  // task config
  program
    .command('config')
    .description('現在の設定を表示する')
    .action(async () => {
      try {
        process.stdout.write(yaml.dump(config));
      } catch (e) {
        handleError(e);
      }
    });

  // task export
  program
    .command('export')
    .description('タスクデータをエクスポートする')
    .option('-o, --output <file>', '出力ファイルパス')
    .action(async (options: { output?: string }) => {
      try {
        const data = storage.read();
        const json = JSON.stringify(data, null, 2);

        if (options.output) {
          fs.writeFileSync(options.output, json, 'utf8');
          process.stdout.write(chalk.green(`✓ Exported to ${options.output}\n`));
        } else {
          process.stdout.write(json + '\n');
        }
      } catch (e) {
        handleError(e);
      }
    });

  // task import
  program
    .command('import <file>')
    .description('JSONファイルからタスクをインポートする（上書き）')
    .action(async (filePath: string) => {
      try {
        if (!fs.existsSync(filePath)) {
          process.stderr.write(chalk.red(`Error: File not found: ${filePath}\n`));
          process.exit(1);
        }

        const raw = fs.readFileSync(filePath, 'utf8');
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          process.stderr.write(chalk.red(`Error: Invalid JSON file: ${filePath}\n`));
          process.exit(1);
        }

        // zodバリデーションはJsonStorageAdapterのwriteが呼ばれる前に行う
        const { TasksFileSchema } = await import('../../models/task.model.js');
        const result = TasksFileSchema.safeParse(parsed);
        if (!result.success) {
          process.stderr.write(chalk.red(`Error: Invalid tasks file format.\n`));
          process.exit(1);
        }

        storage.write(result.data);
        process.stdout.write(
          chalk.green(`✓ Imported ${result.data.tasks.length} tasks from ${filePath}\n`),
        );
      } catch (e) {
        handleError(e);
      }
    });

  // task setup（初回セットアップ）
  program
    .command('setup')
    .description('DevTask の初回セットアップを行う')
    .action(async () => {
      try {
        storage.initialize();
        process.stdout.write(chalk.green('✓ DevTask initialized.\n'));
        process.stdout.write(chalk.dim(`  Data directory: ${configFilePath.replace(/\/[^/]+$/, '')}\n`));
      } catch (e) {
        handleError(e);
      }
    });
}
