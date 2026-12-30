import { formatNumber } from "@/lib/format";

/**
 * معايير تقييم الاختبار النهائي كما تُعلن للمشارك في دليله (`adr/0056`).
 * المصدر: «دليل المحكّم — ١٤٤٨هـ» (القسمان ٤ و٥). **نصٌّ في الكود لا في الإعدادات** — دَين `د-١٤`.
 */

/** عدد أسئلة النهائي بترتيب المسارات: الأول ← الخامس. */
export const QUESTIONS_BY_TRACK_ORDER = [10, 15, 20, 25, 30] as const;

/**
 * أسطر بطاقة «عدد الأسئلة»: المسار بعدده.
 * - **من الاختبار نفسه** حين تُضبط أعداد مساراته (adr/0078): المعلن هو ما يُسحب، والمسار بلا عدد يأخذ عدد الاختبار.
 * - **وإلا النص المعلن** بترتيب المسارات، ولا يُعرض إلا والمسارات بعدد الأعداد المعلنة — فالعدد يُربط بالموضع
 *   لا بالمعرّف، وإعادة ترتيبها أو أرشفة أحدها أو إضافة آخر تُنسب لمسارٍ عدد غيره (`د-١٤`).
 */
export function questionCountRows(
  tracks: readonly { id: string; name: string }[],
  exam: { questionCount: number; trackCounts: Record<string, number> } | null = null,
): { id: string; name: string; count: number }[] | null {
  if (exam && Object.keys(exam.trackCounts).length > 0) {
    return tracks.length ? tracks.map((t) => ({ id: t.id, name: t.name, count: exam.trackCounts[t.id] ?? exam.questionCount })) : null;
  }
  if (tracks.length !== QUESTIONS_BY_TRACK_ORDER.length) return null;
  return tracks.flatMap((t, i) => {
    const count = QUESTIONS_BY_TRACK_ORDER[i];
    return count === undefined ? [] : [{ id: t.id, name: t.name, count }];
  });
}

export type Deduction = { name: string; description: string; points: 1 | 0.5 | 0.25 };

/** المعايير مرتّبةً بقدر خصمها (adr/0076، ١٦ ديسمبر ٢٠٢٦): الفتح والتنبيه بحسب من صحّح، والتوقف عجزٌ بلا خطأ. */
export const DEDUCTIONS: readonly Deduction[] = [
  {
    name: "الفتح",
    description:
      "أن يغيّر المشارك معنى الحديث بزيادة كلمة أو نقصها أو إبدالها بكلمة بغير معناها، أو يخطئ في اسم الراوي (في غير أسئلة عزو الراوي)، فيقرأ له المحكّم الصواب",
    points: 1,
  },
  {
    name: "التوقف الطويل",
    description: "أن يقف المشارك عاجزاً عن الإكمال بلا خطأ، فينتظره المحكّم قدر العادة أو 10 ثوانٍ، ثم يقرأ له ما بعده",
    points: 1,
  },
  {
    name: "التردد أو التلعثم",
    description: "تكرار الكلمة أكثر من مرة، أو تردد واضح يقطع انسياب القراءة، أو توقف ثم مواصلة بنفسه قبل أن يُقرأ له",
    points: 0.5,
  },
  { name: "اللحن الجلي", description: "خطأ في حركات الإعراب بما يخل بالقواعد النحوية", points: 0.5 },
  { name: "التنبيه", description: "أن يخطئ المشارك فيقول له المحكّم «خطأ»، فيصحّحه بنفسه", points: 0.25 },
  {
    name: "اللحن الخفي",
    description: "خطأ في مخارج الحروف أو نطق الكلمات بطريقة غير فصيحة، دون تغيير المعنى",
    points: 0.25,
  },
  {
    name: "الإبدال بمرادف",
    description:
      "أن يضع مكان كلمة الحديث كلمة بمعناها، مثل «الطهور نصف الإيمان» مكان «شطر الإيمان». ربع في كل حالاته، ولا يُحسب معه تنبيه ولا فتح",
    points: 0.25,
  },
];

