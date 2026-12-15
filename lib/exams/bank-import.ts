import { splitHadiths } from "./opening";
import { toLatinDigits } from "@/lib/format";
import { normalizeName } from "@/lib/plans/import";

/**
 * استيراد بنك الأسئلة (`adr/0048`) — منطق خالص بلا قاعدة.
 *
 * **قالبٌ ثابت لا تعيين أعمدة:** خلافاً للخطة (`adr/0042`)، ملف الأسئلة يُعدّه
 * فريق الجمعية من قالبٍ تنزّله المنصة، فالأعمدة معروفة بعناوينها. والعنوان
 * يُطابَق بلا تشكيل ولا «ال»، وترتيب الأعمدة حرّ.
 *
 * **والاستعمال إلزامي** (أ٥): عن بعد · شفهي · كلاهما. الشفهي سؤالٌ مفتوح بلا
 * خيارات وجوابه للمحكّم إلزامي؛ و«كلاهما» لسؤالٍ يقوم نصّه وحده بلا خياراته
 * (قرار الراعي ١٢ أكتوبر) — فالمحكّم يقرؤه شفهياً كما هو.
 *
 * يُخرج صفوفاً بصيغة `fn_save_question`، وكل خطأ برقم سطره في الملف (١ العناوين).
 * والقاعدة تُعيد الفحص كلّه — هذا لأن يرى المُعِدّ أخطاءه كلها مرّة، لا أولها.
 *
 * **والنمط والأصل اختياريان** (`adr/0069`): النمط باسمه من أنماط البرنامج، والأصل
 * بمعرّفٍ يكتبه المُعِدّ في الملف نفسه لا برقم سطر — فالفرز في Excel يغيّر الأرقام
 * بصمت. والقالب القديم بلا الأعمدة الثلاثة مقبول.
 */

export type BankUsage = "remote" | "oral" | "both";

export type BankRow = {
  track_id: string | null;
  usage: BankUsage;
  unit_sequence: number;
  text: string;
  type: "single" | "multiple" | "true_false" | "open";
  score: number;
  answer: string;
  tf_answer?: "صح" | "خطأ";
  options: { text: string; correct: boolean }[];
  /** نمط السؤال (`adr/0069`)؛ فارغ = بلا نمط. */
  pattern_id?: string | null;
  /** أصل السؤال التابع — من نموذج السؤال. والملف يشير إليه بـ`parent_ref`. */
  parent_question_id?: string | null;
  /** معرّف السؤال في الملف، ليُشار إليه أصلاً. */
  ref?: string;
  /** معرّف أصله في الملف. */
  parent_ref?: string;
  /** مفتاح كل حديثٍ في الجواب، سطرٌ لكل حديث (adr/0073). */
  opening_words?: string;
  /** أحاديث السؤال كلها بأرقام وحداتها — لمنع سؤالين متداخلين في ورقة (adr/0073). */
  unit_sequences?: number[];
};

export type BankPattern = { id: string; name: string };

export type BankImport = { ok: true; rows: BankRow[] } | { ok: false; errors: string[] };

const MAX_OPTIONS = 6;
/** حدّا الخيار والجواب كما في القاعدة (adr/0070): باقي الحديث كاملاً، وأحاديث السؤال كلها. */
export const OPTION_MAX = 2000;
export const ANSWER_MAX = 6000;
const MAX_ERRORS = 20;

/** عناوين القالب بترتيبه — والقالب المنزَّل يُبنى منها. */
export const BANK_HEADERS = [
  "المسار",
  "رقم الوحدة",
  "الاستعمال",
  "السؤال",
  "النوع",
  "الدرجة",
  "الجواب للمحكّم",
  ...Array.from({ length: MAX_OPTIONS }, (_, i) => `خيار ${i + 1}`),
  "الصحيح",
] as const;

/** أعمدة الأنماط والتبعية — اختيارية، ويضيفها القالب متى كانت للبرنامج أنماط. */
export const BANK_PATTERN_HEADERS = ["النمط", "المعرّف", "الأصل"] as const;

/** أعمدة الشفهي (adr/0073) — اختيارية: مفاتيح الفتح، وأحاديث السؤال مفصولةً بفواصل. */
export const BANK_ORAL_HEADERS = ["كلمات الفتح", "أحاديث السؤال"] as const;
const MAX_SEQUENCES = 60;


