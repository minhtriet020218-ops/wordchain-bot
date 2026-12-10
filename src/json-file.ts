import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Đọc/ghi một file JSON nhỏ. Ghi qua file tạm rồi đổi tên,
 * để lỡ tắt máy giữa chừng cũng không làm hỏng file cũ.
 */

export function readJson<T>(file: string): T | undefined {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch (err) {
    console.error(`[json] File ${file} bị lỗi, bỏ qua.`, err);
    return undefined;
  }
}

export function writeJson(file: string, data: unknown): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2));
    renameSync(tmp, file);
  } catch (err) {
    console.error(`[json] Không lưu được ${file}:`, err);
  }
}
