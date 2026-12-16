/**
 * رأس الحديث ومفتاح البداية (`adr/0073`، `adr/0076`) — منطقٌ خالص لشاشتي المحكّم والمختبِر.
 *
 * «الجواب للمحكّم» أحاديث بينها سطرٌ فارغ، و«كلمات الفتح» سطرٌ لكل حديث بترتيبها. فيُعرض كل حديث
 * ومفتاحه فوقه ملوّناً يقرؤه المحكّم إن عجز المشارك، ويُعلَّم «فُتح عليه» لكل حديثٍ وحده.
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
  return splitHadiths(answer).map((text, i) => ({ index: i + 1, text, key: keys[i] ?? null }));
}

/**
 * الحديث مقسوماً حول رأسه ليُظلَّل في موضعه (adr/0076): أول ظهورٍ لكلمات الرأس بعد ﷺ، وإلا أول ظهورٍ في نصه.
 * والرأس الذي لا يوجد في النص لا يُظلَّل، فلا يُعرض للمختبِر ما ليس في الحديث.
 */
export function splitHead(text: string, key: string | null): { before: string; head: string; after: string } | null {
  if (!key) return null;
  // الرأس من المتن بعد ذكر النبي ﷺ، فيُطلب بعده أولاً: كلمتاه قد تقعان في الإسناد قبله.
  const after = text.indexOf("ﷺ");
  let at = after === -1 ? -1 : text.indexOf(key, after);
  if (at === -1) at = text.indexOf(key);
  if (at === -1) return null;
  return { before: text.slice(0, at), head: key, after: text.slice(at + key.length) };
}

/** عدد مرات «مفتاح البداية» ⟵ رتب الأحاديث كما تخزّنها القاعدة (الأول فالأول، حتى عدد ما له رأس). */
export function openedFromCount(count: number, withKeys: number): number[] {
  const n = Math.max(0, Math.min(count, withKeys));
  return Array.from({ length: n }, (_, i) => i + 1);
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

/** قلب فتح حديثٍ في القائمة المرتّبة. */
export function toggleOpened(opened: readonly number[], index: number): number[] {
  return opened.includes(index) ? opened.filter((x) => x !== index) : [...opened, index].sort((a, b) => a - b);
}
