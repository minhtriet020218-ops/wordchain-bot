#!/usr/bin/env node
/**
 * Tạo file data/vi-dict.json (nghĩa tiếng Việt rút gọn) từ 2 từ điển Anh-Việt:
 *
 * 1. Ưu tiên: en_vi_dic (Minh Duc, 2022, giấy phép MIT, https://github.com/mduccc/en_vn_dic)
 *    ~23.000 từ thông dụng, nghĩa hiện đại (computer -> máy tính, laptop -> máy tính xách tay).
 * 2. Dự phòng: Free Vietnamese Dictionary Project (Hồ Ngọc Đức), bản trong gói npm "tratu".
 *    ~100.000 từ, đầy đủ hơn nhưng nghĩa cũ hơn. Chỉ dùng cho từ mà nguồn 1 không có.
 *
 * Phiên âm (IPA, giọng Mỹ):
 * 1. Ưu tiên: CMU Pronouncing Dictionary (Carnegie Mellon, gói npm cmu-pronouncing-dictionary),
 *    đổi từ ký hiệu ARPAbet sang IPA kiểu từ điển Cambridge. Có cả dạng số nhiều / chia động từ.
 * 2. Dự phòng cho từ hiếm: phiên âm trong FVDP (giọng Anh), đổi ký hiệu cũ sang IPA hiện nay.
 *
 * Bot đã có sẵn file data/vi-dict.json nên bình thường KHÔNG cần chạy script này.
 * Chỉ chạy khi muốn tạo lại hoặc đổi cách rút gọn nghĩa:
 *   git clone --depth 1 https://github.com/mduccc/en_vn_dic
 *   npm pack tratu@2.2.0 && tar xzf tratu-2.2.0.tgz && mv package tratu
 *   npm pack cmu-pronouncing-dictionary@3.0.0 && tar xzf cmu-pronouncing-dictionary-3.0.0.tgz && mv package cmu
 *   node scripts/build-vi-dict.mjs tratu/data/av.txt en_vn_dic/assets/data/vocabularies.json cmu/index.js
 *
 * Mỗi từ giữ vài nghĩa chính, nhóm theo loại từ, ví dụ:
 *   "bank" -> "(danh từ) bờ (sông); ngân hàng; hàng loạt · (động từ) chất đống; gửi tiền vào ngân hàng"
 * Từ chỉ là dạng khác của từ khác (went -> go) được lưu thành "→go".
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [input, modernInput, cmuInput] = process.argv.slice(2);
if (!input) {
  console.error(
    'Cách dùng: node scripts/build-vi-dict.mjs <av.txt của tratu> [vocabularies.json của en_vn_dic] [index.js của cmu-pronouncing-dictionary]',
  );
  process.exit(1);
}
const output = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'vi-dict.json');

const POS = [
  ['ngoại động từ', 'động từ'],
  ['nội động từ', 'động từ'],
  ['trợ động từ', 'động từ'],
  ['động từ', 'động từ'],
  ['danh từ', 'danh từ'],
  ['tính từ', 'tính từ'],
  ['phó từ', 'phó từ'],
  ['giới từ', 'giới từ'],
  ['liên từ', 'liên từ'],
  ['thán từ', 'thán từ'],
  ['đại từ', 'đại từ'],
  ['mạo từ', 'mạo từ'],
  ['số từ', 'số từ'],
];
const MAX_GROUPS = 2;
const MAX_FIRST = 2;
const MAX_OTHER = 1;
const MAX_LEN = 45;

/** Loại từ xuất hiện đầu tiên: "phó từ & danh từ" -> "phó từ" */
function posLabel(text) {
  const t = text.toLowerCase();
  let best = { at: Infinity, label: '' };
  for (const [needle, label] of POS) {
    const at = t.indexOf(needle);
    if (at !== -1 && at < best.at) best = { at, label };
  }
  return best.label;
}

/** Sửa tay vài từ mà dữ liệu gốc chỉ có nghĩa hiếm (VD "are" chỉ có nghĩa đơn vị đo diện tích) */
const OVERRIDES = {
  are: '→be',
  am: '→be',
  be: '(động từ) thì, là; có, tồn tại, ở',
  do: '(động từ) làm, thực hiện; làm xong · (trợ động từ) dùng để hỏi, phủ định, nhấn mạnh',
  giraffe: '(danh từ) hươu cao cổ',
};

