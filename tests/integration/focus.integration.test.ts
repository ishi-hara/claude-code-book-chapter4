import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { TaskService } from '../../src/services/task.service.js';
import { FocusTimerService } from '../../src/services/focus-timer.service.js';
import { JsonStorageAdapter } from '../../src/storage/json-storage.adapter.js';
import { FocusAlreadyActiveError } from '../../src/models/errors.js';

let testDir: string;
let service: TaskService;
let focusTimer: FocusTimerService;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-focus-'));
  const storage = new JsonStorageAdapter(path.join(testDir, 'tasks.json'));
  storage.initialize();
  service = new TaskService(storage);
  focusTimer = new FocusTimerService(service);
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('フォーカス統合テスト', () => {
  it('focus start → focus stop で time_spent に記録されること', () => {
    const task = service.createTask({ title: 'フォーカステスト' });

    focusTimer.startFocus(task.id);
    // 中断セッション（ended_at=null）が存在することを確認
    const active = focusTimer.checkInterruptedSession();
    expect(active?.taskId).toBe(task.id);

    // 手動で30分のリカバリとして停止
    focusTimer.recoverFocus(30);

    const updated = service.getTask(task.id);
    expect(updated.time_spent).toBe(30);
    expect(updated.focus_sessions[0]?.duration).toBe(30);
    expect(updated.focus_sessions[0]?.end_reason).toBe('recovered');
  });

  it('同時に2つのフォーカスを開始するとFocusAlreadyActiveErrorになること', () => {
    const t1 = service.createTask({ title: 'A' });
    const t2 = service.createTask({ title: 'B' });

    focusTimer.startFocus(t1.id);
    expect(() => focusTimer.startFocus(t2.id)).toThrow(FocusAlreadyActiveError);
  });

  it('task done でフォーカスが自動停止されること', () => {
    const task = service.createTask({ title: 'C' });
    service.startFocus(task.id);

    const done = service.completeTask(task.id);
    expect(done.status).toBe('done');
    expect(done.focus_sessions[0]?.end_reason).toBe('completed');
    expect(done.focus_sessions[0]?.ended_at).not.toBeNull();
  });
});
