import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { DEFAULT_GAME_CONFIG } from '../src/config';
import { createDictionary } from '../src/dictionary';
import { GameStore } from '../src/game-store';
import { GameManager, type IncomingMessage } from '../src/manager';
import { DailyScores } from '../src/scores';
import { createTranslator } from '../src/translate';

const dict = createDictionary(['apple', 'egg', 'eagle', 'good', 'dog', 'goat', 'tiger', 'bear', 'rabbit', 'ant', 'axe', 'tea']);
const translator = createTranslator(
  {
    apple: '(danh từ) quả táo',
    egg: '(danh từ) trứng',
    bear: '(danh từ) con gấu',
    go: '(động từ) đi',
  },
  { apple: 'ˈæpəl', egg: 'eɡ', good: 'ɡʊd' },
);
const cfg = { ...DEFAULT_GAME_CONFIG };
const RESET = { hour: 16, minute: 0, utcOffsetMinutes: 420 };
const vn = (iso: string) => Date.parse(`${iso}+07:00`);
const CONV = 'group-1';
const DAY = 24 * 60 * 60 * 1000;

let sent: string[];
let scores: DailyScores;
let games: GameStore;
let manager: GameManager;

function newManager() {
  return new GameManager(dict, translator, scores, games, cfg, async (_id, text) => sent.push(text), () => 0); // chữ mở đầu "a"
}

function say(name: string, text: string, opts: Partial<IncomingMessage> = {}) {
  return manager.handle({
    conversationId: CONV,
    isPersonal: false,
    player: { id: name, name },
    text,
    mentioned: false,
    ...opts,
  });
}

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: vn('2026-12-09T13:00:00') });
  sent = [];
  scores = new DailyScores(RESET, null);
  games = new GameStore(null);
  manager = newManager();
});

afterEach(() => {
  manager.stopAll();
  mock.timers.reset();
});

test('bot vừa vào group: gửi luật và mở game ngay, không cần lệnh bắt đầu', () => {
  const intro = manager.onInstall(CONV, false);
  assert.match(intro, /Luật chơi/);
  assert.match(intro, /Game chạy liên tục cả ngày/);
  assert.match(intro, /Chữ mở đầu là \*\*A\*\*/);
  assert.equal(manager.isRunning(CONV), true);
  assert.match(say('An', 'apple')!, /✅/);
});

test('group chưa có game: tin nhắn đầu tiên mở game, chưa tính là một lượt', () => {
  const first = say('An', 'apple')!;
  assert.match(first, /Game nối từ đã bắt đầu/);
  assert.match(first, /Chữ mở đầu là \*\*A\*\*/);
  assert.doesNotMatch(first, /✅/);
  assert.match(say('An', 'apple')!, /✅ \*\*An\*\*: \*\*apple\*\*/);

  // tin nhắn đầu tiên là lệnh thì vẫn trả lời lệnh, kèm thông báo mở game
  const other = manager.handle({ conversationId: 'g2', isPersonal: false, player: { id: 'x', name: 'X' }, text: '!diem', mentioned: false })!;
  assert.match(other, /Bảng điểm hôm nay/);
  assert.match(other, /Game nối từ đã bắt đầu/);
});

test('chơi cả ngày: nối, dịch nghĩa, phiên âm, không giới hạn thời gian', () => {
  manager.onInstall(CONV, false);
  const ok = say('An', 'apple')!;
  assert.match(ok, /✅ \*\*An\*\*: \*\*apple\*\* \(\+1\) → chữ tiếp theo: \*\*E\*\*/);
  assert.match(ok, /📖 \*apple\* \/ˈæpəl\/: \(danh từ\) quả táo/);
  assert.match(say('An', 'egg')!, /vừa nối rồi/);
  assert.equal(say('Bình', 'haha'), null); // tán gẫu: im lặng
  assert.equal(say('Bình', 'hôm nay vui ghê'), null);
  assert.match(say('Bình', 'Egg')!, /📖 \*egg\* \/eɡ\/: \(danh từ\) trứng/);

  // 2 tiếng sau vẫn chơi tiếp, bot không tự nhắn gì
  mock.timers.tick(2 * 60 * 60 * 1000);
  assert.equal(sent.length, 0);
  assert.match(say('An', 'good')!, /📖 \*good\* \/ɡʊd\/: chưa có nghĩa/);

  const board = say('Chi', '!diem')!;
  assert.match(board, /Bảng điểm hôm nay\*\* \(tổng kết lúc 16:00\)/);
  assert.match(board, /🥇 \*\*An\*\*: 2 điểm\n- 🥈 \*\*Bình\*\*: 1 điểm/);
  assert.match(board, /Đang cần nối chữ \*\*D\*\* \(từ trước: \*good\*\)/);

  assert.match(say('Chi', '!luat')!, /Lệnh\*\*\n- `!diem`/);
});

