import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { codePoints } from "./cmap";

/**
 * خطّا نص الوحدة يرسمان ما في المادة — فحص آلي لملف الخط لا معاينة (adr/0067).
 * خط المنصة (تجوّل) لا يرسم رموز الترضّي ولا علامات الرسم العثماني، فهذا ما يُثبت البديل.
 */

const read = (name: string) => readFileSync(new URL(`../../public/fonts/${name}`, import.meta.url));
const hex = (cps: number[]) => cps.map((c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`);

/** ﷺ ﵁ ﵂ ﵄ ﵎ ﷿ — الرموز الستة في مادة مسابقة ١٤٤٨. */
const HONORIFICS = [0xfdfa, 0xfd41, 0xfd42, 0xfd44, 0xfd4e, 0xfdff];
/** ﴿ ﴾ — القوسان يُرسمان بخط النص لا بخط المصحف. */
const BRACKETS = [0xfd3e, 0xfd3f];

/** كل نقطة داخل الآيتين في المادة (الإيمان ٢ و٢٨)، ومنها ٱ ۡ ۖ ۚ ۥ ٰ. */
const VERSE_CODE_POINTS = [
  0x621, 0x623, 0x625, 0x627, 0x628, 0x629, 0x62a, 0x62b, 0x62d, 0x62e, 0x62f, 0x630, 0x631, 0x632, 0x633, 0x639,
  0x63a, 0x641, 0x642, 0x644, 0x645, 0x646, 0x647, 0x648, 0x64a, 0x64b, 0x64e, 0x64f, 0x650, 0x651, 0x670, 0x671,
  0x6d6, 0x6da, 0x6e1, 0x6e5,
];

/** الحروف العربية الأساسية والحركات: ما لا يقوم نصٌّ عربي بدونه. */
const ARABIC_BASE = [...Array.from({ length: 0x64a - 0x621 + 1 }, (_, i) => 0x621 + i), ...Array.from({ length: 0x652 - 0x64b + 1 }, (_, i) => 0x64b + i)].filter(
  (c) => c < 0x63b || c > 0x640,
);

const missing = (font: Set<number>, need: number[]) => hex(need.filter((c) => !font.has(c)));

describe("خط نص الوحدة (نوتو نسخ عربي)", () => {
  const font = codePoints(read("noto-naskh-arabic-400.woff2"));

  it("يرسم الرموز الستة والقوسين", () => {
    expect(missing(font, [...HONORIFICS, ...BRACKETS])).toEqual([]);
  });

  it("يرسم الحروف والحركات وما في الآيات", () => {
    expect(missing(font, [...ARABIC_BASE, ...VERSE_CODE_POINTS])).toEqual([]);
  });
});

describe("خط المصحف (مجمع الملك فهد، حفص ٣٫٠)", () => {
  const file = read("kfgqpc-hafs-uthmanic-v3.ttf");

  it("الملف كما نشره المجمع بلا تعديل — ترخيصه يمنع التعديل والتقطيع", () => {
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      "5c47602425fb4190327ab9e1a2e8ed2f53dceaf595d8ccc29ac32b8b209ad398",
    );
  });

  it("يرسم كل ما داخل الآيتين، ومنه علامات الرسم العثماني", () => {
    expect(missing(codePoints(file), VERSE_CODE_POINTS)).toEqual([]);
  });
});
