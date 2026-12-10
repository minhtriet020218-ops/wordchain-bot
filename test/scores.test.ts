import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseTime, parseUtcOffset } from '../src/config';
import { DailyScores } from '../src/scores';

const VN = { hour: 16, minute: 0, utcOffsetMinutes: 420 };
/** giờ Việt Nam -> ms */
const vn = (iso: string) => Date.parse(`${iso}+07:00`);

test('mốc reset 16:00 giờ Việt Nam', () => {
  const s = new DailyScores(VN, null, () => vn('2026-12-09T13:00:00'));
  assert.equal(s.periodStartAt(), vn('2026-12-08T16:00:00'));
  assert.equal(s.nextResetAt(), vn('2026-12-09T16:00:00'));
  assert.equal(s.periodStartAt(vn('2026-12-09T16:00:00')), vn('2026-12-09T16:00:00'));
  assert.equal(s.periodStartAt(vn('2026-12-09T23:59:00')), vn('2026-12-09T16:00:00'));
  assert.equal(s.periodStartAt(vn('2026-12-10T00:30:00')), vn('2026-12-09T16:00:00'));
  assert.equal(s.periodEndLabel(vn('2026-12-08T16:00:00')), '09/12');
  assert.equal(s.resetTimeLabel(), '16:00');
});

test('cộng điểm, xếp hạng, chốt ngày và làm mới', () => {
  let now = vn('2026-12-09T10:00:00');
  const s = new DailyScores(VN, null, () => now);
  s.add('g1', 'an', 'An');
  s.add('g1', 'binh', 'Bình');
  s.add('g1', 'binh', 'Bình');
  s.add('g2', 'chi', 'Chi');
  assert.deepEqual(s.standings('g1'), [
    { name: 'Bình', points: 2 },
    { name: 'An', points: 1 },
  ]);
  assert.equal(s.isStale('g1'), false);

  now = vn('2026-12-09T16:00:01');
  assert.equal(s.isStale('g1'), true);
  const closed = s.closePeriod('g1');
  assert.equal(closed.standings[0]!.name, 'Bình');
  assert.equal(s.periodEndLabel(closed.periodStart), '09/12');
  assert.deepEqual(s.standings('g1'), []);
  assert.equal(s.isStale('g1'), false);
  assert.equal(s.isStale('g2'), true); // group khác chưa chốt
});

test('lưu ra file và đọc lại khi bật bot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'noitu-'));
  const file = join(dir, 'scores.json');
  try {
    const now = () => vn('2026-12-09T10:00:00');
    const a = new DailyScores(VN, file, now);
    a.add('g1', 'an', 'An');
    a.add('g1', 'an', 'An');
    a.flush();
    assert.match(readFileSync(file, 'utf8'), /"An"/);

    const b = new DailyScores(VN, file, now);
    assert.deepEqual(b.standings('g1'), [{ name: 'An', points: 2 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('đọc cấu hình giờ reset và múi giờ', () => {
  assert.deepEqual(parseTime('16:00'), { hour: 16, minute: 0 });
  assert.deepEqual(parseTime('9h30'), { hour: 9, minute: 30 });
  assert.deepEqual(parseTime('25:00'), { hour: 16, minute: 0 });
  assert.equal(parseUtcOffset('+7'), 420);
  assert.equal(parseUtcOffset('7'), 420);
  assert.equal(parseUtcOffset('+05:30'), 330);
  assert.equal(parseUtcOffset('-5'), -300);
  assert.equal(parseUtcOffset('abc'), 420);
});
