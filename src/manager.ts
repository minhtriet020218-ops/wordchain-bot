import type { GameConfig } from './config';
import type { Dictionary } from './dictionary';
import { WordChainGame, type Player } from './game';
import type { GameStore } from './game-store';
import * as msg from './messages';
import { parseMessage } from './parse';
import type { DailyScores } from './scores';
import type { Translation, Translator } from './translate';

/**
 * Quản lý game của từng cuộc trò chuyện (mỗi group chat / channel thread một game riêng).
 *
 * - Game chạy liên tục, không cần lệnh bắt đầu: bot vừa được thêm vào group (hoặc nhận
 *   tin nhắn đầu tiên ở một group chưa có game) là mở game ngay.
 * - Tới giờ tổng kết (mặc định 16:00): nếu trong ngày có người chơi thì bot đăng bảng điểm,
 *   làm mới điểm và mở game mới (chữ mới, xoá danh sách từ đã dùng). Không ai chơi thì giữ nguyên.
 * - Game được lưu ra file nên tắt bot bật lại vẫn chơi tiếp được.
 *
 * Không phụ thuộc Teams nên chạy được cả trong terminal và test.
 */

export interface IncomingMessage {
  conversationId: string;
  /** chat 1-1 với bot: cho phép tự nối liên tiếp để luyện tập */
  isPersonal: boolean;
  player: Player;
  /** nội dung đã bỏ phần @mention bot */
  text: string;
  /** tin nhắn có @mention bot không */
  mentioned: boolean;
}

/** Gửi tin nhắn chủ động (tổng kết ngày), không phải trả lời một tin nhắn. */
export type Notify = (conversationId: string, text: string) => Promise<unknown>;

interface Session {
  game: WordChainGame;
  isPersonal: boolean;
}

