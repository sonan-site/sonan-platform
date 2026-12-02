import { formatNumber, toLatinDigits } from "@/lib/format";
import { findSection, normalizeName } from "@/lib/plans/import";
import type { Material, MaterialSection } from "@/lib/programs/material";

/**
 * استيراد نصوص الوحدات (`adr/0067`) — منطق خالص بلا قاعدة.
 *
 * **قالبٌ ثابت لا تعيين أعمدة**، كبنك الأسئلة: القسم، الرقم في القسم، النص الكامل،
 * النسبة — وعمودٌ خامس اختياري «أول الكلمات». والعنوان يُطابَق بلا تشكيل ولا «ال»،
 * وترتيب الأعمدة حرّ.
 *
 * **الملف حجّةٌ على أسطره:** الخانة الفارغة تُفرغ حقلها، والوحدة التي ليست فيه لا
 * تُمسّ، وأول الكلمات لا يُمسّ إلا إذا حمل الملف عموده. وكل خطأ برقم سطره في الملف
 * (١ العناوين)، والقاعدة تُعيد الفحص كلّه — هذا لأن يرى المُعِدّ أخطاءه كلها مرّة.
 */

export const UNIT_TEXT_HEADERS = ["القسم", "الرقم في القسم", "النص الكامل", "النسبة"] as const;
export const LABEL_HEADER = "أول الكلمات";

export const LIMITS = { fullText: 10000, attribution: 200, label: 500 } as const;
const MAX_ERRORS = 20;

export type UnitTextRow = {
  sequence: number;
  full_text: string | null;
  attribution: string | null;
  label?: string | null;
};

export type UnitTextsImport =
  | { ok: true; rows: UnitTextRow[]; setLabel: boolean; sections: { name: string; count: number }[] }
  | { ok: false; errors: string[]; total: number };

/** طول النص بنقاط يونيكود — كما تعدّه القاعدة (`char_length`). */
const length = (text: string) => [...text].length;

/**
 * القسم من اسمه في الملف: المطابق القائم (اسم الملف يحوي اسم القسم)، وإلا القسم
 * الوحيد الذي يحوي اسمُه اسمَ الملف — فـ«الإيمان» تقع على «الأربعون في الإيمان».
 * وأكثر من قسم التباسٌ يُرفض صراحةً لا يُخمَّن.
 */
export function resolveSection(material: Material, name: string): MaterialSection | "ambiguous" | null {
  const direct = findSection(material, name);
  if (direct) return direct;
  const wanted = normalizeName(name).split(" ").filter(Boolean);
  if (wanted.length === 0) return null;
  const holders = material.sections.filter((s) => {
    const own = normalizeName(s.name).split(" ");
    return wanted.every((w) => own.includes(w));
  });
  if (holders.length === 1) return holders[0]!;
  return holders.length > 1 ? "ambiguous" : null;
}

