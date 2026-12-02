import { brotliDecompressSync } from "node:zlib";

/**
 * قارئ جدول الحروف (`cmap`) في ملف خط — لاختبار التغطية وحده (adr/0067).
 *
 * يقرأ TrueType/OpenType الخام وwoff2، ويُرجع نقاط يونيكود التي يرسمها الخط.
 * لا يحتاج مكتبة: woff2 يُفكّ بـbrotli المضمَّن في Node، وجدولا `cmap` و`name`
 * لا يمرّان بتحويل woff2 الخاص (ذاك لـ`glyf` و`loca` و`hmtx` وحدها).
 */

/** الوسوم المعروفة في woff2 بترتيبها (المواصفة §٥٫١). */
const WOFF2_TAGS = [
  "cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep",
  "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE",
  "GDEF", "GPOS", "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt",
  "avar", "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar",
  "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill",
];

function woff2Tables(buf: Buffer): Map<string, Buffer> {
  const numTables = buf.readUInt16BE(12);
  const compressed = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const b = buf.readUInt8(p++);
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error("UIntBase128 أطول من خمسة بايتات");
  };
  const entries: { tag: string; length: number }[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf.readUInt8(p++);
    let tag: string;
    if ((flags & 0x3f) === 63) {
      tag = buf.toString("latin1", p, p + 4);
      p += 4;
    } else tag = WOFF2_TAGS[flags & 0x3f] ?? "";
    const version = (flags >> 6) & 3;
    const original = base128();
    const glyfOrLoca = tag === "glyf" || tag === "loca";
    const transformed = glyfOrLoca ? version === 0 : version !== 0;
    entries.push({ tag, length: transformed ? base128() : original });
  }
  const data = brotliDecompressSync(buf.subarray(p, p + compressed));
  const tables = new Map<string, Buffer>();
  let offset = 0;
  for (const e of entries) {
    tables.set(e.tag, data.subarray(offset, offset + e.length));
    offset += e.length;
  }
  return tables;
}

function sfntTables(buf: Buffer): Map<string, Buffer> {
  const tables = new Map<string, Buffer>();
  const n = buf.readUInt16BE(4);
  for (let i = 0; i < n; i++) {
    const r = 12 + 16 * i;
    const off = buf.readUInt32BE(r + 8);
    tables.set(buf.toString("latin1", r, r + 4), buf.subarray(off, off + buf.readUInt32BE(r + 12)));
  }
  return tables;
}

export function fontTables(buf: Buffer): Map<string, Buffer> {
  return buf.toString("latin1", 0, 4) === "wOF2" ? woff2Tables(buf) : sfntTables(buf);
}

/** نقاط يونيكود التي لها رسم في الخط (الصيغتان ٤ و١٢). */
export function codePoints(buf: Buffer): Set<number> {
  const c = fontTables(buf).get("cmap");
  if (!c) throw new Error("الخط بلا جدول cmap");
  const out = new Set<number>();
  const n = c.readUInt16BE(2);
  for (let i = 0; i < n; i++) {
    const off = c.readUInt32BE(4 + 8 * i + 4);
    const format = c.readUInt16BE(off);
    if (format === 4) {
      const segs = c.readUInt16BE(off + 6) / 2;
      const ends = off + 14;
      const starts = ends + segs * 2 + 2;
      const deltas = starts + segs * 2;
      const ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = c.readUInt16BE(ends + 2 * s);
        const start = c.readUInt16BE(starts + 2 * s);
        const delta = c.readInt16BE(deltas + 2 * s);
        const range = c.readUInt16BE(ranges + 2 * s);
        for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
          let glyph = range === 0 ? (cp + delta) & 0xffff : c.readUInt16BE(ranges + 2 * s + range + 2 * (cp - start));
          if (range !== 0 && glyph) glyph = (glyph + delta) & 0xffff;
          if (glyph) out.add(cp);
        }
      }
    } else if (format === 12) {
      const groups = c.readUInt32BE(off + 12);
      for (let g = 0; g < groups; g++) {
        const r = off + 16 + 12 * g;
        for (let cp = c.readUInt32BE(r); cp <= c.readUInt32BE(r + 4); cp++) out.add(cp);
      }
    }
  }
  return out;
}
