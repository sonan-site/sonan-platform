import { formatNumber } from "@/lib/format";
import { hadithBlocks, splitHead } from "@/lib/exams/opening";
import styles from "./hadith-answer.module.css";

/**
 * الجواب بأحاديثه لشاشتي المحكّم والمختبِر (`adr/0073` · `adr/0076`): مربعٌ «لك وحدك» بخلفيةٍ غير مربع السؤال،
 * وبين كل حديثين فاصل، ورأس كل حديثٍ مظلَّلٌ في موضعه يقرؤه المحكّم إن عجز المشارك عن بدئه. ولا زرّ فيه:
 * «مفتاح البداية» يُعدّ في مربع التقييم (زرّ «مفتاح البداية» في `marking.tsx`). وخطه خط نص الوحدة (س-٢١)، فتُرسم ﷺ و﵁.
 */
export function HadithAnswer({
  answer,
  openingWords,
  title = "الجواب: لك وحدك، لا تقرأه عليه",
}: {
  answer: string;
  openingWords: string | null;
  /** عنوان المربع — في نتيجة المشارك «النص الصحيح». */
  title?: string;
}) {
  const blocks = hadithBlocks(answer, openingWords);
  if (blocks.length === 0) return null;
  const many = blocks.length > 1;
  return (
    <section className={styles.box} aria-label="الجواب الصحيح">
      <p className={styles.title}>{title}</p>
      <ol className={styles.list}>
        {blocks.map((b) => {
          const parts = splitHead(b.text, b.key);
          return (
            <li key={b.index} className={styles.hadith}>
              {many ? <span className={styles.no}>الحديث {formatNumber(b.index)}</span> : null}
              <p className={styles.text}>
                {parts ? (
                  <>
                    {parts.before}
                    <mark className={styles.head}>{parts.head}</mark>
                    {parts.after}
                  </>
                ) : (
                  b.text
                )}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** عدد الأحاديث التي لها رأس — حدّ «مفتاح البداية» في السؤال. */
export function keyedCount(answer: string, openingWords: string | null): number {
  return hadithBlocks(answer, openingWords).filter((b) => b.key !== null).length;
}
