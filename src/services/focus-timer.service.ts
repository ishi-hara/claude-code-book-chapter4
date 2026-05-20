import { FocusEndReason } from '../models/task.model.js';
import { TaskService, ActiveFocusSession } from './task.service.js';

export type { ActiveFocusSession };

export class FocusTimerService {
  constructor(private readonly taskService: TaskService) {}

  checkInterruptedSession(): ActiveFocusSession | null {
    return this.taskService.getActiveFocusSession();
  }

  startFocus(taskId: number): void {
    this.taskService.startFocus(taskId);
  }

  stopFocus(): void {
    this.taskService.stopFocus(undefined, FocusEndReason.STOPPED);
  }

  recoverFocus(durationMinutes: number): void {
    this.taskService.stopFocus(durationMinutes, FocusEndReason.RECOVERED);
  }

  skipRecovery(): void {
    this.taskService.stopFocus(0, FocusEndReason.SKIPPED);
  }
}
