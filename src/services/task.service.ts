import {
  Task,
  TaskStatus,
  TaskPriority,
  FocusSession,
  FocusEndReason,
} from '../models/task.model.js';
import {
  TaskNotFoundError,
  CircularDependencyError,
  FocusAlreadyActiveError,
} from '../models/errors.js';
import { DEFAULT_PRIORITY } from '../models/config.model.js';
import { JsonStorageAdapter } from '../storage/json-storage.adapter.js';

export interface CreateTaskDTO {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  due_date?: string | null;
  branch?: string | null;
}

export interface UpdateTaskDTO {
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  due_date?: string | null;
  branch?: string | null;
}

export interface TaskFilter {
  status?: TaskStatus;
  branch?: string;
}

export interface ActiveFocusSession {
  taskId: number;
  session: FocusSession;
}

export class TaskService {
  constructor(private readonly storage: JsonStorageAdapter) {}

  createTask(dto: CreateTaskDTO): Task {
    const file = this.storage.read();
    const maxId = file.tasks.reduce((max, t) => Math.max(max, t.id), 0);
    const now = new Date().toISOString();

    const task: Task = {
      id: maxId + 1,
      title: dto.title,
      description: dto.description ?? null,
      status: TaskStatus.TODO,
      priority: dto.priority ?? DEFAULT_PRIORITY,
      due_date: dto.due_date ?? null,
      branch: dto.branch ?? null,
      blocks: [],
      blocked_by: [],
      created_at: now,
      updated_at: now,
      snoozed_until: null,
      boosted: false,
      focus_sessions: [],
      time_spent: 0,
    };

    file.tasks.push(task);
    this.storage.write(file);
    return task;
  }

  getTask(id: number): Task {
    const file = this.storage.read();
    const task = file.tasks.find((t) => t.id === id);
    if (!task) throw new TaskNotFoundError(id);
    return task;
  }

  listTasks(filter?: TaskFilter): Task[] {
    const file = this.storage.read();
    let tasks = file.tasks;

    if (filter?.status) {
      tasks = tasks.filter((t) => t.status === filter.status);
    }
    if (filter?.branch) {
      tasks = tasks.filter((t) => t.branch === filter.branch);
    }

    return tasks;
  }

  updateTask(id: number, dto: UpdateTaskDTO): Task {
    const file = this.storage.read();
    const index = file.tasks.findIndex((t) => t.id === id);
    if (index === -1) throw new TaskNotFoundError(id);

    const task = file.tasks[index]!;
    const updated: Task = {
      ...task,
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.priority !== undefined && { priority: dto.priority }),
      ...(dto.due_date !== undefined && { due_date: dto.due_date }),
      ...(dto.branch !== undefined && { branch: dto.branch }),
      updated_at: new Date().toISOString(),
    };

