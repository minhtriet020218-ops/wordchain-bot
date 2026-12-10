import { normalizeWord } from './dictionary';

/**
 * Phân loại tin nhắn trong group: lệnh cho bot, một từ để nối, hay chỉ là tán gẫu.
 */

/** obsolete = lệnh của bản cũ (!batdau, !dung, !boqua): game giờ chạy liên tục nên không cần nữa */
export type Command = 'score' | 'help' | 'obsolete' | 'unknown';

export type ParsedMessage =
  | { kind: 'command'; command: Command }
  | { kind: 'word'; word: string }
  | { kind: 'other' };

/** Các cách gõ lệnh (đã bỏ dấu, bỏ khoảng trắng). Gõ "!bắt đầu" hay "!batdau" đều được. */
const COMMANDS: Record<string, Command> = {
  diem: 'score',
  bangdiem: 'score',
  score: 'score',
  luat: 'help',
  huongdan: 'help',
  trogiup: 'help',
  help: 'help',
  batdau: 'obsolete',
  choi: 'obsolete',
  start: 'obsolete',
  dung: 'obsolete',
  ketthuc: 'obsolete',
  stop: 'obsolete',
  boqua: 'obsolete',
  doichu: 'obsolete',
  skip: 'obsolete',
};

/** Bỏ thẻ HTML Teams có thể chèn vào (<p>, <div>...) và các ký tự &nbsp; &amp; ... */
export function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Bắt Đầu" -> "batdau" */
export function commandKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * @param text nội dung tin nhắn (đã bỏ phần @mention bot)
 * @param mentioned tin nhắn có @mention bot hay không
 */
export function parseMessage(text: string, mentioned: boolean): ParsedMessage {
  const t = cleanText(text);

  // "!diem", "!luật", ... luôn là lệnh
  if (t.startsWith('!')) {
    return { kind: 'command', command: COMMANDS[commandKey(t.slice(1))] ?? 'unknown' };
  }

  // "@Bot diem" cũng là lệnh. Chỉ nhận lệnh không có "!" khi được @mention,
  // vì "stop", "dung", "score" cũng là từ tiếng Anh hợp lệ trong game.
  if (mentioned) {
    const key = commandKey(t);
    if (key === '') return { kind: 'command', command: 'help' };
    const command = COMMANDS[key];
    if (command) return { kind: 'command', command };
  }

  // Đúng 1 từ, cho phép dấu câu ở cuối: "Apple." -> apple
  const match = /^(\p{L}+)[.!?…]*$/u.exec(t);
  if (match) {
    const word = normalizeWord(match[1]!);
    if (/^[a-z]+$/.test(word)) return { kind: 'word', word };
  }

  return mentioned ? { kind: 'command', command: 'unknown' } : { kind: 'other' };
}
