import type { SavedGame } from './game';
import { readJson, writeJson } from './json-file';

/**
 * Lưu game đang chơi của từng group ra file (mặc định games.json),
 * để tắt bot bật lại vẫn chơi tiếp đúng chữ đang cần nối và nhớ các từ đã dùng.
 */

interface StoreFile {
  version: 1;
  games: Record<string, SavedGame & { isPersonal: boolean }>;
}

export class GameStore {
  private games: StoreFile['games'] = {};
  private saveTimer?: ReturnType<typeof setTimeout>;

  /** @param file đường dẫn file, null = chỉ giữ trong bộ nhớ (dùng khi test / chơi thử) */
  constructor(private readonly file: string | null) {
    const data = file ? readJson<StoreFile>(file) : undefined;
    if (data?.version === 1 && data.games) this.games = data.games;
  }

  all(): Array<[string, SavedGame & { isPersonal: boolean }]> {
    return Object.entries(this.games);
  }

  set(conversationId: string, game: SavedGame, isPersonal: boolean): void {
    this.games[conversationId] = { ...game, isPersonal };
    this.scheduleSave();
  }

  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (this.file) writeJson(this.file, { version: 1, games: this.games } satisfies StoreFile);
  }

  private scheduleSave(): void {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.flush(), 1000);
  }
}
