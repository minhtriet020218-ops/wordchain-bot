import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ResetConfig } from './config';

/**
 * Bảng điểm theo ngày của từng group: mỗi từ đúng +1 điểm, cộng dồn qua mọi game trong ngày.
 * Một "ngày" tính từ giờ reset hôm trước tới giờ reset hôm nay (mặc định 16:00 → 16:00).
 * Bảng điểm được lưu ra file để tắt bot bật lại không bị mất.
 */

export interface ScoreEntry {
  name: string;
  points: number;
}

interface Board {
  /** mốc bắt đầu của ngày tính điểm hiện tại (ms) */
  periodStart: number;
  scores: Record<string, ScoreEntry>;
}

interface StoreFile {
  version: 1;
  boards: Record<string, Board>;
}

const DAY = 24 * 60 * 60 * 1000;

export class DailyScores {
  private boards: Record<string, Board> = {};
  private saveTimer?: ReturnType<typeof setTimeout>;

  /**
   * @param file đường dẫn file lưu điểm, null = chỉ giữ trong bộ nhớ (dùng khi test)
   */
  constructor(
    private readonly reset: ResetConfig,
    private readonly file: string | null,
    private readonly now: () => number = Date.now,
  ) {
    this.load();
  }

  /** Mốc reset gần nhất đã qua (≤ thời điểm t). */
  periodStartAt(t = this.now()): number {
    const offset = this.reset.utcOffsetMinutes * 60_000;
    const local = t + offset;
    let boundary = Math.floor(local / DAY) * DAY + (this.reset.hour * 60 + this.reset.minute) * 60_000;
    if (boundary > local) boundary -= DAY;
    return boundary - offset;
  }

  /** Mốc reset kế tiếp (> thời điểm t). */
  nextResetAt(t = this.now()): number {
    return this.periodStartAt(t) + DAY;
  }

  /** "09/12": ngày (theo múi giờ cấu hình) của mốc reset kết thúc kỳ đang tính */
  periodEndLabel(periodStart: number): string {
    const end = new Date(periodStart + DAY + this.reset.utcOffsetMinutes * 60_000);
    const dd = String(end.getUTCDate()).padStart(2, '0');
    const mm = String(end.getUTCMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}`;
  }

  resetTimeLabel(): string {
    return `${String(this.reset.hour).padStart(2, '0')}:${String(this.reset.minute).padStart(2, '0')}`;
  }

  add(conversationId: string, playerId: string, name: string, points = 1): void {
    const board = this.board(conversationId);
    const entry = board.scores[playerId] ?? { name, points: 0 };
    entry.name = name;
    entry.points += points;
    board.scores[playerId] = entry;
    this.scheduleSave();
  }

  /** Bảng điểm hiện tại, nhiều điểm xếp trước. */
  standings(conversationId: string): ScoreEntry[] {
    const board = this.boards[conversationId];
    if (!board) return [];
    return Object.values(board.scores).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  }

  /** Bảng điểm này thuộc ngày cũ (đã qua giờ reset mà chưa tổng kết)? */
  isStale(conversationId: string): boolean {
    const board = this.boards[conversationId];
    return !!board && board.periodStart < this.periodStartAt();
  }

  /**
   * Chốt bảng điểm ngày cũ và làm mới. Trả về kết quả ngày cũ
   * (mảng rỗng nếu không ai có điểm) cùng mốc bắt đầu của ngày đó.
   */
  closePeriod(conversationId: string): { standings: ScoreEntry[]; periodStart: number } {
    const board = this.board(conversationId);
    const result = { standings: this.standings(conversationId), periodStart: board.periodStart };
    this.boards[conversationId] = { periodStart: this.periodStartAt(), scores: {} };
    this.scheduleSave();
    return result;
  }

  conversations(): string[] {
    return Object.keys(this.boards);
  }

  /** Ghi file ngay (gọi khi tắt bot). */
  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      const data: StoreFile = { version: 1, boards: this.boards };
      writeFileSync(tmp, JSON.stringify(data, null, 2));
      renameSync(tmp, this.file);
    } catch (err) {
      console.error(`[scores] Không lưu được ${this.file}:`, err);
    }
  }

  private board(conversationId: string): Board {
    let board = this.boards[conversationId];
    if (!board) {
      board = { periodStart: this.periodStartAt(), scores: {} };
      this.boards[conversationId] = board;
    }
    return board;
  }

  private scheduleSave(): void {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.flush(), 1000);
  }

  private load(): void {
    if (!this.file || !existsSync(this.file)) return;
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8')) as StoreFile;
      if (data?.version === 1 && data.boards) this.boards = data.boards;
    } catch (err) {
      console.error(`[scores] File ${this.file} bị lỗi, bắt đầu bảng điểm mới.`, err);
    }
  }
}
