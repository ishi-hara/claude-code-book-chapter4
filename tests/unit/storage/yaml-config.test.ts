import fs from 'fs';
import os from 'os';
import path from 'path';

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { YamlConfigAdapter } from '../../../src/storage/yaml-config.adapter.js';
import { DEFAULT_CONFIG } from '../../../src/models/config.model.js';

let testDir: string;
let adapter: YamlConfigAdapter;

beforeEach(() => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtask-yaml-'));
  adapter = new YamlConfigAdapter(path.join(testDir, 'config.yaml'));
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('YamlConfigAdapter', () => {
  it('ファイルが存在しない場合は空オブジェクトを返すこと', () => {
    const result = adapter.read();
    expect(result).toEqual({});
  });

  it('書き込みと読み込みが正しく動作すること', () => {
    adapter.write(DEFAULT_CONFIG);
    const result = adapter.read();
    expect(result.scoring?.base?.high).toBe(50);
  });
});