/** "(động vật học) con voi" -> "con voi"; cắt nghĩa quá dài */
function cleanMeaning(text) {
  let t = text.trim();
  // bỏ nhãn lĩnh vực ở đầu: "(động vật học) con voi" -> "con voi", "(quân sự), lóng bom" -> "lóng bom"
  while (/^\([^)]*\)[\s,;:]*\S/.test(t)) t = t.replace(/^\([^)]*\)[\s,;:]*/, '');
  t = t.replace(/\s+/g, ' ').replace(/\s+([,;.!?])/g, '$1').trim();
  // rác trong dữ liệu gốc như "mauz/" (phiên âm lẫn vào) hoặc "morrow)" (ngoặc lệch)
  if (t.includes('/') || !/[a-zà-ỹđ]/i.test(t)) return '';
  if ((t.match(/\(/g) ?? []).length !== (t.match(/\)/g) ?? []).length) return '';
  if (t.length > MAX_LEN) {
    let cut = t.slice(0, MAX_LEN);
    const open = cut.lastIndexOf('(');
    if (open > cut.lastIndexOf(')')) cut = cut.slice(0, open); // không cắt giữa ngoặc
    const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(';'));
    t = (at > 15 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, '')).trim() + '…';
  }
  return t;
}

function crossRef(text) {
  const m = /^(?:\(xem\)|xem)\s+([a-z]+)\s*$/i.exec(text.trim());
  return m ? m[1].toLowerCase() : null;
}

function summarize(body) {
  const section = body.split('|@')[0];
  const groups = []; // { label, meanings: [] }
  let current = null;
  let inIdiom = false;
  let ref = null;

  for (const raw of section.split('|')) {
    const seg = raw.trim();
    if (!seg) continue;
    const mark = seg[0];
    const text = seg.slice(1).trim();
    if (mark === '*') {
      inIdiom = false;
      const r = crossRef(text);
      if (r && groups.length === 0) ref = ref ?? r;
      current = { label: posLabel(text), meanings: [] };
      groups.push(current);
    } else if (mark === '!') {
      inIdiom = true;
    } else if (mark === '-' && !inIdiom) {
      const r = crossRef(text);
      if (r) {
        if (groups.every((g) => g.meanings.length === 0)) ref = ref ?? r;
        continue;
      }
      if (!current) {
        current = { label: '', meanings: [] };
        groups.push(current);
      }
      const m = cleanMeaning(text);
      if (m && !current.meanings.includes(m)) current.meanings.push(m);
    }
  }

  // gộp các nhóm cùng loại từ (nội/ngoại động từ -> động từ)
  const merged = [];
  for (const g of groups) {
    if (g.meanings.length === 0) continue;
    const same = merged.find((x) => x.label === g.label);
    if (same) same.meanings.push(...g.meanings.filter((m) => !same.meanings.includes(m)));
    else merged.push({ label: g.label, meanings: [...g.meanings] });
  }

  if (merged.length === 0) return ref ? `→${ref}` : null;
  return merged
    .slice(0, MAX_GROUPS)
    .map((g, i) => {
      const ms = g.meanings.slice(0, i === 0 ? MAX_FIRST : MAX_OTHER).join('; ');
      return g.label ? `(${g.label}) ${ms}` : ms;
    })
    .join(' · ');
}

const dict = {};
/** phiên âm gốc trong FVDP (ký hiệu cũ), dùng làm dự phòng */
const fvdpIpa = {};
let total = 0;
// Dữ liệu gốc lưu dấu tiếng Việt ở dạng tách rời (NFD), cần chuẩn hoá về NFC
for (const line of readFileSync(input, 'utf8').normalize('NFC').split('\n')) {
  const m = /^(.+?)##(?:\[([^\]]*)\])?#(.*)$/.exec(line.trimEnd());
  if (!m) continue;
  const word = m[1].trim().toLowerCase();
  if (!/^[a-z]+$/.test(word)) continue;
  if (m[2] && !(word in fvdpIpa)) fvdpIpa[word] = m[2];
  if (word in dict) continue;
  const summary = summarize(m[3]);
  if (summary) {
    dict[word] = summary;
    total++;
  }
}

console.log(`FVDP: ${total} từ`);

// ===== Nguồn hiện đại (en_vi_dic): ghi đè lên FVDP nếu có =====

/** loại từ tiếng Anh -> tiếng Việt; null = bỏ khối này (viết tắt, cụm động từ, tiền tố...) */
const MODERN_POS = [
  ['phrasal verb', null],
  ['abbreviation', null],
  ['prefix', null],
  ['suffix', null],
  ['idiom', null],
  ['noun', 'danh từ'],
  ['verb', 'động từ'],
  ['adjective', 'tính từ'],
  ['adverb', 'phó từ'],
  ['preposition', 'giới từ'],
  ['conjunction', 'liên từ'],
  ['pronoun', 'đại từ'],
  ['interjection', 'thán từ'],
  ['exclamation', 'thán từ'],
  ['determiner', 'từ hạn định'],
  ['article', 'mạo từ'],
  ['number', 'số từ'],
];
const MAX_MODERN_LEN = 120;

