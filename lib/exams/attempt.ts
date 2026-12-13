/**
 * حالة محاولة الاختبار عن بعد كما يُرسلها `fn_attempt_state` (`adr/0048` · `adr/0070`).
 * والصحيح لا يصل المتصفح أبداً: الخيارات معرّفٌ ونصّ، ونص الحديث يُجلب بزرّه وحده.
 *
 * منذ `adr/0070`: الورقة كلها تصل مرةً عند الفتح، والجواب يرجع حالةً خفيفة بلا أسئلة
 * (`questions` فارغة)، فالشاشة تُبقي ورقتها وتأخذ من الردّ العدّ والوقت.
 */

export type AttemptQuestion = {
  id: string;
  text: string;
  type: "single" | "multiple" | "true_false";
  /** للسؤال نص حديثٍ يظهر بزرّه. */
  hasText: boolean;
  /** اختيار المشارك المحفوظ — فارغ = لم يُجب. */
  selected: string[];
  options: { id: string; text: string }[];
};

/** `late`: الخادم رفض الجواب لانقضاء الوقت أو لسؤالٍ خارج الورقة — فيُقال للمشارك. */
export type AttemptState = (
  | {
      status: "open";
      exam: string;
      attemptNo: number;
      /** آخر سؤالٍ عُرض، من ١. */
      index: number;
      total: number;
      answered: number;
      /** فارغ = اختبارٌ بلا زمن. */
      secondsLeft: number | null;
      secondsTotal: number | null;
      /** فارغة في ردّ الجواب: الورقة عند الشاشة من فتحها. */
      questions: AttemptQuestion[];
    }
  | {
      status: "submitted";
      exam: string;
      attemptNo: number;
      score: number;
      max: number;
      percent: number;
      passed: boolean;
      passPercentage: number;
    }
) & { late?: boolean };

const num = (v: unknown) => Number(v ?? 0);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

function question(raw: unknown): AttemptQuestion {
  const q = raw as Record<string, unknown> | null;
  if (!q || typeof q.id !== "string") throw new Error("attempt question missing");
  return {
    id: q.id,
    text: String(q.text ?? ""),
    type: q.type === "multiple" ? "multiple" : q.type === "true_false" ? "true_false" : "single",
    hasText: q.has_text === true,
    selected: strings(q.selected),
    options: Array.isArray(q.options)
      ? (q.options as Record<string, unknown>[]).map((o) => ({ id: String(o.id), text: String(o.text ?? "") }))
      : [],
  };
}

/** يقرأ ردّ القاعدة ويرفض غير المتوقَّع — فلا تعرض الشاشة نصف حالة. */
export function parseAttemptState(raw: unknown): AttemptState {
  if (!raw || typeof raw !== "object") throw new Error("attempt state missing");
  const r = raw as Record<string, unknown>;
  const late = r.late === true ? { late: true } : {};
  if (r.status === "submitted") {
    return {
      ...late,
      status: "submitted",
      exam: String(r.exam ?? ""),
      attemptNo: num(r.attempt_no),
      score: num(r.score),
      max: num(r.max),
      percent: num(r.percent),
      passed: r.passed === true,
      passPercentage: num(r.pass_percentage),
    };
  }
  if (r.status !== "open") throw new Error("attempt state unknown");
  if (typeof r.total !== "number" && typeof r.total !== "string") throw new Error("attempt total missing");
  return {
    ...late,
    status: "open",
    exam: String(r.exam ?? ""),
    attemptNo: num(r.attempt_no),
    index: num(r.index),
    total: num(r.total),
    answered: num(r.answered),
    secondsLeft: numOrNull(r.seconds_left),
    secondsTotal: numOrNull(r.seconds_total),
    questions: Array.isArray(r.questions) ? r.questions.map(question) : [],
  };
}

/** «١٢:٠٥» أو «١٠٠:٠٠» — الدقائق كاملةً ولو تجاوزت الساعة، فلا يلتبس العدّاد بساعة اليوم. */
export function clockText(seconds: number, format: (n: number) => string): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${format(mm)}:${format(Math.floor(ss / 10))}${format(ss % 10)}`;
}

/** «١٠٠ دقيقة» أو «٩٠ ثانية» للتعليمات. */
export function durationText(seconds: number, format: (n: number) => string): string {
  if (seconds % 60 === 0) {
    const m = seconds / 60;
    if (m === 1) return "دقيقة واحدة";
    if (m === 2) return "دقيقتان";
    return m <= 10 ? `${format(m)} دقائق` : `${format(m)} دقيقة`;
  }
  return seconds <= 10 ? `${format(seconds)} ثوانٍ` : `${format(seconds)} ثانية`;
}
