import type { GameConfig } from './config';
import type { PlayResult } from './game';
import type { ScoreEntry } from './scores';
import type { Translation } from './translate';

/**
 * Toàn bộ câu chữ bot nói (tiếng Việt). Muốn đổi giọng văn thì sửa file này.
 * Teams hiển thị được markdown: **đậm**, *nghiêng*, `code`, danh sách "- ".
 */

const up = (letter: string) => letter.toUpperCase();
const MEDALS = ['🥇', '🥈', '🥉'];

export function help(cfg: GameConfig, resetTime: string): string {
  return [
    '🎮 **Bot Nối Từ tiếng Anh**: mình làm trọng tài, mọi người chơi với nhau.',
    [
      '**Luật chơi**',
      `- Game chạy liên tục cả ngày, không cần lệnh bắt đầu. ${resetTime} mỗi ngày game kết thúc và game mới bắt đầu với chữ cái mới`,
      '- Ai cũng được nối, miễn là từ mới **bắt đầu bằng chữ cái cuối** của từ trước. VD: apple → egg → good → dog',
      `- Từ phải là từ tiếng Anh có trong từ điển, dài ít nhất ${cfg.minWordLength} chữ cái và chưa ai dùng trong game này`,
      cfg.allowConsecutive
        ? '- Được nối nhiều lượt liên tiếp'
        : '- Không được nối 2 lượt liên tiếp, phải nhường người khác một lượt',
      '- Không giới hạn thời gian, cứ từ từ suy nghĩ',
      '- Nối đúng thì bot hiện phiên âm và nghĩa tiếng Việt của từ đó',
    ].join('\n'),
    [
      '**Tính điểm**',
      '- Mỗi từ nối đúng: +1 điểm',
      `- ${resetTime} mỗi ngày bot đăng bảng điểm tổng kết rồi làm mới về 0`,
    ].join('\n'),
    ['**Lệnh**', '- `!diem`: xem bảng điểm hôm nay và chữ đang cần nối', '- `!luat`: xem lại luật'].join('\n'),
  ].join('\n\n');
}

/** "🔤 Chữ mở đầu là T..." hoặc "🔤 Đang cần nối chữ E (từ trước: apple)" */
export function status(letter: string, lastWord?: string): string {
  if (!lastWord) {
    return `🔤 Chữ mở đầu là **${up(letter)}**. Ai nhanh tay gõ một từ tiếng Anh bắt đầu bằng **${up(letter)}** nào!`;
  }
  return `🔤 Đang cần nối chữ **${up(letter)}** (từ trước: *${lastWord}*).`;
}

export function gameStarted(letter: string, resetTime: string, practice: boolean): string {
  return [
    `🎮 **Game nối từ đã bắt đầu!** Chơi thoải mái cả ngày, ${resetTime} bot tổng kết bảng điểm và mở game mới. Gõ \`!luat\` để xem luật.`,
    practice ? '🧪 Đây là chat riêng nên bạn được tự nối liên tiếp để luyện tập.' : '',
    status(letter),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Ai đó gõ lệnh cũ (!batdau, !dung, !boqua) */
export function obsoleteCommand(resetTime: string, letter: string, lastWord?: string): string {
  return `ℹ️ Bot giờ chơi liên tục cả ngày nên không cần lệnh này nữa. ${resetTime} mỗi ngày bot tự tổng kết và mở game mới.\n\n${status(letter, lastWord)}`;
}

export function unknownCommand(): string {
  return 'Mình không hiểu lệnh này 😅 Gõ `!luat` để xem các lệnh.';
}

/**
 * "📖 computer /kəmˈpjuːtɚ/: (danh từ) máy tính"
 * "📖 cats /kæts/ (→ cat): (danh từ) con mèo"
 */
export function meaning(word: string, t: Translation): string {
  const ipa = t.ipa ? ` /${t.ipa}/` : '';
  if (!t.meaning) return `📖 *${word}*${ipa}: chưa có nghĩa tiếng Việt trong từ điển của bot`;
  let base = '';
  if (t.headword && t.headword !== word) {
    const baseIpa = !t.ipa && t.headwordIpa ? ` /${t.headwordIpa}/` : '';
    base = ` (→ *${t.headword}*${baseIpa})`;
  }
  return `📖 *${word}*${ipa}${base}: ${t.meaning}`;
}

export function playResult(
  r: PlayResult,
  playerName: string,
  word: string,
  currentLetter: string,
  lastWord: string | undefined,
  translation: Translation | null,
): string | null {
  if (r.ok) {
    const head = `✅ **${playerName}**: **${r.word}** (+1) → chữ tiếp theo: **${up(r.nextLetter)}**`;
    return translation ? `${head}\n\n${meaning(r.word, translation)}` : head;
  }
  switch (r.reason) {
    case 'ignored':
      return null;
    case 'wrong-letter': {
      const prev = lastWord ? ` (nối tiếp *${lastWord}*)` : '';
      return `⚠️ **${word}** không bắt đầu bằng chữ **${up(r.expected)}**${prev}.`;
    }
    case 'same-player':
      return `⏳ ${playerName} vừa nối rồi, nhường người khác một lượt nhé! Chữ cần nối: **${up(currentLetter)}**`;
    case 'too-short':
      return `⚠️ Từ phải có ít nhất ${r.min} chữ cái.`;
    case 'used':
      return `🔁 **${word}** đã được ${r.usedBy} dùng rồi, chọn từ khác nhé!`;
    case 'not-a-word':
      return `❓ Không tìm thấy **${word}** trong từ điển tiếng Anh.`;
  }
}

function rankLines(entries: ScoreEntry[]): string {
  return entries.map((e, i) => `- ${MEDALS[i] ?? `${i + 1}.`} **${e.name}**: ${e.points} điểm`).join('\n');
}

export function scoreboard(entries: ScoreEntry[], resetTime: string): string {
  const title = `📊 **Bảng điểm hôm nay** (tổng kết lúc ${resetTime})`;
  if (entries.length === 0) return `${title}\n\nChưa ai ghi điểm.`;
  return `${title}\n\n${rankLines(entries)}`;
}

/** Tin tổng kết lúc giờ reset mỗi ngày, kèm game mới */
export function dailySummary(
  entries: ScoreEntry[],
  chainLength: number,
  dayLabel: string,
  resetTime: string,
  late: boolean,
  newLetter: string,
): string {
  const head = late
    ? `🔔 **Tổng kết ngày ${dayLabel}** (gửi muộn vì lúc ${resetTime} bot đang tắt)`
    : `🔔 **${resetTime} rồi! Tổng kết ngày ${dayLabel}**`;
  const chain = chainLength > 0 ? `\n\nChuỗi nối từ của game vừa rồi dài ${chainLength} từ.` : '';
  const champion = entries[0] ? `\n\n👑 Vô địch: **${entries[0].name}** với ${entries[0].points} điểm!` : '';
  return [
    `${head}${chain}`,
    `${rankLines(entries)}${champion}`,
    '🎮 **Game mới bắt đầu!** Bảng điểm và các từ đã dùng đều được làm mới.',
    status(newLetter),
  ].join('\n\n');
}
