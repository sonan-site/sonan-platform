import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * نص الحديث والسؤال في شاشتي المختبِر والمحكّم بخط نص الوحدة (س-٢١ · adr/0075).
 *
 * **العطب الذي أنشأ هذا الملف (١٦ ديسمبر ٢٠٢٦):** مربع الجواب المشترك نسي خطّه فرجع إلى خط المنصة (تجوّل)،
 * وهو لا يرسم ﵁ ولا ﵄، فاختفت من شاشة المختبِر. والفحص يقرأ قواعد الأنماط نفسها، فلا يمرّ مربعٌ بلا خطه.
 */

const css = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** جسم القاعدة لمحدِّدٍ واحد في ملف أنماط. */
function rule(source: string, selector: string): string {
  const at = source.search(new RegExp(`(^|\\n)\\${selector}\\s*\\{`));
  if (at === -1) return "";
  const open = source.indexOf("{", at);
  return source.slice(open + 1, source.indexOf("}", open));
}

const CASES: [string, string][] = [
  ["components/shared/hadith-answer.module.css", ".text"],
  ["app/(platform)/journey/[participantId]/exam/[examId]/exam.module.css", ".qText"],
  ["app/(platform)/judge/judge.module.css", ".qText"],
];

describe("خط نص الحديث والسؤال", () => {
  it.each(CASES)("**%s %s** بخط نص الوحدة", (file, selector) => {
    expect(rule(css(file), selector)).toMatch(/font-family:\s*var\(--font-unit-text\)/);
  });
});
