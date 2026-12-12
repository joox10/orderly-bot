const assert = require('assert');
const { matcher, fold } = require('../src/utils/textmatch');
const hit = (words, text) => matcher(words)(text);
const yes = (w, t) => assert(hit([w], t), `should match: "${t}" vs "${w}"`);
const no = (w, t) => assert(!hit([w], t), `should NOT match: "${t}" vs "${w}"`);
// user's examples
yes('nitro', 'n1tr0'); yes('nitro', 'nitr9'); yes('nitro', 'N I T R O'); yes('nitro', 'n.i.t.r.o'); yes('nitro', 'niiiitro'); yes('nitro', 'nіtrо'); yes('nitro', 'ｎｉｔｒｏ'); yes('nitro', 'ni​tro');
yes('نيترو', 'نيتر9'); yes('نيترو', 'نيتر٩'); yes('بوت', 'ب9ت'); yes('بوت', 'بـ9ت'); yes('حساب', '7ـساب'); yes('حساب', '7ساب'); yes('حساب', 'حـــســاب'); yes('حساب', 'حسَابٌ');
yes('عميل', '3ميل'); yes('خدمة', '5دمه'); yes('قروب', '9روب'); yes('غش', '8ش'); yes('طلب', '6لب'); yes('أمان', '2مان'); yes('امان', 'أمان'); yes('سعيد', 'سـ3ـيد');
yes('حساب لي', 'بيع 7ـساب لي'); yes('free nitro', 'fr33 n1tr0'); yes('free nitro', 'freenitro');
// plain matches still work
yes('nitro', 'selling nitro now'); yes('حساب', 'عندي حساب للبيع');
// no false positives on ordinary text
no('nitro', 'nitrate fertilizer is great'.replace('nitrate', 'natrate')); no('nitro', 'a night in town'); no('حساب', 'كتاب جميل'); no('بوت', 'بيت جميل'); no('بوت', 'ب ت'); no('nitro', 'tro nin'); no('nitro', 'n i t'); 
// short words: no gap tolerance (so "a n d" does not trigger "and"-like short words), but leetspeak still works
no('cat', 'c a t'); no('ban', 'b a n'); yes('ban', 'b4n'); yes('بوت', 'ب و ت'.replace(/ /g, '')); no('بوت', 'ب و ت');
no('so', 'price 50 usd'); no('sos', '505'); no('حق', 'السعر 99'); no('go', 'order #90'); yes('go', 'g0');
// repeated letters, mixed case, empty input
yes('scam', 'SSSCCCAAAM'); assert.equal(hit(['nitro'], ''), undefined); assert.equal(hit([], 'nitro'), undefined); assert.equal(hit(['', '   '], 'x'), undefined);
// returns the original word
assert.equal(hit(['foo', 'Nitro'], 'n1tr0 here'), 'Nitro');
// regex-special characters in banned words are safe
yes('a+b', 'xa+bx'); yes('(test)', '(test)'); assert.doesNotThrow(() => hit(['[', '*', '\\', '?'], 'anything'));
// fold sanity
assert.equal(fold('أإآ'), 'ااا'); assert.equal(fold('٣'), '3');
// perf: 100 words x 2000 chars
const words = Array.from({ length: 100 }, (_, i) => `word${i}abc`); const text = 'lorem ipsum dolor sit amet '.repeat(75);
const m = matcher(words); const t0 = Date.now(); for (let i = 0; i < 200; i++) m(text); const per = (Date.now() - t0) / 200;
console.log('smart matcher tests passed; ms per 2000-char message vs 100 words:', per.toFixed(2)); assert(per < 20);
