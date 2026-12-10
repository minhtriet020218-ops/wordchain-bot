import { join } from 'node:path';

/**
 * Cấu hình đọc từ biến môi trường (file .env).
 * Thiếu biến nào thì dùng giá trị mặc định ghi bên cạnh.
 */

function readNumber(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    console.warn(`[config] ${name}=${raw} không hợp lệ, dùng mặc định ${fallback}`);
    return fallback;
  }
  return value;
}

function readBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

export interface GameConfig {
  /** Số chữ cái tối thiểu của một từ. */
  minWordLength: number;
  /** Cho phép một người nối 2 lần liên tiếp trong group (chat 1-1 luôn cho phép). */
  allowConsecutive: boolean;
}

export interface ResetConfig {
  /** Giờ tổng kết và làm mới bảng điểm mỗi ngày */
  hour: number;
  minute: number;
  /** Múi giờ, tính bằng phút so với UTC. Việt Nam: +420 (UTC+7) */
  utcOffsetMinutes: number;
}

export interface AppConfig {
  game: GameConfig;
  reset: ResetConfig;
  /** File lưu bảng điểm để tắt bot bật lại không mất điểm */
  scoresFile: string;
  /** File lưu game đang chơi để tắt bot bật lại vẫn chơi tiếp */
  gamesFile: string;
  /** Mức từ điển SCOWL: 10 (chỉ từ rất phổ biến) ... 70 (rất đầy đủ). */
  dictionaryLevel: number;
  /** Từ bổ sung, cách nhau bởi dấu phẩy. VD: covid,tiktok */
  extraWords: string[];
  /** true = Socket mode (không cần URL công khai), false = HTTP endpoint /api/messages */
  socketMode: boolean;
  port: number;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  minWordLength: 3,
  allowConsecutive: false,
};

export const DEFAULT_RESET_CONFIG: ResetConfig = { hour: 16, minute: 0, utcOffsetMinutes: 7 * 60 };

/** "16:00" -> { hour: 16, minute: 0 } */
export function parseTime(raw: string | undefined, fallback = { hour: 16, minute: 0 }) {
  const m = /^\s*(\d{1,2})(?:[:h](\d{2}))?\s*$/i.exec(raw ?? '');
  if (!m) return fallback;
  const hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  return hour < 24 && minute < 60 ? { hour, minute } : fallback;
}

/** "+7", "7", "+07:00", "-05:30" -> số phút */
export function parseUtcOffset(raw: string | undefined, fallback = 7 * 60): number {
  const m = /^\s*([+-])?(\d{1,2})(?::?(\d{2}))?\s*$/.exec(raw ?? '');
  if (!m) return fallback;
  const minutes = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return minutes <= 14 * 60 ? (m[1] === '-' ? -minutes : minutes) : fallback;
}

export function loadConfig(): AppConfig {
  const d = DEFAULT_GAME_CONFIG;
  const time = parseTime(process.env.RESET_TIME);
  return {
    game: {
      minWordLength: readNumber('MIN_WORD_LENGTH', d.minWordLength, 1, 20),
      allowConsecutive: readBoolean('ALLOW_CONSECUTIVE', d.allowConsecutive),
    },
    reset: { ...time, utcOffsetMinutes: parseUtcOffset(process.env.UTC_OFFSET) },
    scoresFile: process.env.SCORES_FILE?.trim() || join(__dirname, '..', 'scores.json'),
    gamesFile: process.env.GAMES_FILE?.trim() || join(__dirname, '..', 'games.json'),
    dictionaryLevel: readNumber('DICTIONARY_LEVEL', 70, 10, 70),
    extraWords: (process.env.EXTRA_WORDS ?? '')
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean),
    socketMode: readBoolean('SOCKET_MODE', true),
    port: readNumber('PORT', 3978, 1, 65535),
  };
}
