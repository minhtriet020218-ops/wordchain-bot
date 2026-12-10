import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_GAME_CONFIG } from '../src/config';
import { createDictionary, loadDictionary } from '../src/dictionary';
import { START_LETTERS, WordChainGame } from '../src/game';

const dict = createDictionary([
  'apple', 'egg', 'eagle', 'elephant', 'good', 'dog', 'tiger', 'rabbit', 'tea', 'ant', 'ox', 'goat', 'tomato', 'stop',
]);
const cfg = { ...DEFAULT_GAME_CONFIG, minWordLength: 3 };
const an = { id: 'u1', name: 'An' };
const binh = { id: 'u2', name: 'Bình' };
const chi = { id: 'u3', name: 'Chi' };

/** rng cố định để chữ mở đầu là "a" */
const rngA = () => 0;

test('chữ mở đầu nằm trong danh sách chữ dễ và khác chữ của game trước', () => {
  for (let i = 0; i < 50; i++) {
    const prev = new WordChainGame(dict, cfg, Math.random);
    assert.ok(START_LETTERS.includes(prev.letter));
    const next = new WordChainGame(dict, cfg, Math.random, prev.startLetter);
    assert.notEqual(next.startLetter, prev.startLetter);
  }
  assert.equal(new WordChainGame(dict, cfg, rngA, 'a').letter, 'b');
});

test('nối đúng chữ cái cuối thì đổi chữ cần nối', () => {
  const g = new WordChainGame(dict, cfg, rngA);
  assert.equal(g.letter, 'a');
  assert.deepEqual(g.play(an, 'apple', false), { ok: true, word: 'apple', nextLetter: 'e', chainLength: 1 });
  assert.equal(g.play(binh, 'egg', false).ok, true);
  assert.equal(g.letter, 'g');
  assert.deepEqual(g.chain, ['apple', 'egg']);
});

test('sai chữ đầu: từ có nghĩa thì báo lỗi, từ vô nghĩa (tán gẫu) thì bỏ qua', () => {
  const g = new WordChainGame(dict, cfg, rngA);
  assert.deepEqual(g.play(an, 'tiger', false), { ok: false, reason: 'wrong-letter', expected: 'a' });
  assert.deepEqual(g.play(an, 'haha', false), { ok: false, reason: 'ignored' });
});

test('không được nối 2 lượt liên tiếp, trừ khi cho phép', () => {
  const g = new WordChainGame(dict, cfg, rngA);
  g.play(an, 'apple', false);
  assert.deepEqual(g.play(an, 'egg', false), { ok: false, reason: 'same-player' });
  assert.equal(g.play(an, 'egg', true).ok, true);
});

test('từ quá ngắn, đã dùng, hoặc không có trong từ điển', () => {
  const g = new WordChainGame(dict, cfg, rngA);
  g.play(an, 'apple', false);
  g.play(binh, 'eagle', false);
  g.play(chi, 'egg', false); // -> g
  g.play(an, 'good', false); // -> d
  g.play(binh, 'dog', false); // -> g
  assert.deepEqual(g.play(chi, 'good', false), { ok: false, reason: 'used', usedBy: 'An' });
  assert.deepEqual(g.play(chi, 'gxq', false), { ok: false, reason: 'not-a-word' });

  const g2 = new WordChainGame(dict, cfg, rngA);
  g2.play(an, 'apple', false);
  g2.play(binh, 'egg', false);
  g2.play(an, 'goat', false); // -> t
  g2.play(binh, 'tomato', false); // -> o
  assert.deepEqual(g2.play(an, 'ox', false), { ok: false, reason: 'too-short', min: 3 });
});

test('lưu và khôi phục game: chơi tiếp đúng chữ, nhớ từ đã dùng và người vừa nối', () => {
  const g = new WordChainGame(dict, cfg, rngA);
  g.play(an, 'apple', false);
  g.play(binh, 'elephant', false);
  const saved = JSON.parse(JSON.stringify(g.toJSON()));
  const r = WordChainGame.restore(dict, cfg, saved);
  assert.equal(r.letter, 't');
  assert.equal(r.startLetter, 'a');
  assert.deepEqual(r.chain, ['apple', 'elephant']);
  assert.deepEqual(r.play(binh, 'tea', false), { ok: false, reason: 'same-player' });
  assert.equal(r.play(an, 'tiger', false).ok, true);
  assert.equal(r.play(binh, 'rabbit', false).ok, true);
  assert.deepEqual(r.play(an, 'tiger', false), { ok: false, reason: 'used', usedBy: 'An' });
});

test('từ điển thật: có từ thông dụng, biến thể Anh/Mỹ, bỏ dấu', () => {
  const real = loadDictionary(70, ['covid']);
  assert.ok(real.size > 100_000);
  for (const w of ['cat', 'dog', 'xylophone', 'colour', 'color', 'running', 'went', 'cafe', 'covid']) {
    assert.ok(real.has(w), `thiếu từ ${w}`);
  }
  assert.ok(!real.has('asdfgh'));
});
