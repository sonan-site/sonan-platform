import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/plans/import";
import { withStarts, type Material } from "./material";
import { fieldsCleared, labelsReplaced, parseUnitTexts, payloadBytes, resolveSection } from "./unit-texts-import";

/** مادة المسابقة كما في الحي: «الأربعون في …»، والملف يكتب «الإيمان». */
const material: Material = {
  forms: { sectionLabel: null, singular: "الحديث", one: "حديث واحد", two: "حديثان", few: "أحاديث", many: "حديثاً" },
  sections: withStarts([
    { id: "a", name: "الأربعون في الإيمان", unit_count: 47 },
    { id: "b", name: "الأربعون في الطهارة", unit_count: 44 },
    { id: "c", name: "الأربعون في الصلاة", unit_count: 48 },
    { id: "d", name: "الأربعون في الآداب", unit_count: 42 },
    { id: "e", name: "الأربعون في الأذكار", unit_count: 48 },
  ]),
};

const HEAD = "القسم,الرقم في القسم,النص الكامل,النسبة";
const parse = (csv: string) => parseUnitTexts(parseCsv(csv), material);
const errorsOf = (csv: string) => {
  const result = parse(csv);
  if (result.ok) throw new Error("كان المتوقَّع رفض الملف");
  return result.errors;
};

describe("القراءة", () => {
  it("ملفٌّ سليم بعلامة BOM ونصوصٍ فيها فواصل واقتباس: أرقامه متّصلة", () => {
    const result = parse(
      "﻿" +
        `${HEAD}\r\n` +
        `الإيمان,1,"عن عمر ﵁ قال: سمعت رسول الله ﷺ يقول: «إنما الأعمال بالنيات، وإنما لكل امرئ ما نوى»",عمر بن الخطاب\r\n` +
        `الطهارة,1,"قال ""لا تُقبل صلاة""",أبو هريرة\r\n`,
    );
    expect(result).toMatchObject({
      ok: true,
      setLabel: false,
      rows: [
        { sequence: 1, attribution: "عمر بن الخطاب" },
        { sequence: 48, full_text: 'قال "لا تُقبل صلاة"', attribution: "أبو هريرة" },
      ],
      sections: [
        { name: "الأربعون في الإيمان", count: 1 },
        { name: "الأربعون في الطهارة", count: 1 },
      ],
    });
    if (result.ok) expect(result.rows[0]!.full_text).toContain("، وإنما لكل امرئ");
    if (result.ok) expect(result.rows[0]).not.toHaveProperty("label");
  });

  it("ترتيب الأعمدة حرّ، والعناوين بلا «ال» ولا تشكيل، والأرقام الهندية", () => {
    const result = parse("النسبة,النَّص الكامل,رقم في القسم,قسم\nعائشة,نص,٣,الأذكار");
    expect(result).toMatchObject({ ok: true, rows: [{ sequence: 184, full_text: "نص", attribution: "عائشة" }] });
  });

  it("**الخانة الفارغة تُفرغ حقلها**", () => {
    expect(parse(`${HEAD}\nالصلاة,1,نص,`)).toMatchObject({ ok: true, rows: [{ sequence: 92, attribution: null }] });
  });

  it("الأزواج المكررة النص بين قسمين تُقبل", () => {
    const result = parse(`${HEAD}\nالصلاة,25,نصٌّ واحد,أبو هريرة\nالأذكار,6,نصٌّ واحد,أبو هريرة`);
    expect(result.ok && result.rows.map((r) => r.sequence)).toEqual([116, 187]);
  });
});

describe("القسم من اسمه", () => {
  it("«الإيمان» تقع على «الأربعون في الإيمان»، والاسم الكامل كذلك", () => {
    expect(resolveSection(material, "الإيمان")).toMatchObject({ start: 1 });
    expect(resolveSection(material, "الأربعون في الأذكار")).toMatchObject({ start: 182 });
  });

  it("«الأربعون» يلتبس فيُرفض، و«الزكاة» غير موجودة", () => {
    expect(resolveSection(material, "الأربعون")).toBe("ambiguous");
    expect(resolveSection(material, "الزكاة")).toBeNull();
  });
});