const USAGES: Record<string, BankUsage> = {
  [normalizeName("عن بعد")]: "remote",
  [normalizeName("شفهي")]: "oral",
  [normalizeName("كلاهما")]: "both",
};

const TYPES: Record<string, BankRow["type"]> = {
  [normalizeName("مفرد")]: "single",
  [normalizeName("متعدد")]: "multiple",
  [normalizeName("صح وخطأ")]: "true_false",
  [normalizeName("صح/خطأ")]: "true_false",
};

/**
 * قالبٌ بأمثلة الاستعمالات الثلاثة — CSV بترميز UTF-8 مع BOM ليفتحه Excel عربياً.
 * والمثال نفسه يشرح القاعدة: «كلاهما» نصّه يقوم وحده، والشفهي بلا خيارات.
 * وللبرنامج ذي الأنماط: أعمدة النمط والمعرّف والأصل، بأسماء أنماطه، ومثال تابعٍ يشير إلى أصله.
 */
export function bankTemplateCsv(patterns: { name: string }[] = []): string {
  const example = [
    ["", "1", "عن بعد", "من راوي حديث «إنما الأعمال بالنيات»؟", "مفرد", "1", "",
      "عمر بن الخطاب", "أبو هريرة", "ابن عباس", "", "", "", "1"],
    ["", "2", "عن بعد", "الحديث في صحيح البخاري وحده.", "صح وخطأ", "1", "", "", "", "", "", "", "", "خطأ"],
    ["", "1", "كلاهما", "من راوي حديث «إنما الأعمال بالنيات» عن رسول الله ﷺ؟", "مفرد", "1",
      "عمر بن الخطاب رضي الله عنه", "عمر بن الخطاب", "أبو هريرة", "", "", "", "", "1"],
    ["", "1", "شفهي", "سمّع حديث «إنما الأعمال بالنيات» كاملاً.", "مفتوح", "1",
      "عن عمر بن الخطاب رضي الله عنه قال: سمعت رسول الله ﷺ يقول: إنما الأعمال بالنيات…", "", "", "", "", "", "", ""],
  ];
  let head: readonly string[] = BANK_HEADERS;
  let rows = example;
  if (patterns.length > 0) {
    head = [...BANK_HEADERS, ...BANK_PATTERN_HEADERS];
    const name = (i: number) => patterns[i % patterns.length]!.name;
    rows = [
      [...example[0]!, name(0), "أ1", ""],
      [...example[1]!, name(1), "", ""],
      [...example[2]!, name(2), "", ""],
      [...example[3]!, name(3), "", ""],
      ["", "1", "عن بعد", "ومن روى الحديث عنه؟", "مفرد", "1", "",
        "علقمة بن وقاص", "الأسود بن يزيد", "", "", "", "", "1", name(0), "", "أ1"],
    ];
  }
  // أعمدة الشفهي (adr/0073) في آخر القالب: مثالها على السؤال الشفهي وحده.
  head = [...head, ...BANK_ORAL_HEADERS];
  rows = rows.map((r, i) => [...r, ...(i === 3 ? ["عن عمر بن الخطاب رضي الله عنه قال", "1"] : ["", ""])]);
  const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "\ufeff" + [head, ...rows].map((r) => r.map(quote).join(",")).join("\r\n");
}

