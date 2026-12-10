import { createInterface } from 'node:readline';
import { loadConfig } from './config';
import { loadDictionary } from './dictionary';
import { GameStore } from './game-store';
import { GameManager } from './manager';
import { DailyScores } from './scores';
import { loadTranslator } from './translate';

/**
 * Chơi thử ngay trong terminal, không cần Teams, để xem luật và câu chữ của bot.
 * Gõ "Tên: từ" để giả làm nhiều người chơi, ví dụ:
 *   An: apple
 *   Binh: egg
 * Gõ "/16h" để giả lập tới giờ tổng kết (đăng bảng điểm, mở game mới), "exit" để thoát.
 * Game và bảng điểm ở đây chỉ giữ trong bộ nhớ, không đụng tới dữ liệu thật của bot.
 */

const config = loadConfig();
const dictionary = loadDictionary(config.dictionaryLevel, config.extraWords);
const translator = loadTranslator();
const scores = new DailyScores(config.reset, null);
const plain = (text: string) => text.replace(/\*\*|`/g, '').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1$2');
const print = (text: string) => console.log(`\n🤖 ${plain(text).replace(/\n/g, '\n   ')}\n`);

const manager = new GameManager(dictionary, translator, scores, new GameStore(null), config.game, async (_id, text) => {
  print(text);
  rl.prompt();
});

const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
console.log(`Từ điển: ${dictionary.size.toLocaleString('en-US')} từ. Gõ "Tên: từ" để chơi (VD "An: apple"), "/16h" để giả lập giờ tổng kết, "exit" để thoát.`);
manager.startDailySchedule();
print(manager.onInstall('terminal', false));
rl.prompt();

let lastName = 'Bạn';
rl.on('line', (line) => {
  const input = line.trim();
  if (input === 'exit' || input === 'quit') return rl.close();
  if (!input) return rl.prompt();
  if (input === '/16h') {
    if (!manager.endDayNow('terminal')) console.log('\n(Chưa ai ghi điểm nên game giữ nguyên, không có gì để tổng kết.)\n');
    return rl.prompt();
  }

  const match = /^([^:!]{1,30}):\s*(.*)$/.exec(input);
  const name = match ? match[1]!.trim() : lastName;
  lastName = name;
  const text = match ? match[2]! : input;

  const reply = manager.handle({
    conversationId: 'terminal',
    isPersonal: false,
    player: { id: name.toLowerCase(), name },
    text,
    mentioned: false,
  });
  if (reply) print(reply);
  rl.prompt();
});

rl.on('close', () => {
  manager.stopAll();
  process.exit(0);
});
