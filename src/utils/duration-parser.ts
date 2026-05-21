import { InvalidDateFormatError } from '../models/errors.js';

const HOUR_PATTERN = /^(\d+)h$/;
const DAY_PATTERN = /^(\d+)d$/;
const UNTIL_PATTERN = /^until (\d{4}-\d{2}-\d{2})$/;

export function parseDuration(input: string, now: Date = new Date()): Date {
  const hourMatch = HOUR_PATTERN.exec(input);
  if (hourMatch?.[1] !== undefined) {
    const hours = parseInt(hourMatch[1], 10);
    const result = new Date(now);
    result.setHours(result.getHours() + hours);
    return result;
  }

  const dayMatch = DAY_PATTERN.exec(input);
  if (dayMatch?.[1] !== undefined) {
    const days = parseInt(dayMatch[1], 10);
    const result = new Date(now);
    result.setDate(result.getDate() + days);
    return result;
  }

  const untilMatch = UNTIL_PATTERN.exec(input);
  if (untilMatch?.[1] !== undefined) {
    const dateStr = untilMatch[1];
    const result = new Date(`${dateStr}T23:59:59.000Z`);
    if (isNaN(result.getTime())) {
      throw new InvalidDateFormatError(input);
    }
    return result;
  }

  throw new InvalidDateFormatError(input);
}