/** Loại từ đứng đầu trong chuỗi như "nounadjective"; undefined = không rõ (bỏ) */
function modernLabel(pos) {
  const p = (pos ?? '').toLowerCase();
  let best = { at: Infinity, label: undefined };
  for (const [needle, label] of MODERN_POS) {
    const at = p.indexOf(needle);
    // "phrasal verb" chứa "verb": ưu tiên khớp dài hơn khi cùng vị trí
    if (at !== -1 && (at < best.at || (at === best.at && label === null))) best = { at, label };
  }
  return best.label;
}

function summarizeModern(entry) {
  // Mỗi khối là một nghĩa lớn (VD bank¹ = bờ sông, bank² = ngân hàng).
  // Khối không ghi loại từ thường là nghĩa của thành ngữ ("cats" -> "mưa to") nên bỏ.
  const blocks = [];
  for (const d of entry.details ?? []) {
    const label = modernLabel(d.pos);
    if (!label) continue;
    const means = [];
    for (const m of d.means ?? []) {
      const t = cleanMeaning(String(m.mean ?? '').normalize('NFC'));
      if (t && !means.includes(t)) means.push(t);
    }
    if (means.length) blocks.push({ label, means });
  }
  if (blocks.length === 0) return null;

  // Lấy nghĩa đầu của mỗi khối, rồi thêm nghĩa thứ hai nếu còn ít hơn 3 nghĩa
  const picks = blocks.map((b) => [b.label, [b.means[0]]]);
  for (let i = 0; i < blocks.length && picks.reduce((n, p) => n + p[1].length, 0) < 3; i++) {
    if (blocks[i].means[1]) picks[i][1].push(blocks[i].means[1]);
  }
  // Gộp theo loại từ, giữ thứ tự xuất hiện
  const groups = [];
  for (const [label, ms] of picks) {
    const g = groups.find((x) => x.label === label);
    if (g) g.means.push(...ms.filter((m) => !g.means.includes(m)));
    else groups.push({ label, means: [...ms] });
  }
  const render = (gs) => gs.map((g) => `(${g.label}) ${g.means.join('; ')}`).join(' · ');
  let used = groups.slice(0, 4);
  while (used.length > 1 && render(used).length > MAX_MODERN_LEN) used = used.slice(0, -1);
  return render(used);
}

let modern = 0;
if (modernInput) {
  const data = JSON.parse(readFileSync(modernInput, 'utf8'));
  for (const group of Object.values(data)) {
    for (const [key, entry] of Object.entries(group)) {
      const word = key.trim().toLowerCase();
      if (!/^[a-z]+$/.test(word)) continue;
      const summary = summarizeModern(entry);
      if (summary) {
        if (!(word in dict)) total++;
        dict[word] = summary;
        modern++;
      }
    }
  }
  console.log(`en_vi_dic: ${modern} từ (ưu tiên hơn FVDP)`);
}

Object.assign(dict, OVERRIDES);

// ===== Phiên âm =====

const ARPA_VOWELS = {
  AA: 'ɑː', AE: 'æ', AH: 'ʌ', AO: 'ɔː', AW: 'aʊ', AY: 'aɪ', EH: 'e', ER: 'ɝː',
  EY: 'eɪ', IH: 'ɪ', IY: 'iː', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'uː',
};
/** nguyên âm không nhấn (số 0) */
const ARPA_UNSTRESSED = { AH: 'ə', ER: 'ɚ', IY: 'i', UW: 'u' };
const ARPA_CONSONANTS = {
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm',
  N: 'n', NG: 'ŋ', P: 'p', R: 'r', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j',
  Z: 'z', ZH: 'ʒ',
};
/** Cụm phụ âm có thể đứng đầu âm tiết, để đặt dấu nhấn ˈ đúng chỗ (com-ˈpu-ter) */
const ONSETS = new Set(
  [
    'P R', 'B R', 'T R', 'D R', 'K R', 'G R', 'F R', 'TH R', 'SH R',
    'P L', 'B L', 'K L', 'G L', 'F L', 'S L',
    'S P', 'S T', 'S K', 'S M', 'S N', 'S W', 'S F',
    'P Y', 'B Y', 'K Y', 'G Y', 'M Y', 'F Y', 'V Y', 'HH Y', 'N Y', 'L Y',
    'T W', 'D W', 'K W', 'G W', 'TH W',
    'S P R', 'S T R', 'S K R', 'S P L', 'S K W', 'S P Y', 'S K Y',
  ],
);

