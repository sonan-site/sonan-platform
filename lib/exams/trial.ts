/**
 * الاختبار التجريبي (`adr/0073`) كما ترسله دوالّه — منطقٌ خالص.
 *
 * المختبِر يعلّم بأسماء معايير الخصم بلا قيمها، والنتيجة درجةٌ ونسبة بحساب النهائي، والسليم، والأخطاء بأنواعها (`adr/0076`).
 */

export type TrialCriterion = {
  id: string;
  label: string;
  description: string | null;
  /** «لم يحفظ»: يُضغط مرةً عن كل حديثٍ منسي (adr/0085). */
  zeroes?: boolean;
};

export type TrialQuestion = {
  id: string;
  text: string;
  /** اسم النمط — يصف المطلوب، ولا صعوبة. */
  pattern: string | null;
  answer: string;
  openingWords: string | null;
  /** الفتح يُعدّ خطأً في هذا السؤال (التسميع) — بلا قيمة الخصم. */
  openingIsError: boolean;
  /** كم حديثاً يُطلب في السؤال (adr/0085). */
  hadiths: number;
  marked: boolean;
  /** المعلَّم بتكراره: المعيار المكرّر يتكرّر بعدد مراته. */
  marks: string[];
  opened: number[];
  /** معايير خاصة بهذا السؤال، فوق معايير البرنامج. */
  criteria: TrialCriterion[];
};

export type TrialResult = {
  total: number;
  marked: number;
  clean: number;
  unmarked: number;
  opened: number;
  /** درجة المعلَّم بحساب النهائي (adr/0076)، وأقصاها، ونسبتها؛ والنسبة فارغة إن لم يُعلَّم شيء. */
  score: number;
  maxScore: number;
  percent: number | null;
  errors: { label: string; count: number }[];
  /** الأسئلة التي فيها خطأ، بنص حديثها وأخطائها. */
  mistakes: { text: string; pattern: string | null; answer: string; opened: number; errors: { label: string; count: number }[] }[];
  /** «أحاديث تحتاج مراجعة» (adr/0083): ما عُلِّم «لم يحفظ»، بنصّه الصحيح، وحسابه كالنهائي (adr/0085). */
  review: { text: string; answer: string }[];
};

export type TrialState =
  | {
      status: "open";
      exam: string;
      attemptNo: number;
      maxAttempts: number;
      closesAt: string | null;
      index: number;
      criteria: TrialCriterion[];
      questions: TrialQuestion[];
    }
  | { status: "submitted"; exam: string; attemptNo: number; maxAttempts: number; result: TrialResult };

export type TrialStats = {
  eligible: number;
  participants: number;
  attempts: number;
  finished: number;
  byAttempts: { attempts: number; participants: number }[];
  marked: number;
  clean: number;
  opened: number;
  errors: { label: string; count: number }[];
};

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const opt = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function criteria(v: unknown): TrialCriterion[] {
  return Array.isArray(v)
    ? v.map((c) => {
        const r = rec(c);
        return { id: str(r.id), label: str(r.label), description: opt(r.description), zeroes: r.zeroes === true };
      })
    : [];
}

function errors(v: unknown): { label: string; count: number }[] {
  return Array.isArray(v) ? v.map((e) => ({ label: str(rec(e).label), count: num(rec(e).count) })) : [];
}

/** {معيار: مرات} ⟵ قائمةٌ بتكرارها. */
export function marksList(marks: unknown): string[] {
  return Object.entries(rec(marks)).flatMap(([id, n]) => Array.from({ length: Math.min(20, Math.max(0, num(n))) }, () => id));
}

export function parseTrialResult(raw: unknown): TrialResult {
  const r = rec(raw);
  return {
    total: num(r.total),
    marked: num(r.marked),
    clean: num(r.clean),
    unmarked: num(r.unmarked),
    opened: num(r.opened),
    score: num(r.score),
    maxScore: num(r.max_score),
    percent: r.percent === null || r.percent === undefined ? null : num(r.percent),
    errors: errors(r.errors),
    mistakes: Array.isArray(r.mistakes)
      ? r.mistakes.map((m) => {
          const x = rec(m);
          return { text: str(x.text), pattern: opt(x.pattern), answer: str(x.answer), opened: num(x.opened), errors: errors(x.errors) };
        })
      : [],
    review: Array.isArray(r.review)
      ? r.review.map((m) => {
          const x = rec(m);
          return { text: str(x.text), answer: str(x.answer) };
        })
      : [],
  };
}

export function parseTrialState(raw: unknown): TrialState {
  const r = rec(raw);
  const base = { exam: str(r.exam), attemptNo: num(r.attempt_no), maxAttempts: num(r.max_attempts) };
  if (r.status === "submitted") return { status: "submitted", ...base, result: parseTrialResult(r.result) };
  if (r.status !== "open" || !Array.isArray(r.questions)) throw new Error("trial state unknown");
  return {
    status: "open",
    ...base,
    closesAt: opt(r.closes_at),
    index: Math.max(1, num(r.index)),
    criteria: criteria(r.criteria),
    questions: r.questions.map((q) => {
      const x = rec(q);
      return {
        id: str(x.id),
        text: str(x.text),
        pattern: opt(x.pattern),
        answer: str(x.answer),
        openingWords: opt(x.opening_words),
        openingIsError: x.opening_is_error === true,
        hadiths: Math.max(1, num(x.hadiths)),
        marked: x.marked === true,
        marks: marksList(x.marks),
        opened: Array.isArray(x.opened) ? x.opened.map(num) : [],
        criteria: criteria(x.criteria),
      };
    }),
  };
}

export function parseTrialStats(raw: unknown): TrialStats {
  const r = rec(raw);
  return {
    eligible: num(r.eligible),
    participants: num(r.participants),
    attempts: num(r.attempts),
    finished: num(r.finished),
    byAttempts: Object.entries(rec(r.by_attempts))
      .map(([k, v]) => ({ attempts: num(k), participants: num(v) }))
      .sort((a, b) => a.attempts - b.attempts),
    marked: num(r.marked),
    clean: num(r.clean),
    opened: num(r.opened),
    errors: errors(r.errors),
  };
}