test('lệnh cũ !batdau / !dung / !boqua: báo không cần nữa, game vẫn chạy', () => {
  manager.onInstall(CONV, false);
  say('An', 'apple');
  for (const cmd of ['!batdau', '!dung', '!boqua']) {
    const r = say('Bình', cmd)!;
    assert.match(r, /không cần lệnh này nữa/);
    assert.match(r, /Đang cần nối chữ \*\*E\*\*/);
  }
  assert.equal(manager.isRunning(CONV), true);
  assert.match(say('Bình', 'egg')!, /✅/);
});

test('16:00: đăng tổng kết, làm mới điểm, mở game mới (chữ mới, từ cũ dùng lại được)', () => {
  manager.onInstall(CONV, false);
  manager.startDailySchedule();
  say('An', 'apple');
  say('Bình', 'egg');
  say('An', 'good');

  mock.timers.tick(vn('2026-12-09T16:00:01') - Date.now());
  assert.equal(sent.length, 1);
  const summary = sent[0]!;
  assert.match(summary, /16:00 rồi! Tổng kết ngày 09\/12/);
  assert.match(summary, /dài 3 từ/);
  assert.match(summary, /🥇 \*\*An\*\*: 2 điểm/);
  assert.match(summary, /Vô địch: \*\*An\*\*/);
  assert.match(summary, /Game mới bắt đầu!/);
  assert.match(summary, /Chữ mở đầu là \*\*B\*\*/); // khác chữ "a" của game trước

  assert.match(say('An', '!diem')!, /Chưa ai ghi điểm/);
  assert.match(say('An', 'bear')!, /✅/);
  assert.match(say('Bình', 'rabbit')!, /✅/);
  assert.match(say('An', 'tiger')!, /✅/);
  assert.match(say('Bình', 'rabbit')!, /đã được Bình dùng rồi/);
});

test('16:00 mà cả ngày không ai chơi thì không đăng gì, giữ nguyên game', () => {
  manager.onInstall(CONV, false);
  manager.startDailySchedule();
  say('An', 'apple');
  mock.timers.tick(vn('2026-12-09T16:00:01') - Date.now()); // ngày 1: có tổng kết
  const before = sent.length;
  mock.timers.tick(DAY); // ngày 2: không ai chơi
  assert.equal(sent.length, before);
  assert.match(say('An', '!diem')!, /Chữ mở đầu là \*\*B\*\*/); // vẫn là game của ngày 2
});

test('tắt bot rồi bật lại: chơi tiếp game cũ; lỡ giờ tổng kết thì tổng kết bù', () => {
  const dir = mkdtempSync(join(tmpdir(), 'noitu-'));
  try {
    scores = new DailyScores(RESET, join(dir, 'scores.json'));
    games = new GameStore(join(dir, 'games.json'));
    manager = newManager();
    manager.onInstall(CONV, false);
    say('An', 'apple');
    say('Bình', 'egg');
    manager.stopAll(); // tắt bot (ghi file)

    // bật lại cùng ngày: game còn nguyên
    scores = new DailyScores(RESET, join(dir, 'scores.json'));
    games = new GameStore(join(dir, 'games.json'));
    manager = newManager();
    assert.match(say('An', '!diem')!, /Đang cần nối chữ \*\*G\*\* \(từ trước: \*egg\*\)/);
    assert.match(say('Bình', 'good')!, /vừa nối rồi/);
    assert.match(say('An', 'apple')!, /bắt đầu bằng chữ \*\*G\*\*/);
    manager.stopAll();

    // bật lại vào sáng hôm sau (lỡ 16:00): tổng kết bù + game mới
    mock.timers.setTime(vn('2026-12-10T09:00:00'));
    scores = new DailyScores(RESET, join(dir, 'scores.json'));
    games = new GameStore(join(dir, 'games.json'));
    manager = newManager();
    manager.startDailySchedule();
    assert.match(sent.at(-1)!, /Tổng kết ngày 09\/12\*\* \(gửi muộn/);
    assert.match(sent.at(-1)!, /Game mới bắt đầu!/);
    assert.match(say('An', 'bear')!, /✅/);
  } finally {
    manager.stopAll();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('chat riêng 1-1 được tự nối liên tiếp để luyện tập', () => {
  assert.match(say('An', 'hi', { isPersonal: true })!, /luyện tập/);
  assert.match(say('An', 'apple', { isPersonal: true })!, /✅/);
  assert.match(say('An', 'egg', { isPersonal: true })!, /✅/);
});

test('mỗi group chat có game và bảng điểm riêng', () => {
  manager.onInstall(CONV, false);
  manager.onInstall('group-2', false);
  assert.match(say('An', 'apple')!, /✅/);
  const other = manager.handle({ conversationId: 'group-2', isPersonal: false, player: { id: 'x', name: 'X' }, text: '!diem', mentioned: false })!;
  assert.match(other, /Chưa ai ghi điểm/);
  assert.match(other, /Chữ mở đầu là \*\*A\*\*/);
});
