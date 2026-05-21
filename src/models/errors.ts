export class DevTaskError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DevTaskError';
  }
}

export class TaskNotFoundError extends DevTaskError {
  constructor(id: number) {
    super(`Task #${id} not found.`);
    this.name = 'TaskNotFoundError';
  }
}

export class CircularDependencyError extends DevTaskError {
  constructor(chain: string) {
    super(`Circular dependency detected. ${chain}`);
    this.name = 'CircularDependencyError';
  }
}

export class CorruptedDataError extends DevTaskError {
  constructor(filePath: string) {
    super(`${filePath} is corrupted.`);
    this.name = 'CorruptedDataError';
  }
}

export class InvalidDateFormatError extends DevTaskError {
  constructor(input: string) {
    super(`Invalid duration format: "${input}". Use 1h, 2h, 1d, or until YYYY-MM-DD.`);
    this.name = 'InvalidDateFormatError';
  }
}

export class FocusAlreadyActiveError extends DevTaskError {
  constructor(taskId: number) {
    super(`Focus is already active on task #${taskId}.`);
    this.name = 'FocusAlreadyActiveError';
  }
}
