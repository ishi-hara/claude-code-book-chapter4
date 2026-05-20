import { execSync } from 'child_process';

export function getCurrentBranch(): string | null {
  try {
    const result = execSync('git rev-parse --abbrev-ref HEAD', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const branch = result.trim();
    // detached HEAD 状態は無効扱い
    if (branch === 'HEAD') return null;
    return branch;
  } catch {
    return null;
  }
}
