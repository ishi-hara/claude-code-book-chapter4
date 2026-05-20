import fs from 'fs';

let logFilePath: string | null = null;

export function initUsageLogger(filePath: string): void {
  logFilePath = filePath;
}

export function logCommand(command: string, metadata?: Record<string, unknown>): void {
  if (!logFilePath) return;
  try {
    const entry = JSON.stringify({
      timestamp: new Date().toISOString(),
      command,
      ...metadata,
    });
    fs.appendFileSync(logFilePath, entry + '\n', 'utf8');
  } catch {
    // ログ失敗は無視して継続
  }
}
