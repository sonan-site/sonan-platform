/**
 * حصص توزيع الصعوبة (`adr/0069`) — نظيرة `fn_difficulty_quotas` في القاعدة، للمعاينة في إعداد الاختبار.
 * والقاعدة مصدر الحقيقة، وبينهما اختبار تكافؤ (`difficulty-draw.db-test.ts`).
 *
 * لكل مستوى `floor(n × نسبته ÷ ١٠٠)`، والباقي واحدٌ لكل مستوى من الأصعب نزولاً مما نسبته فوق الصفر.
 */
export type Quotas = { easy: number; medium: number; hard: number };

export function difficultyQuotas(n: number, easy: number, medium: number, hard: number): Quotas | null {
  if (!Number.isInteger(n) || n <= 0 || easy + medium + hard !== 100) return null;
  if ([easy, medium, hard].some((p) => !Number.isInteger(p) || p < 0 || p > 100)) return null;
  const pct = [easy, medium, hard];
  const q = pct.map((p) => Math.floor((n * p) / 100));
  let rem = n - q[0]! - q[1]! - q[2]!;
  for (let i = 2; i >= 0 && rem > 0; i--) {
    if (pct[i]! > 0) {
      q[i]! += 1;
      rem -= 1;
    }
  }
  return { easy: q[0]!, medium: q[1]!, hard: q[2]! };
}

/** حصة المستوى على أنماطه بترتيبها (الأول الأصعب): بالتساوي، والزيادة للأصعب. */
export function splitLevel(quota: number, patterns: number): number[] {
  if (patterns <= 0) return [];
  const base = Math.floor(quota / patterns);
  const rem = quota % patterns;
  return Array.from({ length: patterns }, (_, i) => base + (i < rem ? 1 : 0));
}