/** "K AH0 M P Y UW1 T ER0" -> "kəmˈpjuːtɚ" */
function arpabetToIpa(arpa) {
  const phones = arpa.trim().split(/\s+/).map((p) => {
    const m = /^([A-Z]+)([012])?$/.exec(p);
    return m ? { base: m[1], stress: m[2] } : null;
  });
  if (phones.some((p) => !p || !(p.base in ARPA_VOWELS || p.base in ARPA_CONSONANTS))) return null;
  const vowelCount = phones.filter((p) => p.stress !== undefined).length;
  const out = phones.map((p) =>
    p.stress === undefined
      ? ARPA_CONSONANTS[p.base]
      : p.stress === '0'
        ? (ARPA_UNSTRESSED[p.base] ?? ARPA_VOWELS[p.base])
        : ARPA_VOWELS[p.base],
  );
  // Chỉ đánh dấu nhấn chính (ˈ) cho từ nhiều âm tiết
  if (vowelCount > 1) {
    const i = phones.findIndex((p) => p.stress === '1');
    if (i > 0) {
      // lùi qua các phụ âm đứng trước nguyên âm được nhấn, lấy cụm đầu âm tiết dài nhất hợp lệ
      let start = i;
      while (start > 0 && phones[start - 1].stress === undefined) start--;
      let onset = i;
      for (let s = start; s < i; s++) {
        const cluster = phones.slice(s, i).map((p) => p.base).join(' ');
        if (s === i - 1 ? cluster !== 'NG' : ONSETS.has(cluster)) {
          onset = s;
          break;
        }
      }
      out.splice(onset, 0, 'ˈ');
    } else if (i === 0) {
      out.unshift('ˈ');
    }
  }
  return out.join('');
}

/** Phiên âm FVDP kiểu cũ ('kæt, tə'mɔrou, 'aiðə,(mỹ)...) -> IPA hiện nay; null nếu dữ liệu lỗi */
function fvdpToIpa(raw) {
  let t = raw.normalize('NFC').trim();
  t = t.split(/,\s*\(|;|\s\(|\|/)[0].trim(); // chỉ lấy cách đọc đầu tiên
  if (!t || !/^[a-zæðŋθʃʒʌəɑɒɔɳʤʧ':,.-]+$/.test(t)) return null; // có chữ Việt, khoảng trắng... = lỗi
  t = t
    .replace(/ʤ/g, 'dʒ')
    .replace(/ʧ/g, 'tʃ')
    .replace(/ɳ/g, 'ŋ')
    .replace(/g/g, 'ɡ')
    .replace(/,/g, '')
    .replace(/'/g, 'ˈ')
    .replace(/ou/g, '①')
    .replace(/ai/g, '②')
    .replace(/ei/g, '③')
    .replace(/au/g, '④')
    .replace(/ɔi/g, '⑤')
    .replace(/iə/g, '⑥')
    .replace(/uə/g, '⑦')
    .replace(/ə:/g, 'ɜː')
    .replace(/:/g, 'ː')
    .replace(/i(?!ː)/g, 'ɪ')
    .replace(/u(?!ː)/g, 'ʊ')
    .replace(/ɔ(?!ː)/g, 'ɒ')
    .replace(/①/g, 'əʊ')
    .replace(/②/g, 'aɪ')
    .replace(/③/g, 'eɪ')
    .replace(/④/g, 'aʊ')
    .replace(/⑤/g, 'ɔɪ')
    .replace(/⑥/g, 'ɪə')
    .replace(/⑦/g, 'ʊə');
  return t;
}

const ipa = {};
let fromCmu = 0;
let fromFvdp = 0;
if (cmuInput) {
  // Từ cần phiên âm: chỉ những từ chơi được (từ điển game)
  const { default: wordlist } = await import('wordlist-english');
  const wanted = new Set();
  for (const [key, words] of Object.entries(wordlist)) {
    if (!/\/\d+$/.test(key)) continue;
    for (const w of words) {
      const n = w.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      if (/^[a-z]+$/.test(n)) wanted.add(n);
    }
  }
  // Đọc dữ liệu CMU bằng regex (không chạy file JS tải về)
  const cmu = {};
  for (const line of readFileSync(cmuInput, 'utf8').split('\n')) {
    const m = /^\s*"([a-z]+)":\s*"([A-Z0-9 ]+)",?\s*$/.exec(line);
    if (m) cmu[m[1]] = m[2];
  }
  for (const w of wanted) {
    const fromC = cmu[w] ? arpabetToIpa(cmu[w]) : null;
    if (fromC) {
      ipa[w] = fromC;
      fromCmu++;
      continue;
    }
    const fromF = fvdpIpa[w] ? fvdpToIpa(fvdpIpa[w]) : null;
    if (fromF) {
      ipa[w] = fromF;
      fromFvdp++;
    }
  }
  console.log(`Phiên âm: ${fromCmu} từ CMU, ${fromFvdp} từ FVDP`);
}

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({ meanings: dict, ipa }));
console.log(`Đã ghi ${total} từ có nghĩa, ${Object.keys(ipa).length} từ có phiên âm vào ${output}`);
