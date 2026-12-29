import { formatNumber } from "@/lib/format";

/**
 * ورقة تقييم المحكّم كما يُرسلها `fn_judge_sheet` (`adr/0048`).
 * الأسئلة بجوابها للمحكّم، ومعايير الخصم لكل سؤال، وما علّمه هو.
 */

/** `archived`: مؤرشفٌ بقي ظاهراً لأنه معلَّمٌ عليه — لا خصمٌ خفي (الهجرة ٠٨٧). */
export type SheetCriterion = {
  id: string;
  label: string;
  value: number;
  archived: boolean;
  description: string | null;
  /** «لم يحفظ» (adr/0085): كل مرةٍ منه تخصم نصيب حديثٍ من درجة السؤال، والسؤال كله إن كان حديثاً واحداً. */
  zeroes: boolean;
};

export type SheetQuestion = {
  id: string;
  text: string;
  answer: string;
  score: number;
  /** اسم نمط السؤال (`adr/0069`) — يصف المطلوب منه، لا صعوبته. */
  pattern: string | null;
  evaluated: boolean;
  /** المعلَّم — والمعيار المكرّر يتكرّر بعدد مراته (`adr/0073`). */
  marked: string[];
  /** مفتاح كل حديث سطراً، أو لا شيء حين لا فتح في السؤال (`adr/0073`). */
  openingWords: string | null;
  /** خصم الحديث المفتوح من نمطه، أو لا شيء = الفتح بلا خصم. */
  openingDeduction: number | null;
  /** رتب الأحاديث المفتوحة (من ١). */
  opened: number[];
  /** كم حديثاً يُطلب في السؤال (adr/0085) — تُقسم عليه درجته حين يُنسى بعضها. */
  hadiths: number;
  criteria: SheetCriterion[];
};

export type JudgeSheet = {
  participant: { name: string; registrationNo: number | null };
  approved: boolean;
  total: number;
  max: number;
  questions: SheetQuestion[];
};

const num = (v: unknown) => Number(v ?? 0);

export function parseSheet(raw: unknown): JudgeSheet {
  if (!raw || typeof raw !== "object") throw new Error("sheet missing");
  const r = raw as Record<string, unknown>;
  const p = (r.participant ?? {}) as Record<string, unknown>;
  if (!Array.isArray(r.questions)) throw new Error("sheet questions missing");
  return {
    participant: {
      name: String(p.name ?? ""),
      registrationNo: p.registration_no === null || p.registration_no === undefined ? null : num(p.registration_no),
    },
    approved: r.approved === true,
    total: num(r.total),
    max: num(r.max),
    questions: (r.questions as Record<string, unknown>[]).map((q) => ({
      id: String(q.id),
      text: String(q.text ?? ""),
      answer: String(q.answer ?? ""),
      score: num(q.score),
      pattern: typeof q.pattern === "string" && q.pattern !== "" ? q.pattern : null,
      evaluated: q.evaluated === true,
      marked: Array.isArray(q.marked) ? (q.marked as unknown[]).map(String) : [],
      openingWords: typeof q.opening_words === "string" && q.opening_words !== "" ? q.opening_words : null,
      openingDeduction: q.opening_deduction === null || q.opening_deduction === undefined ? null : num(q.opening_deduction),
      opened: Array.isArray(q.opened) ? (q.opened as unknown[]).map(num) : [],
      hadiths: Math.max(1, num(q.hadiths)),
      criteria: Array.isArray(q.criteria)
        ? (q.criteria as Record<string, unknown>[]).map((c) => ({
            id: String(c.id),
            label: String(c.label ?? ""),
            value: num(c.value),
            archived: c.archived === true,
            zeroes: c.zeroes === true,
            description: typeof c.description === "string" && c.description !== "" ? c.description : null,
          }))
        : [],
    })),
  };
}

/**
 * درجة سؤالٍ عند المحكّم: نصيب ما حُفظ من أحاديثه، ناقصاً قيمة كل معيارٍ بعدد مراته وخصم كل حديثٍ مفتوح،
 * لا تنزل عن صفر. ومفتاح الحديث المنسي لا يُخصم معه — كالقاعدة (`fn_question_points`، adr/0085).
 */
export function questionScore(q: SheetQuestion): number {
  const zeroes = new Set(q.criteria.filter((c) => c.zeroes).map((c) => c.id));
  const forgotten = q.marked.filter((id) => zeroes.has(id)).length;
  if (forgotten >= q.hadiths) return 0;
  const value = new Map(q.criteria.map((c) => [c.id, c.value]));
  const off =
    q.marked.reduce((s, id) => s + (zeroes.has(id) ? 0 : (value.get(id) ?? 0)), 0) +
    (q.openingDeduction ?? 0) * Math.max(0, q.opened.length - forgotten);
  return Math.max(0, (q.score * (q.hadiths - forgotten)) / q.hadiths - off);
}

/** ما يُكتب على زر «لم يحفظ»: السؤال كله لحديثٍ واحد، ونصيب الحديث لما فوقه. */
export function forgottenHint(q: Pick<SheetQuestion, "score" | "hadiths">): string {
  return q.hadiths > 1 ? `−${formatNumber(roundPoints(q.score / q.hadiths))} لكل حديث` : "السؤال صفر";
}

/** الدرجة للعرض بمنزلتين: الأنصبة كسورٌ (10 ÷ 3)، والحساب يبقى بلا تقريب. */
export const roundPoints = (n: number): number => Math.round(n * 100) / 100;
