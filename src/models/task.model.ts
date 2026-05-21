import { z } from 'zod';

export const TaskStatus = {
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  DONE: 'done',
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

export const TaskPriority = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
} as const;
export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

export const FocusEndReason = {
  COMPLETED: 'completed',
  STOPPED: 'stopped',
  RECOVERED: 'recovered',
  SKIPPED: 'skipped',
} as const;
export type FocusEndReason = (typeof FocusEndReason)[keyof typeof FocusEndReason];

export const FocusSessionSchema = z.object({
  started_at: z.string().datetime(),
  ended_at: z.string().datetime().nullable(),
  duration: z.number().int().nonnegative().nullable(),
  end_reason: z.enum(['completed', 'stopped', 'recovered', 'skipped']).nullable(),
});
export type FocusSession = z.infer<typeof FocusSessionSchema>;

export const TaskSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(200),
  description: z.string().nullable(),
  status: z.enum(['todo', 'in_progress', 'done']),
  priority: z.enum(['high', 'medium', 'low']),
  due_date: z.string().nullable(),
  branch: z.string().nullable(),
  blocks: z.array(z.number().int().positive()),
  blocked_by: z.array(z.number().int().positive()),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  snoozed_until: z.string().datetime().nullable(),
  boosted: z.boolean(),
  focus_sessions: z.array(FocusSessionSchema),
  time_spent: z.number().int().nonnegative(),
});
export type Task = z.infer<typeof TaskSchema>;

export const TasksFileSchema = z.object({
  schema_version: z.literal(1),
  tasks: z.array(TaskSchema),
});
export type TasksFile = z.infer<typeof TasksFileSchema>;

export const EMPTY_TASKS_FILE: TasksFile = {
  schema_version: 1,
  tasks: [],
};
