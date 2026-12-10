import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMessage } from '../src/parse';

test('lệnh có dấu chấm than, gõ có dấu hay không dấu đều được', () => {
  assert.deepEqual(parseMessage('!diem', false), { kind: 'command', command: 'score' });
  assert.deepEqual(parseMessage('!điểm', false), { kind: 'command', command: 'score' });
  // lệnh của bản cũ
  assert.deepEqual(parseMessage('!Bắt Đầu', false), { kind: 'command', command: 'obsolete' });
  assert.deepEqual(parseMessage('!dừng', false), { kind: 'command', command: 'obsolete' });
  assert.deepEqual(parseMessage('!bỏ qua', false), { kind: 'command', command: 'obsolete' });
  assert.deepEqual(parseMessage('!luật', false), { kind: 'command', command: 'help' });
  assert.deepEqual(parseMessage('!abc', false), { kind: 'command', command: 'unknown' });
});

test('khi @mention bot thì lệnh không cần dấu chấm than', () => {
  assert.deepEqual(parseMessage('diem', true), { kind: 'command', command: 'score' });
  assert.deepEqual(parseMessage('  ', true), { kind: 'command', command: 'help' });
  // không mention thì "stop" là một từ tiếng Anh bình thường
  assert.deepEqual(parseMessage('stop', false), { kind: 'word', word: 'stop' });
});

test('một từ duy nhất là lượt chơi; câu nhiều từ là tán gẫu', () => {
  assert.deepEqual(parseMessage('Apple', false), { kind: 'word', word: 'apple' });
  assert.deepEqual(parseMessage('apple!', false), { kind: 'word', word: 'apple' });
  assert.deepEqual(parseMessage('<p>egg</p>', false), { kind: 'word', word: 'egg' });
  assert.deepEqual(parseMessage('café', false), { kind: 'word', word: 'cafe' });
  assert.deepEqual(parseMessage('khó quá', false), { kind: 'other' });
  assert.deepEqual(parseMessage('đi', false), { kind: 'other' });
  assert.deepEqual(parseMessage('123', false), { kind: 'other' });
  // mention bot kèm 1 từ (khi bot không đọc được mọi tin nhắn) vẫn tính là lượt chơi
  assert.deepEqual(parseMessage('tiger', true), { kind: 'word', word: 'tiger' });
});