    file.tasks[index] = updated;
    this.storage.write(file);
    return updated;
  }

  completeTask(id: number): Task {
    const file = this.storage.read();
    const index = file.tasks.findIndex((t) => t.id === id);
    if (index === -1) throw new TaskNotFoundError(id);

    const task = file.tasks[index]!;

    // フォーカス中なら自動停止
    const activeSession = task.focus_sessions.find((s) => s.ended_at === null);
    let updatedSessions = task.focus_sessions;
    let timeSpent = task.time_spent;

    if (activeSession) {
      const started = new Date(activeSession.started_at);
      const now = new Date();
      const durationMin = Math.round((now.getTime() - started.getTime()) / 60000);
      updatedSessions = task.focus_sessions.map((s) =>
        s.ended_at === null
          ? { ...s, ended_at: now.toISOString(), duration: durationMin, end_reason: FocusEndReason.COMPLETED as FocusEndReason }
          : s,
      );
      timeSpent = task.time_spent + durationMin;
    }

    const updated: Task = {
      ...task,
      status: TaskStatus.DONE,
      updated_at: new Date().toISOString(),
      focus_sessions: updatedSessions,
      time_spent: timeSpent,
    };

    file.tasks[index] = updated;
    this.storage.write(file);
    return updated;
  }

  deleteTask(id: number): void {
    const file = this.storage.read();
    const index = file.tasks.findIndex((t) => t.id === id);
    if (index === -1) throw new TaskNotFoundError(id);

    const task = file.tasks[index]!;

    // 依存関係の整合性を保つ
    file.tasks = file.tasks.map((t) => ({
      ...t,
      blocks: t.blocks.filter((bid) => bid !== id),
      blocked_by: t.blocked_by.filter((bid) => bid !== id),
    }));

    file.tasks.splice(
      file.tasks.findIndex((t) => t.id === task.id),
      1,
    );
    this.storage.write(file);
  }

  addDependency(fromId: number, toId: number): void {
    if (fromId === toId) {
      throw new CircularDependencyError(`#${fromId} → #${toId} (自己参照)`);
    }

    const file = this.storage.read();
    const fromTask = file.tasks.find((t) => t.id === fromId);
    if (!fromTask) throw new TaskNotFoundError(fromId);
    const toTask = file.tasks.find((t) => t.id === toId);
    if (!toTask) throw new TaskNotFoundError(toId);

    // 既に設定済みの場合はスキップ
    if (fromTask.blocks.includes(toId)) return;

    // 循環依存チェック: toId から DFS でたどって fromId に到達できるか
    if (this.hasPath(file.tasks, toId, fromId)) {
      throw new CircularDependencyError(`#${fromId} → #${toId} で循環が発生します`);
    }

    file.tasks = file.tasks.map((t) => {
      if (t.id === fromId) return { ...t, blocks: [...t.blocks, toId] };
      if (t.id === toId) return { ...t, blocked_by: [...t.blocked_by, fromId] };
      return t;
    });

    this.storage.write(file);
  }

  removeDependency(fromId: number, toId: number): void {
    const file = this.storage.read();
    if (!file.tasks.find((t) => t.id === fromId)) throw new TaskNotFoundError(fromId);
    if (!file.tasks.find((t) => t.id === toId)) throw new TaskNotFoundError(toId);

    file.tasks = file.tasks.map((t) => {
      if (t.id === fromId) return { ...t, blocks: t.blocks.filter((id) => id !== toId) };
      if (t.id === toId) return { ...t, blocked_by: t.blocked_by.filter((id) => id !== fromId) };
      return t;
    });

    this.storage.write(file);
  }

  setSnooze(id: number, until: Date): Task {
    return this.updateRaw(id, { snoozed_until: until.toISOString() });
  }

  setBoost(id: number, boosted: boolean): Task {
    return this.updateRaw(id, { boosted });
  }

  getActiveFocusSession(): ActiveFocusSession | null {
    const file = this.storage.read();
    for (const task of file.tasks) {
      const session = task.focus_sessions.find((s) => s.ended_at === null);
      if (session) return { taskId: task.id, session };
    }
    return null;
  }

  startFocus(id: number): Task {
    const file = this.storage.read();
    const index = file.tasks.findIndex((t) => t.id === id);
    if (index === -1) throw new TaskNotFoundError(id);

    // 他のタスクがフォーカス中か確認
    const active = this.getActiveFocusSession();
    if (active) throw new FocusAlreadyActiveError(active.taskId);

    const now = new Date().toISOString();
    const newSession: FocusSession = {
      started_at: now,
      ended_at: null,
      duration: null,
      end_reason: null,
    };

    const task = file.tasks[index]!;
    const updated: Task = {
      ...task,
      status: TaskStatus.IN_PROGRESS,
      focus_sessions: [...task.focus_sessions, newSession],
      updated_at: now,
    };

    file.tasks[index] = updated;
    this.storage.write(file);
    return updated;
  }

  stopFocus(durationOverride?: number, endReason: FocusEndReason = FocusEndReason.STOPPED): Task {
    const file = this.storage.read();
    let targetIndex = -1;
    let sessionIndex = -1;

    for (let i = 0; i < file.tasks.length; i++) {
      const si = file.tasks[i]!.focus_sessions.findIndex((s) => s.ended_at === null);
      if (si !== -1) {
        targetIndex = i;
        sessionIndex = si;
        break;
      }
    }

    if (targetIndex === -1) {
      throw new Error('No active focus session found.');
    }

    const task = file.tasks[targetIndex]!;
    const session = task.focus_sessions[sessionIndex]!;
    const now = new Date();
    const durationMin =
      durationOverride ??
      Math.round((now.getTime() - new Date(session.started_at).getTime()) / 60000);

    const updatedSessions = task.focus_sessions.map((s, i) =>
      i === sessionIndex
        ? { ...s, ended_at: now.toISOString(), duration: durationMin, end_reason: endReason }
        : s,
    );

    const updated: Task = {
      ...task,
      focus_sessions: updatedSessions,
      time_spent: task.time_spent + durationMin,
      updated_at: now.toISOString(),
    };

    file.tasks[targetIndex] = updated;
    this.storage.write(file);
    return updated;
  }

  private updateRaw(id: number, fields: Partial<Task>): Task {
    const file = this.storage.read();
    const index = file.tasks.findIndex((t) => t.id === id);
    if (index === -1) throw new TaskNotFoundError(id);

    const updated: Task = {
      ...file.tasks[index]!,
      ...fields,
      updated_at: new Date().toISOString(),
    };

    file.tasks[index] = updated;
    this.storage.write(file);
    return updated;
  }

  private hasPath(tasks: Task[], fromId: number, targetId: number): boolean {
    const visited = new Set<number>();
    const stack: number[] = [fromId];

    while (stack.length > 0) {
      const current = stack.pop()!;
      if (current === targetId) return true;
      if (visited.has(current)) continue;
      visited.add(current);

      const task = tasks.find((t) => t.id === current);
      if (task) {
        for (const nextId of task.blocks) {
          stack.push(nextId);
        }
      }
    }
    return false;
  }
}
