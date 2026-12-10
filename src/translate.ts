import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tra nghĩa tiếng Việt cho từ tiếng Anh.
 * Dữ liệu: data/vi-dict.json, gộp từ 2 từ điển Anh-Việt (xem scripts/build-vi-dict.mjs):
 * ưu tiên en_vi_dic (2022, nghĩa hiện đại), thiếu thì lấy Free Vietnamese Dictionary Project.
 *
 * Từ điển chỉ có dạng gốc, nên "cats", "running", "happier"... được đưa về
 * "cat", "run", "happy" rồi mới tra. Từ như "went" trỏ sang "go".
 */

export interface Translation {
  /** phiên âm IPA của chính từ đó (VD "kəmˈpjuːtɚ") */
  ipa?: string;
  /** từ tìm thấy nghĩa (có thể là dạng gốc, VD cats -> cat) */
  headword?: string;
  /** phiên âm của từ gốc, dùng khi chính từ đó không có phiên âm */
  headwordIpa?: string;
  /** nghĩa tiếng Việt; không có nếu từ điển chưa có từ này */
  meaning?: string;
}

export interface Translator {
  /** Luôn trả về object; các trường trống nếu không tra được */
  lookup(word: string): Translation;
}

/** Các dạng gốc có thể có của một từ, theo thứ tự ưu tiên (chính nó đứng đầu). */
export function lemmaCandidates(word: string): string[] {
  const out = [word];
  const add = (w: string) => {
    if (w.length >= 2 && !out.includes(w)) out.push(w);
  };
  const undouble = (s: string) => (s.length >= 3 && s[s.length - 1] === s[s.length - 2] ? s.slice(0, -1) : null);
  const ends = (suffix: string) => word.length > suffix.length + 1 && word.endsWith(suffix);
  const base = (suffix: string) => word.slice(0, -suffix.length);

  if (ends('men')) add(base('men') + 'man'); // businessmen -> businessman
  if (ends('ies')) add(base('ies') + 'y'); // babies -> baby
  if (ends('ves')) {
    add(base('ves') + 'f'); // wolves -> wolf
    add(base('ves') + 'fe'); // knives -> knife
  }
  if (ends('es')) add(base('es')); // boxes -> box
  if (ends('s') && !ends('ss')) add(base('s')); // cats -> cat
  if (ends('ied')) add(base('ied') + 'y'); // carried -> carry
  if (ends('ed')) {
    add(base('ed')); // jumped -> jump
    add(base('d')); // baked -> bake
    const u = undouble(base('ed')); // stopped -> stop
    if (u) add(u);
  }
  if (ends('ing')) {
    const s = base('ing');
    add(s); // jumping -> jump
    add(s + 'e'); // making -> make
    const u = undouble(s); // running -> run
    if (u) add(u);
    if (s.endsWith('y')) add(s.slice(0, -1) + 'ie'); // lying -> lie
  }
  if (ends('ier')) add(base('ier') + 'y'); // happier -> happy
  if (ends('iest')) add(base('iest') + 'y'); // happiest -> happy
  if (ends('er')) {
    add(base('er')); // faster -> fast
    add(base('r')); // nicer -> nice
    const u = undouble(base('er')); // bigger -> big
    if (u) add(u);
  }
  if (ends('est')) {
    add(base('est'));
    add(base('st'));
    const u = undouble(base('est'));
    if (u) add(u);
  }
  if (ends('ily')) add(base('ily') + 'y'); // happily -> happy
  if (ends('ly')) add(base('ly')); // quickly -> quick

  // chính tả Anh-Anh: realise -> realize, colour -> color
  for (const w of [...out]) {
    add(w.replace(/is(e|ed|es|ing|ation|ations|er|ers)$/, 'iz$1'));
    add(w.replace(/our$/, 'or'));
  }
  return out;
}

const has = (obj: Record<string, string>, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/**
 * @param meanings từ -> nghĩa tiếng Việt ("→go" nghĩa là xem từ "go")
 * @param ipa từ -> phiên âm IPA (không có dấu "/")
 */
export function createTranslator(meanings: Record<string, string>, ipa: Record<string, string> = {}): Translator {
  const getMeaning = (w: string) => (has(meanings, w) ? meanings[w] : undefined);
  const getIpa = (w: string) => (has(ipa, w) ? ipa[w] : undefined);
  return {
    lookup(word: string): Translation {
      const result: Translation = { ipa: getIpa(word) };
      for (const candidate of lemmaCandidates(word)) {
        let headword = candidate;
        let meaning = getMeaning(headword);
        // "went" -> "→go": đi theo liên kết (tối đa 3 bước)
        for (let hops = 0; meaning?.startsWith('→') && hops < 3; hops++) {
          headword = meaning.slice(1);
          meaning = getMeaning(headword);
        }
        if (meaning && !meaning.startsWith('→')) {
          return { ...result, headword, headwordIpa: getIpa(headword), meaning };
        }
      }
      return result;
    },
  };
}

export function loadTranslator(file = join(__dirname, '..', 'data', 'vi-dict.json')): Translator {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as
      | { meanings: Record<string, string>; ipa?: Record<string, string> }
      | Record<string, string>;
    if (typeof data.meanings === 'object') {
      const d = data as { meanings: Record<string, string>; ipa?: Record<string, string> };
      return createTranslator(d.meanings, d.ipa ?? {});
    }
    return createTranslator(data as Record<string, string>);
  } catch (err) {
    console.warn(`[translate] Không đọc được ${file}, bot sẽ không dịch nghĩa.`, err);
    return { lookup: () => ({}) };
  }
}
