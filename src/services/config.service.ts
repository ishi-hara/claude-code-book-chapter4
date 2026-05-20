import os from 'os';
import path from 'path';

import chalk from 'chalk';

import { AppConfig, AppConfigSchema, DEFAULT_CONFIG } from '../models/config.model.js';
import { YamlConfigAdapter } from '../storage/yaml-config.adapter.js';
import { resolveHome } from '../utils/atomic-write.js';

export const DEVTASK_DIR = process.env['DEVTASK_DIR']
  ? path.resolve(process.env['DEVTASK_DIR'])
  : path.join(os.homedir(), '.devtask');

export const TASKS_FILE_PATH = path.join(DEVTASK_DIR, 'tasks.json');
export const CONFIG_FILE_PATH = path.join(DEVTASK_DIR, 'config.yaml');
export const USAGE_LOG_PATH = path.join(DEVTASK_DIR, 'usage.log');

export function loadConfig(): AppConfig {
  const adapter = new YamlConfigAdapter(CONFIG_FILE_PATH);
  const partial = adapter.read();

  const merged = AppConfigSchema.parse(deepMerge(DEFAULT_CONFIG, partial));

  // NO_COLOR 環境変数 または output.color: false でカラーを無効化
  if (process.env['NO_COLOR'] !== undefined || !merged.output.color) {
    chalk.level = 0;
  }

  // ストレージパスを ~ 展開
  merged.storage.tasks_file = resolveHome(merged.storage.tasks_file);
  merged.storage.usage_log = resolveHome(merged.storage.usage_log);

  return merged;
}

function deepMerge<T extends Record<string, unknown>>(target: T, source: Partial<T>): T {
  const result = { ...target };
  for (const key of Object.keys(source) as Array<keyof T>) {
    const srcVal = source[key];
    const tgtVal = target[key];
    if (
      srcVal !== undefined &&
      srcVal !== null &&
      typeof srcVal === 'object' &&
      !Array.isArray(srcVal) &&
      typeof tgtVal === 'object' &&
      tgtVal !== null &&
      !Array.isArray(tgtVal)
    ) {
      result[key] = deepMerge(
        tgtVal as Record<string, unknown>,
        srcVal as Record<string, unknown>,
      ) as T[keyof T];
    } else if (srcVal !== undefined) {
      result[key] = srcVal as T[keyof T];
    }
  }
  return result;
}
