import fs from 'fs';
import path from 'path';

export function writeFileAtomic(filePath: string, content: string): void {
  const tmpPath = `${filePath}.tmp`;
  const bakPath = `${filePath}.bak`;

  // 既存ファイルがあればバックアップ
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, bakPath);
  }

  // tmp に書き込み → rename でアトミックに差し替え
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function resolveHome(filePath: string): string {
  if (filePath.startsWith('~/')) {
    return path.join(process.env['HOME'] ?? process.env['USERPROFILE'] ?? '', filePath.slice(2));
  }
  return filePath;
}