export class GameManager {
  private readonly sessions = new Map<string, Session>();
  private dailyTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly dict: Dictionary,
    private readonly translator: Translator,
    private readonly scores: DailyScores,
    private readonly games: GameStore,
    private readonly cfg: GameConfig,
    private readonly notify: Notify,
    private readonly rng: () => number = Math.random,
  ) {
    // Chơi tiếp các game đã lưu từ lần chạy trước
    for (const [id, saved] of games.all()) {
      this.sessions.set(id, { game: WordChainGame.restore(dict, cfg, saved), isPersonal: saved.isPersonal });
    }
  }

  private get resetTime(): string {
    return this.scores.resetTimeLabel();
  }

  /** Bot vừa được thêm vào group / chat: gửi luật chơi và mở game nếu chưa có. */
  onInstall(conversationId: string, isPersonal: boolean): string {
    const game = this.sessions.get(conversationId)?.game ?? this.startGame(conversationId, isPersonal);
    return `${msg.help(this.cfg, this.resetTime)}\n\n${msg.status(game.letter, game.lastWord)}`;
  }

  /** Xử lý một tin nhắn, trả về câu trả lời (hoặc null nếu bot nên im lặng). */
  handle(m: IncomingMessage): string | null {
    // Phòng khi lỡ giờ tổng kết (VD máy ngủ đúng lúc 16:00): tổng kết bù trước khi tính tiếp
    this.closeDayIfDue(m.conversationId, true);

    const parsed = parseMessage(m.text, m.mentioned);
    let session = this.sessions.get(m.conversationId);

    // Group chưa có game (VD bot được thêm vào trước khi có bản này): mở game ngay.
    // Tin nhắn này chỉ dùng để mở game, chưa tính là một lượt vì mọi người chưa biết chữ mở đầu.
    let intro = '';
    if (!session) {
      const game = this.startGame(m.conversationId, m.isPersonal);
      session = this.sessions.get(m.conversationId)!;
      intro = msg.gameStarted(game.letter, this.resetTime, m.isPersonal && !this.cfg.allowConsecutive);
      if (parsed.kind !== 'command') return intro;
    }
    const { game } = session;
    const statusOrIntro = intro || msg.status(game.letter, game.lastWord);

    if (parsed.kind === 'command') {
      switch (parsed.command) {
        case 'score':
          return `${msg.scoreboard(this.scores.standings(m.conversationId), this.resetTime)}\n\n${statusOrIntro}`;
        case 'help':
          return `${msg.help(this.cfg, this.resetTime)}\n\n${statusOrIntro}`;
        case 'obsolete':
          return intro || msg.obsoleteCommand(this.resetTime, game.letter, game.lastWord);
        case 'unknown':
          return intro ? `${msg.unknownCommand()}\n\n${intro}` : msg.unknownCommand();
      }
    }

    if (parsed.kind === 'word') {
      const letterBefore = game.letter;
      const lastWordBefore = game.lastWord;
      const result = game.play(m.player, parsed.word, this.cfg.allowConsecutive || session.isPersonal);
      let translation: Translation | null = null;
      if (result.ok) {
        this.scores.add(m.conversationId, m.player.id, m.player.name, 1);
        this.games.set(m.conversationId, game.toJSON(), session.isPersonal);
        translation = this.translator.lookup(result.word);
      }
      return msg.playResult(result, m.player.name, parsed.word, letterBefore, lastWordBefore, translation);
    }

    return null;
  }

  isRunning(conversationId: string): boolean {
    return this.sessions.has(conversationId);
  }

  /**
   * Bật lịch tổng kết hằng ngày. Gọi sau khi bot đã kết nối Teams.
   * Nếu bot tắt đúng giờ tổng kết thì lúc bật lên sẽ tổng kết bù.
   */
  startDailySchedule(): void {
    for (const id of this.knownConversations()) this.closeDayIfDue(id, true);
    this.scheduleDailyReset();
  }

  /**
   * Tổng kết và mở game mới ngay lập tức (dùng khi chơi thử trong terminal).
   * Trả về false nếu chưa ai ghi điểm (game giữ nguyên).
   */
  endDayNow(conversationId: string): boolean {
    return this.closeDay(conversationId, false);
  }

  /** Dừng lịch tổng kết và lưu mọi thứ ra file (khi tắt bot). */
  stopAll(): void {
    if (this.dailyTimer) clearTimeout(this.dailyTimer);
    this.dailyTimer = undefined;
    this.scores.flush();
    this.games.flush();
  }

  private knownConversations(): string[] {
    return [...new Set([...this.scores.conversations(), ...this.sessions.keys()])];
  }

  private scheduleDailyReset(): void {
    if (this.dailyTimer) clearTimeout(this.dailyTimer);
    const delay = Math.max(1000, this.scores.nextResetAt() - Date.now() + 1000);
    this.dailyTimer = setTimeout(() => {
      for (const id of this.knownConversations()) this.closeDayIfDue(id, false);
      this.scheduleDailyReset();
    }, delay);
  }

  private closeDayIfDue(conversationId: string, late: boolean): void {
    if (this.scores.isStale(conversationId)) this.closeDay(conversationId, late);
  }

  /** Chốt ngày: có người chơi thì đăng tổng kết và mở game mới; không ai chơi thì giữ nguyên game. */
  private closeDay(conversationId: string, late: boolean): boolean {
    const { standings, periodStart } = this.scores.closePeriod(conversationId);
    if (standings.length === 0) return false;
    const old = this.sessions.get(conversationId);
    const game = this.startGame(conversationId, old?.isPersonal ?? false, old?.game.startLetter);
    const day = this.scores.periodEndLabel(periodStart);
    this.send(
      conversationId,
      msg.dailySummary(standings, old?.game.chain.length ?? 0, day, this.resetTime, late, game.letter),
    );
    return true;
  }

  private startGame(conversationId: string, isPersonal: boolean, avoidLetter?: string): WordChainGame {
    const game = new WordChainGame(this.dict, this.cfg, this.rng, avoidLetter);
    this.sessions.set(conversationId, { game, isPersonal });
    this.games.set(conversationId, game.toJSON(), isPersonal);
    return game;
  }

  private send(conversationId: string, text: string): void {
    this.notify(conversationId, text).catch((err) => {
      console.error(`[noi-tu] Không gửi được tin nhắn tới ${conversationId}:`, err);
    });
  }
}
