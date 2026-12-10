import type { GameConfig } from './config';
import type { Dictionary } from './dictionary';

/**
 * Logic thuần của một game nối từ (không dính tới Teams, lịch hay bảng điểm),
 * nên dễ test và dễ sửa luật. Mỗi group chơi một game liên tục suốt ngày;
 * tới giờ tổng kết (16:00) thì game cũ kết thúc và một game mới bắt đầu.
 */

export interface Player {
  id: string;
  name: string;
}

export type PlayResult =
  | { ok: true; word: string; nextLetter: string; chainLength: number }
  /** Sai chữ cái đầu và cũng không phải từ tiếng Anh: chắc là đang tán gẫu ("haha", "lol"), bỏ qua. */
  | { ok: false; reason: 'ignored' }
  | { ok: false; reason: 'wrong-letter'; expected: string }
  | { ok: false; reason: 'same-player' }
  | { ok: false; reason: 'too-short'; min: number }
  | { ok: false; reason: 'used'; usedBy: string }
  | { ok: false; reason: 'not-a-word' };

/** Dạng lưu ra file để tắt bot bật lại vẫn chơi tiếp được */
export interface SavedGame {
  startLetter: string;
  letter: string;
  chain: string[];
  lastPlayer?: Player;
  /** [từ, tên người dùng] */
  used: Array<[string, string]>;
}

/** Chữ cái mở đầu: bỏ các chữ quá khó như j, k, q, u, v, x, y, z. */
export const START_LETTERS = 'abcdefghilmnoprstw';

export class WordChainGame {
  /** chữ mở đầu của game */
  startLetter: string;
  /** chữ cần nối hiện tại */
  letter: string;
  chain: string[] = [];
  lastPlayer?: Player;

  /** từ -> tên người đã dùng */
  private readonly used = new Map<string, string>();

  /**
   * @param avoidLetter chữ mở đầu của game trước, để game mới không trùng chữ
   */
  constructor(
    private readonly dict: Dictionary,
    private readonly cfg: GameConfig,
    rng: () => number = Math.random,
    avoidLetter?: string,
  ) {
    const choices = START_LETTERS.split('').filter((c) => c !== avoidLetter);
    this.startLetter = choices[Math.floor(rng() * choices.length)] ?? 'a';
    this.letter = this.startLetter;
  }

  static restore(dict: Dictionary, cfg: GameConfig, saved: SavedGame): WordChainGame {
    const game = new WordChainGame(dict, cfg);
    game.startLetter = saved.startLetter;
    game.letter = saved.letter;
    game.chain = [...saved.chain];
    game.lastPlayer = saved.lastPlayer;
    for (const [word, name] of saved.used) game.used.set(word, name);
    return game;
  }

  toJSON(): SavedGame {
    return {
      startLetter: this.startLetter,
      letter: this.letter,
      chain: [...this.chain],
      lastPlayer: this.lastPlayer,
      used: [...this.used.entries()],
    };
  }

  get lastWord(): string | undefined {
    return this.chain[this.chain.length - 1];
  }

  play(player: Player, word: string, allowConsecutive: boolean): PlayResult {
    if (!word.startsWith(this.letter)) {
      if (!this.dict.has(word)) return { ok: false, reason: 'ignored' };
      return { ok: false, reason: 'wrong-letter', expected: this.letter };
    }
    if (!allowConsecutive && this.lastPlayer?.id === player.id) {
      return { ok: false, reason: 'same-player' };
    }
    if (word.length < this.cfg.minWordLength) {
      return { ok: false, reason: 'too-short', min: this.cfg.minWordLength };
    }
    const usedBy = this.used.get(word);
    if (usedBy !== undefined) return { ok: false, reason: 'used', usedBy };
    if (!this.dict.has(word)) return { ok: false, reason: 'not-a-word' };

    this.used.set(word, player.name);
    this.chain.push(word);
    this.lastPlayer = player;
    this.letter = word[word.length - 1]!;

    return { ok: true, word, nextLetter: this.letter, chainLength: this.chain.length };
  }
}
