import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { TaskService } from '../../src/services/task.service.js';
import { JsonStorageAdapter } from '../../src/storage/json-storage.adapter.js';
import { calculateScore } from '../../src/services/score.engine.js';
import { DEFAULT_CONFIG } from '../../src/models/config.model.js';

let testDir: string;
let service: TaskService;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-int-'));
  const storage = new JsonStorageAdapter(path.join(testDir, 'tasks.json'));
  storage.initialize();
  service = new TaskService(storage);
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('タスク CRUD 統合テスト', () => {
  it('add → list → done の一連フロー', () => {
    // add
    const task = service.createTask({ title: '統合テスト', priority: 'high' });
    expect(task.id).toBe(1);

    // list
    const tasks = service.listTasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.title).toBe('統合テスト');

    // done
    const done = service.completeTask(task.id);
    expect(done.status).toBe('done');

    // list (done filter)
    const doneTasks = service.listTasks({ status: 'done' });
    expect(doneTasks).toHaveLength(1);
  });

  it('task blocks → task next でブロックされたタスクが除外されること', () => {
    const t1 = service.createTask({ title: 'A（ブロッカー）', priority: 'low' });
    const t2 = service.createTask({ title: 'B（ブロック済み）', priority: 'high' });

    service.addDependency(t1.id, t2.id);

    const allTasks = service.listTasks();
    const updatedT2 = allTasks.find((t) => t.id === t2.id)!;
    const scoredT2 = calculateScore(updatedT2, allTasks, DEFAULT_CONFIG.scoring, null);

    expect(scoredT2.isBlocked).toBe(true);
    expect(scoredT2.score).toBe(0);
  });
});