/**
 * «لم يحفظ» (adr/0083 · adr/0085): خارج الخصوم المعدودة، يخصم نصيب الحديث المنسي من درجة السؤال. والمحكّم
 * لا يختاره إلا إن عجز المشارك عن بدء الحديث بعد مفتاح البداية، أو لم يأتِ بجواب الإكمال أو العزو.
 */
export const NOT_MEMORIZED = {
  name: "لم يحفظ",
  description: "أن يعجز المشارك عن بدء الحديث حتى بعد أن يُقرأ عليه رأسه ويُنتظر 10 ثوانٍ، أو لا يكمل شيئاً في الإكمال، أو لا يذكر الراوي أو يذكر غيره في عزو الراوي. يُخصم نصيب الحديث من درجة السؤال، والسؤال كله إن كان حديثاً واحداً أو إكمالاً أو عزواً",
} as const;

/** نطاق أسئلة النهائي كما يُعلن في الدليل (adr/0083). */
export const FINAL_SCOPE_RULE = "أسئلته من خطة المسار كاملة، ولو تأهّل المشارك بأقل من إتمامها.";

/** مفتاح البداية: خارج المعايير، وخصمه من نمط السؤال. */
export const OPENING_KEY = {
  name: "مفتاح البداية",
  description: "أن يُقرأ على المشارك رأس الحديث لأنه عجز عن بدئه: بلا خصم في «ما بعده»، ودرجة في التسميع",
} as const;

const DEDUCTION_LABELS: Record<Deduction["points"], string> = { 1: "درجة", 0.5: "نصف درجة", 0.25: "ربع درجة" };

export const deductionLabel = (points: Deduction["points"]): string => DEDUCTION_LABELS[points];

export const CRITERIA_INTRO = "الاختبار النهائي شفهي حضوري أمام لجنة تحكيم، ويتدرّج عدد أسئلته بحسب المسار.";

export const DEDUCTIONS_INTRO = "لكل سؤال عشر درجات، وتُخصم منها الأخطاء الآتية:";

export const DEDUCTIONS_NOTE = "يُحسب الخصم لكل سؤال على حدة، ولكل خطأ خصمٌ واحد بحسب ما انتهى إليه.";

export const SCORING_STEPS: readonly string[] = [
  "درجة السؤال: عشر درجات ناقص الخصومات.",
  "درجتك عند المحكّم الواحد: مجموع درجات أسئلتك.",
  "درجتك النهائية: متوسط درجات المحكّمين.",
  "تُعتمد في النتيجة والجوائز النسبة المئوية لا الدرجة الخام.",
  "يُرتَّب المتسابقون تنازلياً في كل مسار.",
];

export const AWARD_INTRO = "لا تُمنح الجائزة إلا لمن اجتمع فيه شرطان معاً:";

/** شروط الجائزة — النسبة من إعداد الاختبار النهائي الحيّ (`awardPercentage`)، فلا تختلف عن شرط الأهلية المعلن. */
export function awardRules(awardPercentage: number): string[] {
  const pct = `${formatNumber(awardPercentage)}٪`;
  return [
    `أن يكون من العشرة الأوائل في مساره.`,
    `أن تبلغ نسبته ${pct} فأكثر.`,
  ];
}

/** ما يترتب على فقدان أحد الشرطين، وما يُفعل عند التساوي. */
export function awardNotes(awardPercentage: number): string[] {
  const pct = `${formatNumber(awardPercentage)}٪`;
  return [
    `من حقق ${pct} فأكثر ولم يكن من العشرة الأوائل فلا جائزة له.`,
    `من كان من العشرة الأوائل ولم يبلغ ${pct} فلا جائزة له.`,
    "عند التساوي في أيٍّ من المراكز العشرة الأولى، يُجرى اختبار شفهي إضافي للفصل بين المتساويين.",
  ];
}
