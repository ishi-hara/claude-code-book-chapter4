import fs from 'fs';
import path from 'path';

import yaml from 'js-yaml';

import { AppConfig } from '../models/config.model.js';
import { ensureDir, writeFileAtomic } from '../utils/atomic-write.js';

export class YamlConfigAdapter {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  read(): Partial<AppConfig> {
    if (!fs.existsSync(this.filePath)) {
      return {};
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = yaml.load(raw);
      return (parsed as Partial<AppConfig>) ?? {};
    } catch {
      return {};
    }
  }

  write(config: AppConfig): void {
    ensureDir(path.dirname(this.filePath));
    writeFileAtomic(this.filePath, yaml.dump(config));
  }
}
