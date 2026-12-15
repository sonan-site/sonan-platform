import { describe, expect, it } from "vitest";
import { BANK_HEADERS, BANK_ORAL_HEADERS, BANK_PATTERN_HEADERS, bankTemplateCsv, parseBankTable } from "./bank-import";
import { parseCsv } from "@/lib/plans/import";

const tracks = [{ id: "t1", name: "المسار الأول" }];
const head = [...BANK_HEADERS] as string[];
const row = (over: Record<string, string>) => head.map((h) => over[h] ?? "");
const remote = (over: Record<string, string> = {}) =>
  row({ "رقم الوحدة": "1", "الاستعمال": "عن بعد", "السؤال": "سؤال", "النوع": "مفرد", "خيار 1": "أ", "خيار 2": "ب", "الصحيح": "1", ...over });

describe("استيراد بنك الأسئلة", () => {
  it("**القالب نفسه يُقرأ بلا خطأ** — بالاستعمالات الثلاثة", () => {
    const parsed = parseBankTable(parseCsv(bankTemplateCsv().replace(/^﻿/, "")), tracks);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rows.map((r) => [r.usage, r.type])).toEqual([
      ["remote", "single"],
      ["remote", "true_false"],
      ["both", "single"],
      ["oral", "open"],
    ]);
    expect(parsed.rows[0]!.options).toEqual([
      { text: "عمر بن الخطاب", correct: true },
      { text: "أبو هريرة", correct: false },
      { text: "ابن عباس", correct: false },
    ]);
    expect(parsed.rows[3]!.options).toEqual([]);
  });

  it("**العناوين بلا «ال» ولا تشكيل وبأي ترتيب**، والأرقام العربية تُقرأ", () => {
    const parsed = parseBankTable(
      [
        ["الصحيح", "سؤال", "نوع", "رقم وحدة", "استعمال", "خيار 1", "خيار 2"],
        ["٢", "سؤال تجريبي", "متعدد", "٣", "عن بعد", "أ", "ب"],
      ],
      tracks,
    );
    expect(parsed).toEqual({
      ok: true,
      rows: [
        {
          track_id: null,
          usage: "remote",
          unit_sequence: 3,
          text: "سؤال تجريبي",
          type: "multiple",
          score: 1,
          answer: "",
          options: [
            { text: "أ", correct: false },
            { text: "ب", correct: true },
          ],
        },
      ],
    });
  });

  it("**حدّا الخيار والجواب** (adr/0070): ٢٠٠٠ و٦٠٠٠ يُقبلان، وما فوقهما يُرفض برسالته", () => {
    const ok = parseBankTable([head, remote({ "خيار 1": "ب".repeat(2000), "الجواب للمحكّم": "ج".repeat(6000) })], tracks);
    expect(ok.ok).toBe(true);
    const bad = parseBankTable(
      [head, remote({ "خيار 2": "ب".repeat(2001) }), remote({ "الجواب للمحكّم": "ج".repeat(6001) })],
      tracks,
    );
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    expect(bad.errors).toEqual([
      "السطر 2: خيار 2 2000 حرف فأقل — طوله 2001.",
      "السطر 3: الجواب للمحكّم 6000 حرف فأقل — طوله 6001.",
    ]);
  });

  it("**الأخطاء كلها برقم سطرها** — لا أولها وحده", () => {
    const parsed = parseBankTable(
      [
        head,
        remote(),
        remote({ "رقم الوحدة": "0" }),
        remote({ "الصحيح": "1,2" }),
        remote({ "المسار": "مسار مجهول" }),
        remote({ "النوع": "صح وخطأ", "الصحيح": "ربما" }),
        remote({ "الاستعمال": "" }),
      ],
      tracks,
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors).toEqual([
      "السطر 3: رقم الوحدة عددٌ صحيح من 1.",
      "السطر 4: المفرد له جوابٌ صحيح واحد.",
      "السطر 5: المسار «مسار مجهول» ليس في البرنامج.",
      "السطر 6: الصحيح في صح وخطأ: «صح» أو «خطأ».",
      "السطر 7: حدّد الاستعمال: عن بعد أو شفهي أو كلاهما.",
    ]);
  });

  it("**الشفهي وكلاهما بجوابٍ للمحكّم، وصح وخطأ لا يكون شفهياً**", () => {
    const parsed = parseBankTable(
      [
        head,
        row({ "رقم الوحدة": "1", "الاستعمال": "شفهي", "السؤال": "سمّع الحديث" }),
        remote({ "الاستعمال": "كلاهما" }),
        remote({ "الاستعمال": "كلاهما", "النوع": "صح وخطأ", "الصحيح": "صح", "الجواب للمحكّم": "صح" }),
      ],
      tracks,
    );
    expect(parsed.ok ? [] : parsed.errors).toEqual([
      "السطر 2: الجواب للمحكّم مطلوب لما يدخل الشفهي.",
      "السطر 3: الجواب للمحكّم مطلوب لما يدخل الشفهي.",
      "السطر 4: صح وخطأ لا يكون شفهياً — اجعله «عن بعد».",
    ]);
  });

  it("والصحيح يشير إلى خيارٍ مكتوب", () => {
    const parsed = parseBankTable([head, remote({ "الصحيح": "4" })], tracks);
    expect(parsed.ok ? [] : parsed.errors[0]).toMatch(/السطر 2: الصحيح/);
  });

  it("والمسار بالاسم يُحوَّل إلى معرّفه", () => {
    const parsed = parseBankTable([head, remote({ "المسار": "مسار أول" })], tracks);
    expect(parsed.ok ? parsed.rows[0]!.track_id : null).toBe("t1");
  });

  it("وعمودٌ إلزامي ناقص يُقال باسمه", () => {
    expect(parseBankTable([["السؤال", "النوع"]], tracks)).toEqual({
      ok: false,
      errors: ["أعمدة ناقصة في الملف: رقم الوحدة، الاستعمال، الصحيح. نزّل القالب وانسخ أسئلتك فيه."],
    });
  });

  describe("النمط والمعرّف والأصل (adr/0069)", () => {
    const patterns = [
      { id: "p1", name: "عزو الراوي" },
      { id: "p2", name: "ما بعده (حديث)" },
    ];
    const full = [...BANK_HEADERS, ...BANK_PATTERN_HEADERS] as string[];
    const r = (over: Record<string, string> = {}) =>
      full.map((h) => ({ "رقم الوحدة": "1", "الاستعمال": "عن بعد", "السؤال": "سؤال", "النوع": "مفرد", "خيار 1": "أ", "خيار 2": "ب", "الصحيح": "1", ...over })[h] ?? "");

    it("**قالب البرنامج ذي الأنماط يُقرأ بلا خطأ** — بأسماء أنماطه وتابعٍ يشير إلى أصله", () => {
      const parsed = parseBankTable(parseCsv(bankTemplateCsv(patterns).replace(/^﻿/, "")), tracks, patterns);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.rows.map((x) => x.pattern_id)).toEqual(["p1", "p2", "p1", "p2", "p1"]);
      expect(parsed.rows[0]!.ref).toBe("ا1");
      expect(parsed.rows[4]!.parent_ref).toBe("ا1");
    });

    it("والقالب بلا أنماط بلا الأعمدة الثلاثة", () => {
      expect(parseCsv(bankTemplateCsv().replace(/^﻿/, ""))[0]).toEqual([...BANK_HEADERS, ...BANK_ORAL_HEADERS]);
    });

    it("**النمط باسمه بلا تشكيل ولا «ال»**، وفارغه بلا نمط", () => {
      const parsed = parseBankTable([full, r({ "النمط": "ما بعدَه (حديث)" }), r()], tracks, patterns);
      expect(parsed.ok ? parsed.rows.map((x) => x.pattern_id ?? null) : parsed.errors).toEqual(["p2", null]);
    });

    it("**الأصل يجوز بعد تابعه**، والمعرّف يُطابق بأرقامه العربية واللاتينية", () => {
      const parsed = parseBankTable(
        [full, r({ "الأصل": "س١" }), r({ "المعرّف": "س1" })],
        tracks,
        patterns,
      );
      expect(parsed.ok ? parsed.rows.map((x) => [x.ref ?? null, x.parent_ref ?? null]) : parsed.errors).toEqual([
        [null, "س1"],
        ["س1", null],
      ]);
    });

    it("**أخطاء النمط والتبعية كلها برقم سطرها** ومرتّبةً به", () => {
      const parsed = parseBankTable(
        [
          full,
          r({ "النمط": "نمط مجهول" }),
          r({ "المعرّف": "أ" }),
          r({ "المعرّف": "أ" }),
          r({ "الأصل": "ب" }),
          r({ "المعرّف": "ج", "الأصل": "ج" }),
          r({ "المعرّف": "د", "الأصل": "أ" }),
          r({ "الأصل": "د" }),
          r({ "الأصل": "أ", "الاستعمال": "كلاهما", "الجواب للمحكّم": "أ" }),
          r({ "الأصل": "أ", "المسار": "المسار الأول" }),
        ],
        tracks,
        patterns,
      );
      expect(parsed.ok ? [] : parsed.errors).toEqual([
        "السطر 2: النمط «نمط مجهول» ليس في أنماط البرنامج.",
        "السطر 4: المعرّف «أ» مكرّر — سبق في السطر 3.",
        "السطر 5: الأصل «ب» لا يطابق معرّفاً في الملف.",
        "السطر 6: السؤال لا يكون أصل نفسه.",
        "السطر 8: الأصل «د» تابعٌ لغيره — التابع لا يكون أصلاً.",
        "السطر 9: الاستعمال أوسع من أصله «أ» — كل اختبارٍ يدخله التابع يلزم أن يدخله أصله.",
      ]);
    });

    it("والمسار: التابع في مسار أصله أو أصله عامّ", () => {
      const t2 = [...tracks, { id: "t2", name: "المسار الثاني" }];
      const parsed = parseBankTable(
        [full, r({ "المعرّف": "أ", "المسار": "المسار الأول" }), r({ "الأصل": "أ", "المسار": "المسار الثاني" }), r({ "المعرّف": "ب" }), r({ "الأصل": "ب", "المسار": "المسار الثاني" })],
        t2,
        patterns,
      );
      expect(parsed.ok ? [] : parsed.errors).toEqual(["السطر 3: المسار غير مسار أصله «أ»."]);
    });

    it("**عمود النمط والبرنامج بلا أنماط** — يُقال ما يُفعل", () => {
      const parsed = parseBankTable([full, r({ "النمط": "عزو الراوي" })], tracks);
      expect(parsed.ok ? [] : parsed.errors).toEqual([
        "السطر 2: البرنامج بلا أنماط — أضفها من «أنماط الأسئلة» أو أفرغ عمود النمط.",
      ]);
    });
  });

  describe("كلمات الفتح وأحاديث السؤال (adr/0073)", () => {
    const oralHead = [...BANK_HEADERS, ...BANK_ORAL_HEADERS] as string[];
    const oral = (over: Record<string, string> = {}) =>
      oralHead.map((h) =>
        ({ "رقم الوحدة": "3", "الاستعمال": "شفهي", "السؤال": "اقرأ ثم أكمل التالي", "النوع": "مفتوح",
           "الجواب للمحكّم": "حديث أ\n\nحديث ب", ...over })[h] ?? "",
      );

    it("**سطرٌ لكل حديث** يُقبل، وأرقام الأحاديث بالفاصلة العربية تُرتَّب بلا تكرار", () => {
      const parsed = parseBankTable([oralHead, oral({ "كلمات الفتح": "مفتاح أ\nمفتاح ب", "أحاديث السؤال": "٣، ٢، 3" })], tracks);
      expect(parsed.ok ? [parsed.rows[0]!.opening_words, parsed.rows[0]!.unit_sequences] : parsed.errors).toEqual([
        "مفتاح أ\nمفتاح ب",
        [2, 3],
      ]);
    });

    it("**عدد الأسطر غير عدد الأحاديث** يُرفض بسطره", () => {
      const parsed = parseBankTable([oralHead, oral({ "كلمات الفتح": "مفتاح أ" })], tracks);
      expect(parsed.ok ? null : parsed.errors).toEqual([
        "السطر 2: كلمات الفتح سطرٌ لكل حديثٍ في الجواب — عدد الأسطر 1 وعدد الأحاديث 2.",
      ]);
    });

    it("رقمٌ غير صحيح في أحاديث السؤال يُرفض، والفتح على سؤال خيارات يُرفض", () => {
      const choice = [...remote(), "مفتاح", ""];
      const parsed = parseBankTable([oralHead, oral({ "أحاديث السؤال": "2، ب" }), choice], tracks);
      expect(parsed.ok ? null : parsed.errors).toEqual([
        "السطر 2: أحاديث السؤال أرقامٌ صحيحة من 1 بينها فاصلة.",
        "السطر 3: كلمات الفتح للسؤال الشفهي المفتوح وحده.",
      ]);
    });

    it("بلا العمودين يُقرأ كما كان", () => {
      const parsed = parseBankTable([oralHead, oral()], tracks);
      expect(parsed.ok && parsed.rows[0]!.opening_words === undefined && parsed.rows[0]!.unit_sequences === undefined).toBe(true);
    });
  });
});
