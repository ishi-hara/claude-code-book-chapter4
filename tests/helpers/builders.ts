import { Task, FocusSession } from '../../src/models/task.model.js';
import { AppConfig, DEFAULT_CONFIG, ScoringConfig } from '../../src/models/config.model.js';

export function buildTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'テストタスク',
    description: null,
    status: 'todo',
    priority: 'medium',
    due_date: null,
    branch: null,
    blocks: [],
    blocked_by: [],
    created_at: '2026-05-20T00:00:00.000Z',
    updated_at: '2026-05-20T00:00:00.000Z',
    snoozed_until: null,
    boosted: false,
    focus_sessions: [],
    time_spent: 0,
    ...overrides,
  };
}

export function buildFocusSession(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    started_at: '2026-05-20T10:00:00.000Z',
    ended_at: '2026-05-20T11:00:00.000Z',
    duration: 60,
    end_reason: 'completed',
    ...overrides,
  };
}

export function buildConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

export function buildScoringConfig(overrides: Partial<ScoringConfig> = {}): ScoringConfig {
  return { ...DEFAULT_CONFIG.scoring, ...overrides };
}
