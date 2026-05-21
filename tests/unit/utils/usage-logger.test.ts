import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { initUsageLogger, logCommand } from '../../../src/utils/usage-logger.js';

let testDir: string;
let logPath: string;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-log-'));
  logPath = path.join(testDir, 'usage.log');
  initUsageLogger(logPath);
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
  initUsageLogger(''); // reset
});

describe('usage-logger', () => {
  it('コマンドがNDJSON形式でログに記録されること', () => {
    logCommand('next', { task_id: 42 });
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n');
    const entry = JSON.parse(lines[0]!);
    expect(entry.command).toBe('next');
    expect(entry.task_id).toBe(42);
    expect(entry.timestamp).toBeDefined();
  });

  it('複数のログエントリが別々の行に記録されること', () => {
    logCommand('add', { task_id: 1 });
    logCommand('list');
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
  });
});
