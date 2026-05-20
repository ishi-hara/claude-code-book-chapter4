import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { TaskService } from '../../../src/services/task.service.js';
import { JsonStorageAdapter } from '../../../src/storage/json-storage.adapter.js';
import { TaskNotFoundError, CircularDependencyError } from '../../../src/models/errors.js';

let testDir: string;
let service: TaskService;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-svc-'));
  const tasksPath = path.join(testDir, 'tasks.json');
  const storage = new JsonStorageAdapter(tasksPath);
  storage.initialize();
  service = new TaskService(storage);
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('TaskService', () => {
  describe('createTask', () => {
    it('タスクが作成されIDが採番されること', () => {
      const task = service.createTask({ title: 'テスト' });
      expect(task.id).toBe(1);
      expect(task.title).toBe('テスト');
      expect(task.status).toBe('todo');
    });

    it('複数タスク作成でIDが連番になること', () => {
      const t1 = service.createTask({ title: 'A' });
      const t2 = service.createTask({ title: 'B' });
      expect(t2.id).toBe(t1.id + 1);
    });
  });

  describe('getTask', () => {
    it('存在するタスクを取得できること', () => {
      const created = service.createTask({ title: 'test' });
      const found = service.getTask(created.id);
      expect(found.id).toBe(created.id);
    });

    it('存在しないIDはTaskNotFoundErrorをスローすること', () => {
      expect(() => service.getTask(999)).toThrow(TaskNotFoundError);
    });
  });

  describe('addDependency', () => {
    it('ブロック関係が正しく設定されること', () => {
      const t1 = service.createTask({ title: 'A' });
      const t2 = service.createTask({ title: 'B' });
      service.addDependency(t1.id, t2.id);

      const updated1 = service.getTask(t1.id);
      const updated2 = service.getTask(t2.id);
      expect(updated1.blocks).toContain(t2.id);
      expect(updated2.blocked_by).toContain(t1.id);
    });

    it('自己参照はCircularDependencyErrorをスローすること', () => {
      const t = service.createTask({ title: 'A' });
      expect(() => service.addDependency(t.id, t.id)).toThrow(CircularDependencyError);
    });

    it('循環依存はCircularDependencyErrorをスローすること', () => {
      const t1 = service.createTask({ title: 'A' });
      const t2 = service.createTask({ title: 'B' });
      const t3 = service.createTask({ title: 'C' });
      service.addDependency(t1.id, t2.id);
      service.addDependency(t2.id, t3.id);
      expect(() => service.addDependency(t3.id, t1.id)).toThrow(CircularDependencyError);
    });
  });

  describe('updateTask', () => {
    it('フィールドが更新されること', () => {
      const task = service.createTask({ title: '元タイトル' });
      const updated = service.updateTask(task.id, { title: '新タイトル', priority: 'high' });
      expect(updated.title).toBe('新タイトル');
      expect(updated.priority).toBe('high');
    });
  });

  describe('deleteTask', () => {
    it('タスクが削除されること', () => {
      const task = service.createTask({ title: '削除対象' });
      service.deleteTask(task.id);
      expect(service.listTasks()).toHaveLength(0);
    });

    it('ブロック関係も整合性が保たれること', () => {
      const t1 = service.createTask({ title: 'A' });
      const t2 = service.createTask({ title: 'B' });
      service.addDependency(t1.id, t2.id);
      service.deleteTask(t1.id);
      const updated2 = service.getTask(t2.id);
      expect(updated2.blocked_by).not.toContain(t1.id);
    });
  });

  describe('setSnooze / setBoost', () => {
    it('setSnooze でsnoozed_untilが設定されること', () => {
      const task = service.createTask({ title: 'A' });
      const until = new Date('2026-12-31T23:59:59.000Z');
      const updated = service.setSnooze(task.id, until);
      expect(updated.snoozed_until).toBe(until.toISOString());
    });

    it('setBoost でboostedがtrueになること', () => {
      const task = service.createTask({ title: 'A' });
      const updated = service.setBoost(task.id, true);
      expect(updated.boosted).toBe(true);
    });

    it('setBoost --clear でboostedがfalseになること', () => {
      const task = service.createTask({ title: 'A' });
      service.setBoost(task.id, true);
      const cleared = service.setBoost(task.id, false);
      expect(cleared.boosted).toBe(false);
    });
  });

  describe('removeDependency', () => {
    it('ブロック関係が解除されること', () => {
      const t1 = service.createTask({ title: 'A' });
      const t2 = service.createTask({ title: 'B' });
      service.addDependency(t1.id, t2.id);
      service.removeDependency(t1.id, t2.id);
      const u1 = service.getTask(t1.id);
      const u2 = service.getTask(t2.id);
      expect(u1.blocks).not.toContain(t2.id);
      expect(u2.blocked_by).not.toContain(t1.id);
    });
  });

  describe('completeTask', () => {
    it('ステータスがdoneになること', () => {
      const task = service.createTask({ title: 'A' });
      const done = service.completeTask(task.id);
      expect(done.status).toBe('done');
    });
  });
});
