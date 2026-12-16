/**
 * الجواب بأحاديثه ورؤوسها (`adr/0073`، `adr/0076`) — منطقٌ خالص لشاشتي المحكّم والمختبِر.
 *
 * «الجواب للمحكّم» أحاديث بينها سطرٌ فارغ، و«كلمات الفتح» سطرٌ لكل حديث بترتيبها. فيُعرض كل حديث
 * ورأسه مظلَّلاً في نصه، يقرؤه المحكّم إن عجز المشارك عن بدئه. والفتح يُرصد بمعايير الخصم لا بزرّ (`adr/0076`).
 */

export type HadithBlock = {
  /** رتبته في الجواب من ١ — بها يُسجَّل الفتح. */
  index: number;
  text: string;
  /** مفتاحه، أو لا شيء حين لا فتح في السؤال. */
  key: string | null;
};

/** أحاديث الجواب: كتلٌ بينها سطرٌ فارغ — كما تعدّها القاعدة (`fn_answer_blocks`). */
export function splitHadiths(answer: string): string[] {
  return answer
    .trim()
    .split(/\n[ \t\r]*\n/)
    .map((b) => b.trim())
    .filter((b) => b !== "");
}

/** الأحاديث بمفاتيحها. والمفاتيح الأقل من الأحاديث (بيانٌ قديم) تُترك لما لا مفتاح له. */
export function hadithBlocks(answer: string, openingWords: string | null): HadithBlock[] {
  const keys = (openingWords ?? "")
    .split("\n")
    .map((k) => k.trim())
    .filter((k) => k !== "");
  return splitHadiths(answer).map((text, i) => ({
    index: i + 1,
    text,
    key: keys[i] ?? null,
  }));
}

/** عدّ تكرار المعيار في قائمة المعلَّم: المكرّر يُعدّ مرات. */
export function countMarks(marked: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const id of marked) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}

/** إضافة مرةٍ للمعيار أو إنقاصها — والقائمة مرتّبة كما ترجعها القاعدة. */
export function bumpMark(marked: readonly string[], id: string, delta: 1 | -1): string[] {
  if (delta === 1) return [...marked, id].sort();
  const i = marked.indexOf(id);
  return i === -1 ? [...marked] : [...marked.slice(0, i), ...marked.slice(i + 1)];
}

/** نص الحديث مقسوماً حول رأسه: ما قبله (الإسناد)، والرأس، وما بعده. */
export type HeadSplit = { before: string; head: string; after: string };

/**
 * رأس الحديث (`adr/0076`): كلمات المتن من «كلمات الفتح» — ما بعد آخر قوسٍ « فيها، أو آخر كلمتين منها
 * إن لم يكن فيها قوس. ويُظلَّل في موضعه من نص الحديث. لا مفتاح، أو لم يوجد في النص = لا رأس.
 */
export function splitHead(text: string, key: string | null): HeadSplit | null {
  const k = (key ?? "").trim();
  if (k === "") return null;
  const quote = k.lastIndexOf("«");
  const head = (quote === -1 ? k.split(/\s+/).slice(-2).join(" ") : k.slice(quote + 1)).trim();
  if (head === "") return null;
  const from = quote === -1 ? 0 : Math.max(0, text.indexOf("«"));
  const at = text.indexOf(head, from);
  if (at === -1) return null;
  // مفتاحٌ قُصّ في وسط كلمة («مِنَ الصُّ») يُكمَل إلى آخرها في النص.
  let end = at + head.length;
  while (end < text.length && !/[\s،,.:؛«»]/.test(text[end]!)) end++;
  return { before: text.slice(0, at), head: text.slice(at, end), after: text.slice(end) };
}