describe("الأخطاء برقم سطرها", () => {
  it("عمودٌ ناقص", () => {
    expect(errorsOf("القسم,الرقم في القسم,النسبة\nالإيمان,1,عمر")).toEqual([
      "لا يحمل الملف عمود «النص الكامل». الأعمدة المطلوبة: القسم · الرقم في القسم · النص الكامل · النسبة.",
    ]);
  });

  it("ملفٌّ بلا أسطر", () => {
    expect(errorsOf(HEAD)).toEqual(["الملف لا يحمل سطراً تحت العناوين."]);
  });

  it("كل خطأ في سطره، والملف بخطأين يُرجع الاثنين", () => {
    const errors = errorsOf(
      [
        HEAD,
        "الزكاة,1,نص,", // 2
        "الأربعون,1,نص,", // 3
        "الإيمان,صفر,نص,", // 4
        "الإيمان,48,نص,", // 5
        "الإيمان,3,نص,", // 6
        "الإيمان,3,نص آخر,", // 7
        `الإيمان,4,${"ح".repeat(10001)},`, // 8
        `الإيمان,5,نص,${"ن".repeat(201)}`, // 9
        "الإيمان,6,,", // 10
      ].join("\n"),
    );
    expect(errors).toEqual([
      "السطر 2: القسم «الزكاة» غير موجود في المادة.",
      "السطر 3: «الأربعون» يطابق أكثر من قسم — اكتب الاسم كاملاً.",
      "السطر 4: «الرقم في القسم» يجب أن يكون عدداً صحيحاً من 1 فأكثر.",
      "السطر 5: الرقم 48 بعد آخر «الأربعون في الإيمان» (47 وحدة).",
      "السطر 7: يكرّر الوحدة نفسها في السطر 6 (الأربعون في الإيمان 3).",
      "السطر 8: النص الكامل أطول من 10,000 حرف.",
      "السطر 9: النسبة أطول من 200 حرف.",
      "السطر 10: السطر فارغ — احذفه أو املأه.",
    ]);
  });

  it("الطول بنقاط يونيكود كالقاعدة: 10000 بالضبط يُقبل", () => {
    expect(parse(`${HEAD}\nالإيمان,1,${"﵁".repeat(10000)},`).ok).toBe(true);
  });

  it("وأول عشرين خطأً تُعرض، والعدد كله يُذكر", () => {
    const lines = Array.from({ length: 25 }, (_, i) => `الزكاة,${i + 1},نص,`);
    const result = parse([HEAD, ...lines].join("\n"));
    expect(result).toMatchObject({ ok: false, total: 25 });
    expect(!result.ok && result.errors).toHaveLength(20);
  });

  it("مادةٌ بلا أقسام لا تُستورد نصوصها بملف", () => {
    const flat: Material = { ...material, sections: [] };
    expect(parseUnitTexts(parseCsv(`${HEAD}\nالإيمان,1,نص,`), flat)).toMatchObject({ ok: false });
  });
});

describe("عمود «أول الكلمات»", () => {
  const LABELED = `${HEAD},أول الكلمات`;

  it("بحضوره يُكتب، والفارغ منه يُفرغ", () => {
    const result = parse(`${LABELED}\nالإيمان,1,نص,عمر,إنما الأعمال بالنيات\nالإيمان,2,نص,,`);
    expect(result).toMatchObject({
      ok: true,
      setLabel: true,
      rows: [
        { sequence: 1, label: "إنما الأعمال بالنيات" },
        { sequence: 2, label: null },
      ],
    });
  });

  it("سطرٌ فيه أول الكلمات وحده ليس فارغاً", () => {
    expect(parse(`${LABELED}\nالإيمان,1,,,إنما`).ok).toBe(true);
  });

  it("وحدّه 500 حرف", () => {
    expect(errorsOf(`${LABELED}\nالإيمان,1,نص,,${"ك".repeat(501)}`)).toEqual(["السطر 2: أول الكلمات أطول من 500 حرف."]);
  });

  it("التنبيه يعدّ المكتوب الذي سيتغيّر أو يُفرغ وحده", () => {
    const current = new Map<number, string | null>([
      [1, "مكتوب"],
      [2, "يبقى كما هو"],
      [3, null],
      [4, "سيُفرغ"],
    ]);
    const rows = [
      { sequence: 1, full_text: null, attribution: null, label: "جديد" },
      { sequence: 2, full_text: null, attribution: null, label: "يبقى كما هو" },
      { sequence: 3, full_text: null, attribution: null, label: "أول" },
      { sequence: 4, full_text: null, attribution: null, label: null },
      { sequence: 5, full_text: "بلا عمود", attribution: null },
    ];
    expect(labelsReplaced(rows, current)).toBe(2);
  });
});

describe("ما سيُفرغ", () => {
  it("يعدّ الخانة الفارغة على وحدةٍ لها قيمة وحدها", () => {
    const rows = [
      { sequence: 1, full_text: null, attribution: "عمر" },
      { sequence: 2, full_text: "نص", attribution: null },
      { sequence: 3, full_text: null, attribution: null },
    ];
    expect(fieldsCleared(rows, "full_text", new Set([1, 2]))).toBe(1);
    expect(fieldsCleared(rows, "attribution", new Set([1, 2, 3]))).toBe(2);
  });

  it("الحجم بالبايت كما يُرسل — العربي حرفان", () => {
    expect(payloadBytes([{ sequence: 1, full_text: "نص", attribution: null }])).toBe(
      JSON.stringify([{ sequence: 1, full_text: "", attribution: null }]).length + 4,
    );
  });
});
