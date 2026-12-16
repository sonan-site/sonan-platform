"use client";

import { formatNumber } from "@/lib/format";
import styles from "./marking.module.css";

/**
 * أدوات التقييم المشتركة بين شاشتي المختبِر والمحكّم (`adr/0076`): زرّ معيارٍ يعدّ مرات وقوعه وبجانبه
 * زرّ الإنقاص، والأزرار كلها بمقاسٍ واحد في شبكة؛ وزرّ «معايير التحكيم» تُطوى فيه التعريفات.
 */
export function CountButton({
  label,
  hint,
  count,
  max,
  disabled,
  onAdd,
  onLess,
}: {
  label: string;
  /** ما يُلحق بالاسم في شاشة المحكّم (قيمة الخصم)، ولا يُعرض للمختبِر. */
  hint?: string;
  count: number;
  max: number;
  disabled?: boolean;
  onAdd: () => void;
  onLess: () => void;
}) {
  return (
    <span className={styles.cell}>
      <button
        type="button"
        aria-pressed={count > 0}
        className={`${styles.add} ${count > 0 ? styles.on : ""}`}
        disabled={disabled || count >= max}
        onClick={onAdd}
      >
        <span>{label}</span>
        {hint ? <span className={styles.hint} dir="ltr">{hint}</span> : null}
        {count > 0 ? <span className={styles.count}>×{formatNumber(count)}</span> : null}
      </button>
      <button
        type="button"
        className={styles.less}
        disabled={disabled || count === 0}
        aria-label={`أنقص «${label}» مرة`}
        onClick={onLess}
      >
        −
      </button>
    </span>
  );
}

/** «معايير التحكيم»: زرٌّ ظاهر تُطوى فيه التعريفات، يفتحها المختبِر أو المحكّم متى نسي، ولا يمسّ التعليم. */
export function CriteriaGuide({ criteria }: { criteria: readonly { id: string; label: string; description: string | null }[] }) {
  const described = criteria.filter((c) => c.description);
  if (described.length === 0) return null;
  return (
    <details className={styles.guide}>
      <summary>معايير التحكيم</summary>
      <dl>
        {described.map((c) => (
          <div key={c.id}>
            <dt>{c.label}</dt>
            <dd>{c.description}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.rule}>لكل خطأ خصمٌ واحد بحسب ما انتهى إليه. وكل خطأ نبّه عليه أو اقرأ له الصواب، ولا تتركه يمر.</p>
    </details>
  );
}
