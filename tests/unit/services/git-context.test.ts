import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('child_process');

import { execSync } from 'child_process';

import { getCurrentBranch } from '../../../src/services/git-context.service.js';

afterEach(() => {
  vi.clearAllMocks();
});

describe('getCurrentBranch', () => {
  it('gitリポジトリ内ではブランチ名を返すこと', () => {
    vi.mocked(execSync).mockReturnValue('feat/auth\n' as unknown as Buffer);
    expect(getCurrentBranch()).toBe('feat/auth');
  });

  it('detached HEAD状態ではnullを返すこと', () => {
    vi.mocked(execSync).mockReturnValue('HEAD\n' as unknown as Buffer);
    expect(getCurrentBranch()).toBeNull();
  });

  it('gitが未インストールの場合はnullを返すこと', () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('git not found');
    });
    expect(getCurrentBranch()).toBeNull();
  });

  it('gitリポジトリ外ではnullを返すこと', () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('not a git repository');
    });
    expect(getCurrentBranch()).toBeNull();
  });
});