export function parseUnitTexts(table: string[][], material: Material): UnitTextsImport {
  const fail = (errors: string[]) => ({ ok: false as const, errors: errors.slice(0, MAX_ERRORS), total: errors.length });
  const [head, ...body] = table;
  if (!head) return fail(["الملف فارغ."]);
  if (material.sections.length === 0) return fail(["المادة بلا أقسام، والملف يحدّد الوحدة بقسمها. قسّم المادة أولاً."]);

  const index = new Map<string, number>();
  head.forEach((h, i) => index.set(normalizeName(String(h ?? "")), i));
  const col = (name: string) => index.get(normalizeName(name));

  const missing = UNIT_TEXT_HEADERS.filter((h) => col(h) === undefined);
  if (missing.length) {
    return fail([
      `لا يحمل الملف ${missing.length === 1 ? "عمود" : "أعمدة"} ${missing.map((h) => `«${h}»`).join(" و")}. ` +
        `الأعمدة المطلوبة: ${UNIT_TEXT_HEADERS.join(" · ")}.`,
    ]);
  }
  const setLabel = col(LABEL_HEADER) !== undefined;
  const cell = (row: string[], name: string) => {
    const i = col(name);
    return i === undefined ? "" : String(row[i] ?? "").trim();
  };

  const rows: UnitTextRow[] = [];
  const errors: string[] = [];
  const seen = new Map<number, { line: number; place: string }>();
  const counts = new Map<string, number>();

  body.forEach((row, i) => {
    if (row.every((c) => String(c ?? "").trim() === "")) return;
    const line = i + 2;
    const error = (message: string) => errors.push(`السطر ${formatNumber(line)}: ${message}`);

    const sectionName = cell(row, "القسم");
    if (!sectionName) return error("خانة «القسم» فارغة.");
    const section = resolveSection(material, sectionName);
    if (section === "ambiguous") return error(`«${sectionName}» يطابق أكثر من قسم — اكتب الاسم كاملاً.`);
    if (!section) return error(`القسم «${sectionName}» غير موجود في المادة.`);

    const numberText = toLatinDigits(cell(row, "الرقم في القسم"));
    const number = /^\d+$/.test(numberText) ? Number(numberText) : NaN;
    if (!Number.isInteger(number) || number < 1) return error("«الرقم في القسم» يجب أن يكون عدداً صحيحاً من 1 فأكثر.");
    if (number > section.count) {
      return error(`الرقم ${formatNumber(number)} بعد آخر «${section.name}» (${formatNumber(section.count)} وحدة).`);
    }

    const sequence = section.start + number - 1;
    const place = `${section.name} ${formatNumber(number)}`;
    const earlier = seen.get(sequence);
    if (earlier) return error(`يكرّر الوحدة نفسها في السطر ${formatNumber(earlier.line)} (${place}).`);
    seen.set(sequence, { line, place });

    const fullText = cell(row, "النص الكامل");
    const attribution = cell(row, "النسبة");
    const label = setLabel ? cell(row, LABEL_HEADER) : "";
    if (!fullText && !attribution && !label) return error("السطر فارغ — احذفه أو املأه.");
    if (length(fullText) > LIMITS.fullText) return error(`النص الكامل أطول من ${formatNumber(LIMITS.fullText)} حرف.`);
    if (length(attribution) > LIMITS.attribution) return error(`النسبة أطول من ${formatNumber(LIMITS.attribution)} حرف.`);
    if (length(label) > LIMITS.label) return error(`أول الكلمات أطول من ${formatNumber(LIMITS.label)} حرف.`);

    rows.push({
      sequence,
      full_text: fullText || null,
      attribution: attribution || null,
      ...(setLabel ? { label: label || null } : {}),
    });
    counts.set(section.name, (counts.get(section.name) ?? 0) + 1);
  });

  if (errors.length) return fail(errors);
  if (rows.length === 0) return fail(["الملف لا يحمل سطراً تحت العناوين."]);
  const sections = material.sections
    .filter((s) => counts.has(s.name))
    .map((s) => ({ name: s.name, count: counts.get(s.name)! }));
  return { ok: true, rows: rows.sort((a, b) => a.sequence - b.sequence), setLabel, sections };
}

/**
 * الوحدات التي سيتغيّر أول كلماتها المكتوب أو يُفرغ — تنبيهٌ قبل الكتابة.
 * لا يُعدّ ما كان فارغاً، ولا ما يبقى كما هو.
 */
export function labelsReplaced(rows: UnitTextRow[], current: ReadonlyMap<number, string | null>): number {
  return rows.filter((r) => {
    if (r.label === undefined) return false;
    const before = current.get(r.sequence)?.trim() || null;
    return before !== null && before !== (r.label ?? null);
  }).length;
}

/**
 * الوحدات التي سيُفرغ فيها حقلٌ مكتوب: سطرٌ في الملف خانته فارغة، والوحدة لها قيمة.
 * «الخانة الفارغة تُفرغ حقلها» قرارٌ صحيح، لكنه لا يقع على المُعِدّ بلا علم.
 */
export function fieldsCleared(
  rows: UnitTextRow[],
  field: "full_text" | "attribution",
  written: ReadonlySet<number>,
): number {
  return rows.filter((r) => r[field] === null && written.has(r.sequence)).length;
}

/** حدّ ما يُرسل في نداءٍ واحد — حدّ إجراءات الخادم ١ ميغابايت، والباقي للغلاف. */
export const MAX_PAYLOAD_BYTES = 900_000;

/** حجم الأسطر مرسلةً — بالبايت في UTF-8 كما تُرسل. */
export const payloadBytes = (rows: UnitTextRow[]): number => new TextEncoder().encode(JSON.stringify(rows)).length;