export function parseBankTable(
  table: string[][],
  tracks: { id: string; name: string }[],
  patterns: BankPattern[] = [],
): BankImport {
  const [head, ...body] = table;
  if (!head) return { ok: false, errors: ["الملف فارغ."] };

  const index = new Map<string, number>();
  head.forEach((h, i) => index.set(normalizeName(h), i));
  const col = (name: string) => index.get(normalizeName(name));

  const missing = ["رقم الوحدة", "الاستعمال", "السؤال", "النوع", "الصحيح"].filter((h) => col(h) === undefined);
  if (missing.length) {
    return { ok: false, errors: [`أعمدة ناقصة في الملف: ${missing.join("، ")}. نزّل القالب وانسخ أسئلتك فيه.`] };
  }

  const cell = (row: string[], name: string) => {
    const i = col(name);
    return i === undefined ? "" : toLatinDigits(String(row[i] ?? "")).trim();
  };

  const rows: BankRow[] = [];
  const errors: string[] = [];
  /** سطر كل صفٍّ مقبول ونصّا معرّفه وأصله كما كُتبا — لفحص التبعية بعد قراءة الملف كله. */
  const lines: { line: number; ref: string; parent: string }[] = [];

  body.forEach((row, i) => {
    if (row.every((c) => String(c ?? "").trim() === "")) return;
    const line = i + 2;
    const fail = (message: string) => errors.push(`السطر ${line}: ${message}`);

    let trackId: string | null = null;
    const trackName = cell(row, "المسار");
    if (trackName) {
      const track = tracks.find((t) => normalizeName(t.name) === normalizeName(trackName));
      if (!track) return fail(`المسار «${trackName}» ليس في البرنامج.`);
      trackId = track.id;
    }

    let patternId: string | null = null;
    const patternName = cell(row, "النمط");
    if (patternName) {
      if (patterns.length === 0) return fail("البرنامج بلا أنماط — أضفها من «أنماط الأسئلة» أو أفرغ عمود النمط.");
      const pattern = patterns.find((p) => normalizeName(p.name) === normalizeName(patternName));
      if (!pattern) return fail(`النمط «${patternName}» ليس في أنماط البرنامج.`);
      patternId = pattern.id;
    }
    const ref = cell(row, "المعرّف");
    const parent = cell(row, "الأصل");
    const link = {
      ...(patternId ? { pattern_id: patternId } : {}),
      ...(ref ? { ref: normalizeName(ref) } : {}),
      ...(parent ? { parent_ref: normalizeName(parent) } : {}),
    };
    const push = (r: BankRow) => {
      rows.push({ ...r, ...link });
      lines.push({ line, ref, parent });
    };

    const unit = Number(cell(row, "رقم الوحدة"));
    if (!Number.isInteger(unit) || unit < 1) return fail("رقم الوحدة عددٌ صحيح من 1.");

    const usage = USAGES[normalizeName(cell(row, "الاستعمال"))];
    if (!usage) return fail("حدّد الاستعمال: عن بعد أو شفهي أو كلاهما.");

    const text = cell(row, "السؤال");
    if (text.length < 3) return fail("نصّ السؤال مطلوب.");

    const answer = cell(row, "الجواب للمحكّم");

    const opening = cell(row, "كلمات الفتح");
    const seqText = cell(row, "أحاديث السؤال");
    let sequences: number[] | undefined;
    if (seqText) {
      const parts = seqText.split(/[،,؛;\s]+/).filter(Boolean);
      const nums = parts.map(Number);
      if (nums.some((n) => !Number.isInteger(n) || n < 1)) return fail("أحاديث السؤال أرقامٌ صحيحة من 1 بينها فاصلة.");
      sequences = [...new Set(nums)].sort((a, b) => a - b);
      if (sequences.length > MAX_SEQUENCES) return fail(`أحاديث السؤال ${MAX_SEQUENCES} رقماً فأقل.`);
    }
    const oralExtra = {
      ...(opening ? { opening_words: opening } : {}),
      ...(sequences ? { unit_sequences: sequences } : {}),
    };
    if (usage !== "remote" && answer.length === 0) return fail("الجواب للمحكّم مطلوب لما يدخل الشفهي.");
    if (answer.length > ANSWER_MAX) {
      return fail(`الجواب للمحكّم ${ANSWER_MAX} حرف فأقل — طوله ${answer.length}.`);
    }

    if (usage === "oral") {
      const scoreText = cell(row, "الدرجة");
      const score = scoreText === "" ? 1 : Number(scoreText);
      if (!(score > 0)) return fail("الدرجة عددٌ موجب.");
      if (opening) {
        const lines = opening.split("\n").filter((l) => l.trim() !== "").length;
        const blocks = splitHadiths(answer).length;
        if (lines !== blocks) {
          return fail(`كلمات الفتح سطرٌ لكل حديثٍ في الجواب — عدد الأسطر ${lines} وعدد الأحاديث ${blocks}.`);
        }
      }
      push({ track_id: trackId, usage, unit_sequence: unit, text, type: "open", score, answer, options: [], ...oralExtra });
      return;
    }

    const type = TYPES[normalizeName(cell(row, "النوع"))];
    if (!type) return fail("النوع: مفرد أو متعدد أو صح وخطأ (والمفتوح للشفهي وحده).");
    if (type === "true_false" && usage !== "remote") return fail("صح وخطأ لا يكون شفهياً — اجعله «عن بعد».");

    const scoreText = cell(row, "الدرجة");
    const score = scoreText === "" ? 1 : Number(scoreText);
    if (!(score > 0)) return fail("الدرجة عددٌ موجب.");

    if (opening) return fail("كلمات الفتح للسؤال الشفهي المفتوح وحده.");
    const correct = cell(row, "الصحيح");
    const base = {
      track_id: trackId,
      usage,
      unit_sequence: unit,
      text,
      type,
      score,
      answer,
      ...(sequences ? { unit_sequences: sequences } : {}),
    };

    if (type === "true_false") {
      const tf = normalizeName(correct) === normalizeName("صح") ? "صح" : normalizeName(correct) === normalizeName("خطأ") ? "خطأ" : null;
      if (!tf) return fail("الصحيح في صح وخطأ: «صح» أو «خطأ».");
      push({ ...base, tf_answer: tf, options: [] });
      return;
    }

    const options = Array.from({ length: MAX_OPTIONS }, (_, k) => cell(row, `خيار ${k + 1}`));
    const filled = options.map((t, k) => ({ t, k: k + 1 })).filter((o) => o.t !== "");
    if (filled.length < 2) return fail("خياران على الأقل.");
    const long = filled.find((o) => o.t.length > OPTION_MAX);
    if (long) return fail(`خيار ${long.k} ${OPTION_MAX} حرف فأقل — طوله ${long.t.length}.`);

    const picks = correct.split(/[,،\s]+/).filter(Boolean).map(Number);
    if (picks.length === 0 || picks.some((p) => !filled.some((o) => o.k === p))) {
      return fail("الصحيح: رقم الخيار الصحيح (أو أرقامه مفصولةً بفاصلة) من الخيارات المكتوبة.");
    }
    if (type === "single" && picks.length !== 1) return fail("المفرد له جوابٌ صحيح واحد.");

    push({ ...base, options: filled.map((o) => ({ text: o.t, correct: picks.includes(o.k) })) });
  });

  linkErrors(rows, lines).forEach((e) => errors.push(e));

  if (errors.length) {
    errors.sort((a, b) => lineOf(a) - lineOf(b));
    const more = errors.length > MAX_ERRORS ? [`و${errors.length - MAX_ERRORS} أخطاء أخرى.`] : [];
    return { ok: false, errors: [...errors.slice(0, MAX_ERRORS), ...more] };
  }
  if (rows.length === 0) return { ok: false, errors: ["لا أسئلة في الملف."] };
  return { ok: true, rows };
}

