import { formatNumber } from "@/lib/format";
import styles from "./criteria-guide.module.css";

export type GuideCriterion = {
  id: string;
  label: string;
  description: string | null;
  value?: number | null;
};

/** «درجة» و«نصف» و«ربع» كما في دليل المشارك، وما سواها رقماً. */
function valueText(v: number): string {
  if (v === 1) return "درجة";
  if (v === 0.5) return "نصف درجة";
  if (v === 0.25) return "ربع درجة";
  return `${formatNumber(v)} درجة`;
}

/** القاعدة التي تجمع المعايير (`adr/0075`). */
export const ONE_DEDUCTION = "لكل خطأ خصمٌ واحد بحسب ما انتهى إليه: صحّح بنفسه بعد «خطأ» فتنبيه، وعجز فقُرئ عليه ففتحٌ أو توقف.";

/** المعايير بأسمائها وقيمها وشرحها — قائمةٌ ظاهرة (قبل الاختبار) أو داخل «معايير التحكيم». */
export function CriteriaList({ criteria }: { criteria: readonly GuideCriterion[] }) {
  return (
    <>
      <dl className={styles.list}>
        {criteria.map((c) => (
          <div key={c.id} className={styles.item}>
            <dt>
              <span>{c.label}</span>
              {typeof c.value === "number" ? <span className={styles.value}>{valueText(c.value)}</span> : null}
            </dt>
            {c.description ? <dd>{c.description}</dd> : null}
          </div>
        ))}
      </dl>
      <p className={styles.rule}>{ONE_DEDUCTION}</p>
    </>
  );
}

/**
 * «معايير التحكيم» (`adr/0076`، س-٢٤): زرٌّ ظاهر تُخفى فيه التفاصيل، يرجع إليه المحكّم أو المختبِر
 * أثناء الاختبار إن نسي معنى معيار — ولا يمسّ شيئاً مما رصده.
 */
export function CriteriaGuide({ criteria }: { criteria: readonly GuideCriterion[] }) {
  if (criteria.length === 0) return null;
  return (
    <details className={styles.guide}>
      <summary>معايير التحكيم</summary>
      <CriteriaList criteria={criteria} />
    </details>
  );
}
