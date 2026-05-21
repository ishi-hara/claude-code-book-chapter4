import fs from 'fs';
import path from 'path';

import { CorruptedDataError } from '../models/errors.js';
import { TasksFileSchema, TasksFile, EMPTY_TASKS_FILE } from '../models/task.model.js';
import { ensureDir, writeFileAtomic } from '../utils/atomic-write.js';

export class JsonStorageAdapter {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  initialize(): void {
    ensureDir(path.dirname(this.filePath));
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify(EMPTY_TASKS_FILE, null, 2), 'utf8');
    }
  }

  exists(): boolean {
    return fs.existsSync(this.filePath);
  }

  read(): TasksFile {
    if (!fs.existsSync(this.filePath)) {
      return { ...EMPTY_TASKS_FILE, tasks: [] };
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch {
      throw new CorruptedDataError(this.filePath);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new CorruptedDataError(this.filePath);
    }

    const result = TasksFileSchema.safeParse(parsed);
    if (!result.success) {
      throw new CorruptedDataError(this.filePath);
    }

    return result.data;
  }

  write(data: TasksFile): void {
    ensureDir(path.dirname(this.filePath));
    writeFileAtomic(this.filePath, JSON.stringify(data, null, 2));
  }

  getBakPath(): string {
    return `${this.filePath}.bak`;
  }
}