const lineOf = (error: string) => Number(/^السطر (\d+)/.exec(error)?.[1] ?? 0);

/** استعمال التابع داخل استعمال أصله: ما يدخل اختباراً يدخله أصله. */
const WITHIN: Record<BankUsage, BankUsage[]> = { remote: ["remote", "both"], oral: ["oral", "both"], both: ["both"] };

/**
 * فحص التبعية على الملف كله: المعرّف فريد، والأصل معرّفٌ في الملف لا يتبع غيره،
 * واستعمال التابع ومساره داخل أصله. والأصل يجوز قبل تابعه أو بعده.
 */
function linkErrors(rows: BankRow[], lines: { line: number; ref: string; parent: string }[]): string[] {
  const errors: string[] = [];
  const byRef = new Map<string, number>();
  rows.forEach((r, i) => {
    if (!r.ref) return;
    const first = byRef.get(r.ref);
    if (first !== undefined) {
      errors.push(`السطر ${lines[i]!.line}: المعرّف «${lines[i]!.ref}» مكرّر — سبق في السطر ${lines[first]!.line}.`);
    } else byRef.set(r.ref, i);
  });
  rows.forEach((r, i) => {
    if (!r.parent_ref) return;
    const { line, parent } = lines[i]!;
    const fail = (message: string) => errors.push(`السطر ${line}: ${message}`);
    if (r.ref === r.parent_ref) return fail("السؤال لا يكون أصل نفسه.");
    const p = byRef.get(r.parent_ref);
    if (p === undefined) return fail(`الأصل «${parent}» لا يطابق معرّفاً في الملف.`);
    const origin = rows[p]!;
    if (origin.parent_ref) return fail(`الأصل «${parent}» تابعٌ لغيره — التابع لا يكون أصلاً.`);
    if (!WITHIN[r.usage].includes(origin.usage)) {
      return fail(`الاستعمال أوسع من أصله «${parent}» — كل اختبارٍ يدخله التابع يلزم أن يدخله أصله.`);
    }
    if (origin.track_id !== null && origin.track_id !== r.track_id) return fail(`المسار غير مسار أصله «${parent}».`);
  });
  return errors;
}
