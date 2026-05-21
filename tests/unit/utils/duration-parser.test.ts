import { describe, it, expect } from 'vitest';

import { parseDuration } from '../../../src/utils/duration-parser.js';
import { InvalidDateFormatError } from '../../../src/models/errors.js';

const NOW = new Date('2026-05-20T10:00:00.000Z');

describe('parseDuration', () => {
  it('1h は1時間後', () => {
    const result = parseDuration('1h', NOW);
    expect(result.getHours()).toBe(NOW.getHours() + 1);
  });

  it('2h は2時間後', () => {
    const result = parseDuration('2h', NOW);
    const diff = result.getTime() - NOW.getTime();
    expect(diff).toBe(2 * 60 * 60 * 1000);
  });

  it('1d は1日後', () => {
    const result = parseDuration('1d', NOW);
    const diff = result.getTime() - NOW.getTime();
    expect(diff).toBe(24 * 60 * 60 * 1000);
  });

  it('until YYYY-MM-DD は指定日の23:59:59', () => {
    const result = parseDuration('until 2026-06-01', NOW);
    expect(result.toISOString()).toBe('2026-06-01T23:59:59.000Z');
  });

  it('不正なフォーマットはInvalidDateFormatErrorをスローすること', () => {
    expect(() => parseDuration('invalid', NOW)).toThrow(InvalidDateFormatError);
  });

  it('空文字はInvalidDateFormatErrorをスローすること', () => {
    expect(() => parseDuration('', NOW)).toThrow(InvalidDateFormatError);
  });
});
