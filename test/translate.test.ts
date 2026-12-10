import assert from 'node:assert/strict';
import { test } from 'node:test';
import wordlist from 'wordlist-english';
import { meaning } from '../src/messages';
import { createTranslator, lemmaCandidates, loadTranslator } from '../src/translate';

test('đưa từ về dạng gốc', () => {
  const cases: Array<[string, string]> = [
    ['cats', 'cat'],
    ['boxes', 'box'],
    ['babies', 'baby'],
    ['wolves', 'wolf'],
    ['knives', 'knife'],
    ['jumped', 'jump'],
    ['baked', 'bake'],
    ['stopped', 'stop'],
    ['carried', 'carry'],
    ['running', 'run'],
    ['making', 'make'],
    ['lying', 'lie'],
    ['happier', 'happy'],
    ['bigger', 'big'],
    ['happily', 'happy'],
    ['quickly', 'quick'],
    ['businessmen', 'businessman'],
    ['realised', 'realized'],
  ];
  for (const [word, base] of cases) {
    assert.ok(lemmaCandidates(word).includes(base), `${word} phải thử ${base}`);
  }
  assert.equal(lemmaCandidates('apple')[0], 'apple');
});

test('tra nghĩa và phiên âm: từ gốc, dạng biến đổi, từ trỏ sang từ khác', () => {
  const t = createTranslator(
    { cat: '(danh từ) con mèo', go: '(động từ) đi', went: '→go', run: '(động từ) chạy' },
    { cat: 'kæt', cats: 'kæts', went: 'went', run: 'rʌn', selfie: 'ˈselfiː' },
  );
  assert.deepEqual(t.lookup('cat'), { ipa: 'kæt', headword: 'cat', headwordIpa: 'kæt', meaning: '(danh từ) con mèo' });
  assert.deepEqual(t.lookup('cats'), { ipa: 'kæts', headword: 'cat', headwordIpa: 'kæt', meaning: '(danh từ) con mèo' });
  assert.equal(t.lookup('running').headword, 'run');
  assert.equal(t.lookup('running').ipa, undefined);
  assert.equal(t.lookup('went').meaning, '(động từ) đi');
  assert.deepEqual(t.lookup('selfie'), { ipa: 'ˈselfiː' });
  assert.deepEqual(t.lookup('xyz'), { ipa: undefined });
  assert.equal(t.lookup('constructor').meaning, undefined); // không nhầm với thuộc tính có sẵn của object
});

test('dòng nghĩa hiển thị phiên âm', () => {
  const t = createTranslator({ cat: '(danh từ) con mèo', run: '(động từ) chạy' }, { cat: 'kæt', cats: 'kæts', run: 'rʌn', selfie: 'ˈselfiː' });
  assert.equal(meaning('cat', t.lookup('cat')), '📖 *cat* /kæt/: (danh từ) con mèo');
  assert.equal(meaning('cats', t.lookup('cats')), '📖 *cats* /kæts/ (→ *cat*): (danh từ) con mèo');
  assert.equal(meaning('running', t.lookup('running')), '📖 *running* (→ *run* /rʌn/): (động từ) chạy');
  assert.equal(meaning('selfie', t.lookup('selfie')), '📖 *selfie* /ˈselfiː/: chưa có nghĩa tiếng Việt trong từ điển của bot');
});

test('từ điển thật: nghĩa hiện đại, phiên âm chuẩn, phủ gần hết từ thông dụng', () => {
  const t = loadTranslator();
  assert.match(t.lookup('computer').meaning!, /máy tính/);
  assert.equal(t.lookup('computer').ipa, 'kəmˈpjuːtɚ');
  assert.equal(t.lookup('thought').ipa, 'θɔːt');
  assert.equal(t.lookup('running').ipa, 'ˈrʌnɪŋ');
  assert.match(t.lookup('elephants').meaning!, /con voi/);
  assert.match(t.lookup('went').meaning!, /đi/);

  // 2000 từ thông dụng nhất (mức 10 của SCOWL)
  const sample = (wordlist['english/10'] ?? []).filter((w) => /^[a-z]{3,}$/.test(w)).slice(0, 2000);
  const withMeaning = sample.filter((w) => t.lookup(w).meaning).length;
  const withIpa = sample.filter((w) => t.lookup(w).ipa).length;
  assert.ok(withMeaning / sample.length > 0.97, `chỉ dịch được ${withMeaning}/${sample.length}`);
  assert.ok(withIpa / sample.length > 0.97, `chỉ có phiên âm ${withIpa}/${sample.length}`);
});
