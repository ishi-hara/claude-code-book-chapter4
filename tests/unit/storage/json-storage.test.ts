import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { JsonStorageAdapter } from '../../../src/storage/json-storage.adapter.js';
import { CorruptedDataError } from '../../../src/models/errors.js';
import { EMPTY_TASKS_FILE } from '../../../src/models/task.model.js';
import { buildTask } from '../../helpers/builders.js';

let testDir: string;
let adapter: JsonStorageAdapter;
let tasksPath: string;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-test-'));
  tasksPath = path.join(testDir, 'tasks.json');
  adapter = new JsonStorageAdapter(tasksPath);
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('JsonStorageAdapter', () => {
  describe('initialize', () => {
    it('ディレクトリとファイルを作成すること', () => {
      adapter.initialize();
      expect(fs.existsSync(tasksPath)).toBe(true);
    });

    it('既存ファイルを上書きしないこと', () => {
      adapter.initialize();
      const task = buildTask();
      const data = { ...EMPTY_TASKS_FILE, tasks: [task] };
      adapter.write(data);

      adapter.initialize(); // 2回目
      const read = adapter.read();
      expect(read.tasks.length).toBe(1);
    });
  });

  describe('read', () => {
    it('空のファイルシステムから空データを返すこと', () => {
      const data = adapter.read();
      expect(data.tasks).toHaveLength(0);
    });

    it('書き込んだデータを正しく読み込めること', () => {
      const task = buildTask({ title: '読み込みテスト' });
      adapter.initialize();
      adapter.write({ ...EMPTY_TASKS_FILE, tasks: [task] });

      const read = adapter.read();
      expect(read.tasks[0]?.title).toBe('読み込みテスト');
    });

    it('破損JSONに対してCorruptedDataErrorをスローすること', () => {
      fs.writeFileSync(tasksPath, 'invalid json {{{', 'utf8');
      expect(() => adapter.read()).toThrow(CorruptedDataError);
    });

    it('スキーマ不適合データに対してCorruptedDataErrorをスローすること', () => {
      fs.writeFileSync(tasksPath, JSON.stringify({ schema_version: 1, tasks: [{ invalid: true }] }), 'utf8');
      expect(() => adapter.read()).toThrow(CorruptedDataError);
    });
  });

  describe('write', () => {
    it('データを正しく書き込めること', () => {
      const task = buildTask();
      adapter.write({ ...EMPTY_TASKS_FILE, tasks: [task] });

      const raw = fs.readFileSync(tasksPath, 'utf8');
      const parsed = JSON.parse(raw);
      expect(parsed.tasks).toHaveLength(1);
    });

    it('書き込み前にbakファイルが作成されること', () => {
      adapter.initialize();
      adapter.write(EMPTY_TASKS_FILE);
      adapter.write({ ...EMPTY_TASKS_FILE, tasks: [buildTask()] });

      expect(fs.existsSync(`${tasksPath}.bak`)).toBe(true);
    });
  });
});
