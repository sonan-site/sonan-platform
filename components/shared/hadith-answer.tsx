import { formatNumber } from "@/lib/format";
import { hadithBlocks, splitHead } from "@/lib/exams/opening";
import styles from "./hadith-answer.module.css";

/**
 * مربع السؤال (`adr/0076`): ما يقرؤه المحكّم أو المختبِر على المشارك، وحده في مربعه، لا يختلط بالجواب.
 */
export function QuestionBox({ text, pattern }: { text: string; pattern: string | null }) {
  return (
    <section className={styles.questionBox} aria-label="السؤال">
      <p className={styles.boxHead}>
        <span>اقرأ هذا على المشارك</span>
        {pattern ? <span className={styles.pattern}>{pattern}</span> : null}
      </p>
      <p className={styles.qText}>{text}</p>
    </section>
  );
}

/**
 * مربع الجواب (`adr/0076`): الأحاديث مرقّمة، ورأس كل حديث مظلَّلٌ في نصه — يقرؤه المحكّم إن عجز المشارك
 * عن بدئه، ويرصد ما وقع بمعايير الخصم. ولا زرّ فتح.
 */
export function AnswerBox({ answer, openingWords }: { answer: string; openingWords: string | null }) {
  return (
    <section className={styles.answerBox} aria-label="الجواب الصحيح">
      <p className={styles.boxHead}>
        <span>الجواب الصحيح — لا تقرأه عليه</span>
      </p>
      <HadithAnswer answer={answer} openingWords={openingWords} />
      {openingWords ? <p className={styles.hint}>المظلَّل رأس الحديث: تقرؤه إن عجز عن بدئه.</p> : null}
    </section>
  );
}

/** الجواب بأحاديثه، ورأس كل حديثٍ مظلَّلاً إن عُرف. */
export function HadithAnswer({ answer, openingWords }: { answer: string; openingWords: string | null }) {
  const blocks = hadithBlocks(answer, openingWords);
  if (blocks.length === 0) return null;
  const many = blocks.length > 1;
  return (
    <ol className={styles.list}>
      {blocks.map((b) => {
        const split = splitHead(b.text, b.key);
        return (
          <li key={b.index} className={styles.hadith}>
            {many ? (
              <span className={styles.num} aria-hidden="true">
                {formatNumber(b.index)}
              </span>
            ) : null}
            <p className={styles.text}>
              {split ? (
                <>
                  {split.before}
                  <mark className={styles.head}>{split.head}</mark>
                  {split.after}
                </>
              ) : (
                b.text
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
