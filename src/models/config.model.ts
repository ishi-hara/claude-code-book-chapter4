import { z } from 'zod';

export const ScoringConfigSchema = z.object({
  base: z.object({
    high: z.number().default(50),
    medium: z.number().default(30),
    low: z.number().default(10),
  }),
  deadline: z.object({
    days_7: z.number().default(10),
    days_3: z.number().default(20),
    days_1: z.number().default(40),
    overdue: z.number().default(60),
  }),
  blocking_per_task: z.number().default(15),
  blocking_max: z.number().default(60),
  staleness_per_day: z.number().default(1),
  staleness_max: z.number().default(30),
  context_branch_match: z.number().default(20),
});
export type ScoringConfig = z.infer<typeof ScoringConfigSchema>;

export const OutputConfigSchema = z.object({
  color: z.boolean().default(true),
  date_format: z.string().default('YYYY-MM-DD'),
});
export type OutputConfig = z.infer<typeof OutputConfigSchema>;

export const GitConfigSchema = z.object({
  auto_detect_branch: z.boolean().default(true),
});
export type GitConfig = z.infer<typeof GitConfigSchema>;

export const StorageConfigSchema = z.object({
  tasks_file: z.string().default('~/.devtask/tasks.json'),
  usage_log: z.string().default('~/.devtask/usage.log'),
});
export type StorageConfig = z.infer<typeof StorageConfigSchema>;

const DEFAULT_SCORING = {
  base: { high: 50, medium: 30, low: 10 },
  deadline: { days_7: 10, days_3: 20, days_1: 40, overdue: 60 },
  blocking_per_task: 15,
  blocking_max: 60,
  staleness_per_day: 1,
  staleness_max: 30,
  context_branch_match: 20,
};

const DEFAULT_OUTPUT = { color: true, date_format: 'YYYY-MM-DD' };
const DEFAULT_GIT = { auto_detect_branch: true };
const DEFAULT_STORAGE = {
  tasks_file: '~/.devtask/tasks.json',
  usage_log: '~/.devtask/usage.log',
};

export const AppConfigSchema = z.object({
  schema_version: z.number().default(1),
  scoring: ScoringConfigSchema.default(DEFAULT_SCORING),
  output: OutputConfigSchema.default(DEFAULT_OUTPUT),
  git: GitConfigSchema.default(DEFAULT_GIT),
  storage: StorageConfigSchema.default(DEFAULT_STORAGE),
});
export type AppConfig = z.infer<typeof AppConfigSchema>;

export const DEFAULT_CONFIG: AppConfig = AppConfigSchema.parse({});

export const BOOST_SCORE = 999;
export const BLOCKED_SCORE = 0;
export const SNOOZED_SCORE = 0;
export const DEFAULT_PRIORITY = 'medium';
export const SCHEMA_VERSION = 1;
