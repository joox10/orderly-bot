// Banned-word matching that survives the usual tricks: leetspeak (n1tr0, nitr9), Arabic chat
// digits (7 = ح, 3 = ع, 9 = ق / و ...), tatweel and diacritics (7ـساب), look-alike Cyrillic or
// fullwidth letters, zero-width characters, repeated letters and letters split by dots or spaces.
//
// `matcher(words)` compiles every banned word into one regular expression in which each letter
// is a class of everything that can stand in for it. Matching is "contains", like the basic filter.

// Invisible characters that only exist to break words up.
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u034F]/g;
const MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g; // Arabic diacritics, small marks, tatweel (NOT U+0660-0669: those are digits)

const HOMOGLYPHS = {
  // Cyrillic / Greek look-alikes -> Latin
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', і: 'i', у: 'y', к: 'k', н: 'h', м: 'm', т: 't', в: 'b', ѕ: 's', ј: 'j',
  α: 'a', ο: 'o', ν: 'v', ρ: 'p', ι: 'i', ε: 'e', τ: 't', κ: 'k',
  // Persian / Urdu forms -> Arabic
  ک: 'ك', ی: 'ي', ڤ: 'ف', پ: 'ب', چ: 'ج', گ: 'ك', ۀ: 'ه', ە: 'ه',
};

const ARABIC_INDIC = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

/** Same letters, one spelling: lower-case, NFKC, no invisibles/diacritics, Arabic variants unified. */
function fold(input) {
  let s = String(input).normalize('NFKC').toLowerCase().replace(INVISIBLE, '').replace(MARKS, '');
  s = s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (c) => ARABIC_INDIC[c]);
  s = s.replace(/[^\u0000-\u007f]/g, (c) => HOMOGLYPHS[c] ?? c);
  return s.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '2');
}

// What may stand in for a letter. Keys are folded letters.
const CLASSES = {
  // Arabic ('ء' is folded to '2', so hamza and alef both accept the digit 2)
  ا: 'ا2', ح: 'ح7', خ: 'خ5', ص: 'ص9', ض: 'ض9', ط: 'ط6', ظ: 'ظ6', ع: 'ع3', غ: 'غ8', ق: 'ق9', و: 'و9', '2': '2ا',
  // Latin
  a: 'a4@', b: 'b8', e: 'e3', g: 'g9', i: 'i1l!|', l: 'l1|i', o: 'o09', s: 's5$', t: 't7+', z: 'z2',
};

const escapeClass = (c) => c.replace(/[\\\]\[^-]/g, '\\$&');
const SEP = '[^\\p{L}\\p{N}]'; // anything that is not a letter or digit

function compile(word, { loose }) {
  const folded = fold(word).trim();
  if (!folded) return null;
  const gap = loose ? `${SEP}{0,2}` : '';
  const parts = [];
  for (const ch of [...folded]) {
    if (/\s/u.test(ch)) { parts.push(`${SEP}{0,3}`); continue; }
    const cls = CLASSES[ch];
    const body = cls ? `[${[...cls].map(escapeClass).join('')}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    parts.push(`${body}+`);
  }
  // join letters with the optional gap, collapsing the gap next to explicit spaces
  let src = '';
  parts.forEach((p, idx) => {
    if (idx > 0 && !parts[idx - 1].startsWith(SEP) && !p.startsWith(SEP)) src += gap;
    src += p;
  });
  return new RegExp(src, 'gu');
}

const cache = new Map();

/** @returns {(text: string) => string | undefined} the first banned word found in `text` */
function matcher(words) {
  const key = words.join('\n');
  let m = cache.get(key);
  if (m) return m;
  const rules = words
    .map((w) => ({ word: w, re: compile(w, { loose: [...fold(w).replace(/\s/g, '')].length >= 4 }) }))
    .filter((r) => r.re);
  m = (text) => {
    const t = fold(text);
    // A hit made only of digits/symbols ("50" for "so") is a price or a number, not a disguised word.
    return rules.find((r) => [...t.matchAll(r.re)].some((hit) => /\p{L}/u.test(hit[0])))?.word;
  };
  if (cache.size > 500) cache.clear();
  cache.set(key, m);
  return m;
}

module.exports = { fold, matcher };
