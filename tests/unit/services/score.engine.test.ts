import { describe, it, expect } from 'vitest';

import { calculateScore } from '../../../src/services/score.engine.js';
import { buildTask, buildScoringConfig } from '../../helpers/builders.js';

const config = buildScoringConfig();
const NOW = new Date('2026-05-20T12:00:00.000Z');

describe('calculateScore', () => {
  describe('特殊ケース', () => {
    it('スヌーズ中のタスクはスコアが0になること', () => {
      const task = buildTask({ snoozed_until: '2026-05-21T00:00:00.000Z' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.score).toBe(0);
      expect(result.breakdown.base.reason).toBe('snoozed');
      expect(result.isBlocked).toBe(false);
    });

    it('スヌーズ期限が過去なら通常算出されること', () => {
      const task = buildTask({ snoozed_until: '2026-05-19T00:00:00.000Z', priority: 'high' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.score).toBe(50); // high base のみ（updated_at が当日なので staleness=0）
    });

    it('ブースト中のタスクはスコアが999になること', () => {
      const task = buildTask({ boosted: true });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.score).toBe(999);
      expect(result.breakdown.base.reason).toBe('boosted');
      expect(result.isBlocked).toBe(false);
    });

    it('blocked_byに未完了タスクがある場合はスコアが0でisBlockedがtrueになること', () => {
      const blocker = buildTask({ id: 2, status: 'todo' });
      const task = buildTask({ id: 1, blocked_by: [2] });
      const result = calculateScore(task, [task, blocker], config, null, NOW);
      expect(result.score).toBe(0);
      expect(result.isBlocked).toBe(true);
    });

    it('blocked_byが完了済みならブロックされないこと', () => {
      const blocker = buildTask({ id: 2, status: 'done' });
      const task = buildTask({ id: 1, blocked_by: [2], priority: 'high' });
      const result = calculateScore(task, [task, blocker], config, null, NOW);
      expect(result.isBlocked).toBe(false);
      expect(result.score).toBeGreaterThan(0);
    });
  });

  describe('base_score', () => {
    it('high は 50', () => {
      const task = buildTask({ priority: 'high' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.base.value).toBe(50);
    });

    it('medium は 30', () => {
      const task = buildTask({ priority: 'medium' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.base.value).toBe(30);
    });

    it('low は 10', () => {
      const task = buildTask({ priority: 'low' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.base.value).toBe(10);
    });
  });

  describe('deadline_score', () => {
    it('due_dateなしは0', () => {
      const task = buildTask({ due_date: null });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(0);
    });

    it('期限当日（残り0日）は60（overdue扱い）', () => {
      const task = buildTask({ due_date: '2026-05-20' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(60);
    });

    it('期限超過（昨日）は60', () => {
      const task = buildTask({ due_date: '2026-05-19' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(60);
    });

    it('残り1日は40', () => {
      const task = buildTask({ due_date: '2026-05-21' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(40);
    });

    it('残り3日は20', () => {
      const task = buildTask({ due_date: '2026-05-23' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(20);
    });

    it('残り7日は10', () => {
      const task = buildTask({ due_date: '2026-05-27' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(10);
    });

    it('残り8日は0', () => {
      const task = buildTask({ due_date: '2026-05-28' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.deadline.value).toBe(0);
    });
  });

  describe('blocking_score', () => {
    it('ブロック中タスクなしは0', () => {
      const task = buildTask({ blocks: [] });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.blocking.value).toBe(0);
    });

    it('1タスクをブロック中は15', () => {
      const blocked = buildTask({ id: 2, status: 'todo' });
      const task = buildTask({ id: 1, blocks: [2] });
      const result = calculateScore(task, [task, blocked], config, null, NOW);
      expect(result.breakdown.blocking.value).toBe(15);
    });

    it('4タスクをブロック中は60（上限）', () => {
      const tasks = [2, 3, 4, 5].map((id) => buildTask({ id, status: 'todo' }));
      const task = buildTask({ id: 1, blocks: [2, 3, 4, 5] });
      const allTasks = [task, ...tasks];
      const result = calculateScore(task, allTasks, config, null, NOW);
      expect(result.breakdown.blocking.value).toBe(60);
    });

    it('5タスクをブロック中でも上限60で打ち止め', () => {
      const tasks = [2, 3, 4, 5, 6].map((id) => buildTask({ id, status: 'todo' }));
      const task = buildTask({ id: 1, blocks: [2, 3, 4, 5, 6] });
      const allTasks = [task, ...tasks];
      const result = calculateScore(task, allTasks, config, null, NOW);
      expect(result.breakdown.blocking.value).toBe(60);
    });

    it('完了済みのブロックタスクはカウントされないこと', () => {
      const blocked = buildTask({ id: 2, status: 'done' });
      const task = buildTask({ id: 1, blocks: [2] });
      const result = calculateScore(task, [task, blocked], config, null, NOW);
      expect(result.breakdown.blocking.value).toBe(0);
    });
  });

  describe('staleness_score', () => {
    it('当日更新は0', () => {
      const task = buildTask({ updated_at: '2026-05-20T06:00:00.000Z' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.staleness.value).toBe(0);
    });

    it('1日前更新は1', () => {
      const task = buildTask({ updated_at: '2026-05-19T00:00:00.000Z' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.staleness.value).toBe(1);
    });

    it('30日前更新は30（上限）', () => {
      const task = buildTask({ updated_at: '2026-04-20T00:00:00.000Z' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.staleness.value).toBe(30);
    });

    it('31日前更新でも上限30で打ち止め', () => {
      const task = buildTask({ updated_at: '2026-04-19T00:00:00.000Z' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.staleness.value).toBe(30);
    });
  });

  describe('context_score', () => {
    it('git=nullは0', () => {
      const task = buildTask({ branch: 'feat/auth' });
      const result = calculateScore(task, [task], config, null, NOW);
      expect(result.breakdown.context.value).toBe(0);
    });

    it('ブランチ一致は20', () => {
      const task = buildTask({ branch: 'feat/auth' });
      const result = calculateScore(task, [task], config, 'feat/auth', NOW);
      expect(result.breakdown.context.value).toBe(20);
    });

    it('ブランチ不一致は0', () => {
      const task = buildTask({ branch: 'feat/auth' });
      const result = calculateScore(task, [task], config, 'main', NOW);
      expect(result.breakdown.context.value).toBe(0);
    });
  });
});
