import wordlist from 'wordlist-english';

/**
 * Từ điển tiếng Anh lấy từ bộ SCOWL (gói npm wordlist-english).
 * Gộp các biến thể Mỹ / Anh / Canada / Úc nên "color" và "colour" đều hợp lệ.
 * Đã có sẵn dạng số nhiều và chia động từ (cats, running, went...).
 */

const LEVELS = [10, 20, 35, 40, 50, 55, 60, 70];
const DIALECTS = ['english', 'english/american', 'english/british', 'english/canadian', 'english/australian'];

export interface Dictionary {
  has(word: string): boolean;
  readonly size: number;
}

/** Bỏ dấu (café -> cafe) và đưa về chữ thường. */
export function normalizeWord(raw: string): string {
  return raw.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function createDictionary(words: Iterable<string>): Dictionary {
  const set = new Set<string>();
  for (const w of words) {
    const n = normalizeWord(w.trim());
    if (/^[a-z]+$/.test(n)) set.add(n);
  }
  return {
    has: (word: string) => set.has(word),
    get size() {
      return set.size;
    },
  };
}

export function loadDictionary(maxLevel = 70, extraWords: string[] = []): Dictionary {
  const all: string[] = [];
  for (const dialect of DIALECTS) {
    for (const level of LEVELS) {
      if (level > maxLevel) continue;
      const words = wordlist[`${dialect}/${level}`];
      if (words) all.push(...words);
    }
  }
  all.push(...extraWords);
  return createDictionary(all);
}
