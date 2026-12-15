"use client";

import { formatNumber } from "@/lib/format";
import { hadithBlocks } from "@/lib/exams/opening";
import styles from "./hadith-answer.module.css";

/**
 * الجواب بأحاديثه (`adr/0073`) — لكل حديثٍ مفتاحه ملوّناً فوقه يقرؤه المحكّم أو المختبِر إن عجز المشارك،
 * وزرّ «فتحتُ عليه» لكل حديثٍ وحده. وسؤالٌ بلا مفاتيح يُعرض جوابه بلا زرّ: لا فتح فيه.
 * `onToggle` غائب = عرضٌ بلا تعليم (ورقةٌ معتمدة).
 */
export function HadithAnswer({
  answer,
  openingWords,
  opened,
  disabled,
  onToggle,
}: {
  answer: string;
  openingWords: string | null;
  opened: readonly number[];
  disabled?: boolean;
  onToggle?: (index: number) => void;
}) {
  const blocks = hadithBlocks(answer, openingWords);
  if (blocks.length === 0) return null;
  const many = blocks.length > 1;
  return (
    <ol className={styles.list}>
      {blocks.map((b) => {
        const on = opened.includes(b.index);
        return (
          <li key={b.index} className={`${styles.hadith} ${on ? styles.opened : ""}`}>
            {b.key ? <p className={styles.key}>{b.key}</p> : null}
            <p className={styles.text}>{b.text}</p>
            {b.key && onToggle ? (
              <button
                type="button"
                aria-pressed={on}
                className={`${styles.toggle} ${on ? styles.toggleOn : ""}`}
                disabled={disabled}
                onClick={() => onToggle(b.index)}
              >
                {on ? "فُتح عليه" : "فتحتُ عليه"}
                {many ? ` — الحديث ${formatNumber(b.index)}` : ""}
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
