import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import ts from "typescript";
import type { Guard } from "./harness.ts";
import { redactSecrets } from "./redact.ts";

const run = promisify(execFile);
const TYPES_PATH = "lib/db/database.types.ts";

/**
 * حارس الأنواع.
 *
 * **حدّ الدعوى:** يُعيد توليد أنواع القاعدة من المصدر الحيّ ويقابلها بالمُودَع.
 * انحرافهما يعني أن الكود يبرمج على مخطط لم يعد قائماً — والمترجم لا يكشفه
 * لأنه يصدّق الملف المُودَع.
 * **لا يكشف** صحّة استخدام الأنواع، ولا يغني عن `tsc`.
 *
 * **تعذّر الفحص مخالفة لا تخطٍّ** (`platform.md §١٢`: الفحص المتعذّر يُسجَّل
 * باسمه لا يُدَّعى). فغياب الرمز أو انقطاع الشبكة يُبقي البوّابة حمراء.
 */

export const guardTypes: Guard = {
  name: "guard-types",
  claim:
    "يقابل **مخطط** الأنواع المولَّدة بالمُودَعة — الجداول والدوال والتعدادات. " +
    "لا يكشف: صحّة استخدامها، ولا ترويسة الخادم، ولا النصّ المساعد المذيَّل — " +
    "وكلاهما وصفُ أداةٍ لا وصفُ قاعدة.",

  async run() {
    const project = process.env["SUPABASE_PROJECT_ID"] ?? "cdzkbcatygyaapvzhkjz";
    const token = process.env["SUPABASE_ACCESS_TOKEN"];
    const dbUrl = process.env["SUPABASE_DB_URL"];

    /**
     * مصدران للأنواع، والأول ما يتوفّر:
     *
     * - **رمز الوصول** يولّدها من المشروع البعيد. هذا مسار المطوّر.
     * - **عنوان القاعدة** يولّدها من القاعدة نفسها. هذا مسار CI، وهو أصحّ:
     *   يقابل الأنواع بالهجرات المدفوعة لا بحالة مشروع بعيد قد تسبقها.
     *
     * وغيابهما معاً مخالفة لا تخطٍّ — الفحص المتعذّر يُبقي البوّابة حمراء.
     */
    if (!token && !dbUrl) {
      return [
        {
          rule: "check-unavailable",
          file: TYPES_PATH,
          line: 1,
          message:
            "لا SUPABASE_ACCESS_TOKEN ولا SUPABASE_DB_URL فتعذّرت المقابلة. " +
            "الفحص المتعذّر يُسجَّل مخالفةً لا يُتخطّى.",
        },
      ];
    }

    let generated: string;
    try {
      // نشغّل ملف الأداة بـ node مباشرة: لا شل ولا امتداد .cmd،
      // فيعمل الحارس على ويندوز ولينكس بنفس السطر.
      const require_ = createRequire(import.meta.url);
      const cli = join(dirname(require_.resolve("supabase/package.json")), "dist", "supabase.js");
      // `--schema public` صراحةً في الطريقين: التوليد من عنوان القاعدة يشمل
      // كل المخططات غير النظامية (`graphql_public` منها)، والتوليد من
      // المشروع يتبع مخططاته المعروضة. فبلا تثبيت لا يتّفق المصدران أبداً.
      const args = token
        ? ["gen", "types", "typescript", "--schema", "public", "--project-id", project]
        : ["gen", "types", "typescript", "--schema", "public", "--db-url", dbUrl!];
      const { stdout } = await run(process.execPath, [cli, ...args], {
        maxBuffer: 32 * 1024 * 1024,
      });
      generated = stdout;
    } catch (error) {
      // سطر الفشل يحمل نصّ الأمر بـ`--db-url` وكلمة مرور القاعدة — يُخفى قبل الطباعة.
      const first = redactSecrets((error as Error).message.split("\n")[0] ?? "سبب غير معروف");
      return [
        {
          rule: "check-unavailable",
          file: TYPES_PATH,
          line: 1,
          message: `تعذّر توليد الأنواع: ${first}`,
        },
      ];
    }

    const committed = await readFile(TYPES_PATH, "utf8");
    const left = tokens(committed);
    const right = tokens(generated);
    const at = firstDifference(left, right);

    if (at >= 0) {
      // **أين** يختلف لا أنه اختلف. رسالةٌ تقول «شغّل الأمر» لا تنفع في CI،
      // حيث لا يستطيع القارئ تشغيل شيء — ولا تنفع من يبحث عن السبب.
      const line = left[at] ? lineOf(committed, left[at].pos) : left.length ? lineOf(committed, left.at(-1)!.pos) : 1;
      const around = (list: Token[]) =>
        list.length > at ? list.slice(Math.max(0, at - 4), at + 6).map((t) => t.text).join(" ") : "(ينتهي)";
      return [
        {
          rule: "generated-differs",
          file: TYPES_PATH,
          line,
          message: `المولَّد يخالف المُودَع. شغّل \`pnpm db:types\` وأودِع الناتج.
     أول اختلاف عند السطر ${line}:
     المُودَع : ${around(left)}
     المولَّد: ${around(right)}`,
        },
      ];
    }

    return [];
  },
};

type Token = { text: string; pos: number };

/**
 * رموز المخطط بلا تنسيق — المقابلة على الرموز لا على الأسطر.
 *
 * **لماذا:** طريقا التوليد (المشروع البعيد في جهاز المطوّر، والقاعدة المحلية في CI)
 * يكتبان المخطط نفسه بتنسيقين: سطرٌ واحد أو أسطر، و`;` أو `,` بين الأعضاء، و`|`
 * في أول الاتحاد أو بدونه، واسم المفتاح منصوصاً أو مجرّداً. والتنسيق وصفُ أداةٍ لا
 * وصفُ قاعدة، فلا يُفشل الحارس. والماسح يُسقط المسافات والتعليقات، ونُسقط نحن الفواصل
 * و`|` الافتتاحي والقوسين حول رمزٍ واحد، ونوحّد علامات التنصيص ونجرّد المفتاح المنصوص.
 *
 * ويُسقط **ترويسة `__InternalSupabase`** (نسخة PostgREST من الخادم المُستعلَم —
 * والتوليد من عنوان القاعدة لا خادم فيه يُسأل) و**النصّ المساعد المذيَّل**
 * (`DatabaseWithoutInternals` وما بعده: أنواعٌ عامّة تختلف بين مسارَي التوليد).
 * فيبقى `Database` بجداوله ودوالّه وتعداداته — وهو المقصود.
 */
export function tokens(source: string): Token[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source);
  const out: Token[] = [];
  const opensUnion = new Set(["=", ":", "(", "<", "[", "|"]);
  let skipDepth = -1;
  let depth = 0;
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    const text = scanner.getTokenText();
    if (text === "{") depth += 1;
    if (text === "}") {
      depth -= 1;
      if (depth === skipDepth) {
        skipDepth = -1;
        continue;
      }
    }
    if (skipDepth >= 0) continue;
    // `__InternalSupabase: { … }` — يُتخطّى إلى قوسه الغالق.
    if (text === "__InternalSupabase") {
      skipDepth = depth;
      continue;
    }
    if (depth === 0 && text === "DatabaseWithoutInternals" && out.at(-1)?.text === "type") {
      out.pop();
      break;
    }
    if (kind === ts.SyntaxKind.SemicolonToken || kind === ts.SyntaxKind.CommaToken) continue;
    if (kind === ts.SyntaxKind.BarToken && opensUnion.has(out.at(-1)?.text ?? "")) continue;
    // النص بعلامتَي تنصيص مزدوجتين أياً كانت علامته في المصدر.
    const value = kind === ts.SyntaxKind.StringLiteral ? JSON.stringify(scanner.getTokenValue()) : text;
    out.push({ text: value, pos: scanner.getTokenStart() });
  }
  // القوسان حول رمزٍ واحد لا معنى لهما: `(string)[]` و`string[]` نوعٌ واحد.
  for (let i = out.length - 3; i >= 0; i -= 1) {
    if (out[i]!.text === "(" && out[i + 2]!.text === ")" && /^[\w$"]/.test(out[i + 1]!.text)) {
      out.splice(i + 2, 1);
      out.splice(i, 1);
    }
  }
  return toolNeutral(unquoteKeys(out));
}

/**
 * صياغتا الأداة للمخطط نفسه تُوحَّدان. الأداة الأحدث (في المشروع البعيد) تكتب ما
 * لا يكتبه 2.115.0 المثبَّت في CI، والمعنى واحد في هذه القاعدة:
 *
 * - `ComputedFields` لكل جدول، والحقل المحسوب في `Row` (`fn_profile_is_complete`
 *   على `profiles`): القديمة لا تكتبهما. يُسقطان، والدالة نفسها تبقى مقابَلةً في `Functions`،
 *   ومعاملها `Omit<…["Row"], …["ComputedFields"]>` يُقابَل بـ`…["Row"]` كما تكتبه القديمة.
 * - `Args: Record<PropertyKey, never>` لدالةٍ بلا معاملات — والقديمة `Args: never`.
 * - `NonNullable<Json>` لعمود JSON غير فارغ — والقديمة `Json`، وكلاهما يقبل الكائن.
 *
 * ولا تُرفع الأداة في CI لتوحيدهما: 2.122.1 تُقلع قاعدةً تمنح الزائر تنفيذ كل دالة
 * بافتراضها، فتخالف الحيّ وتُفشل اختبارات الأمن بلا سبب في الهجرات (٦ ديسمبر ٢٠٢٦).
 */
function toolNeutral(list: Token[]): Token[] {
  const out: Token[] = [];
  const at = (i: number, ...texts: string[]) => texts.every((t, k) => list[i + k]?.text === t);
  // أسماء الحقول المحسوبة: `ComputedFields: "a" | "b"`.
  const computed = new Set<string>();
  for (let i = 0; i < list.length; i += 1) {
    if (!at(i, "ComputedFields", ":")) continue;
    for (let j = i + 2; list[j]?.text.startsWith('"'); j += list[j + 1]?.text === "|" ? 2 : 1) {
      computed.add(JSON.parse(list[j]!.text) as string);
      if (list[j + 1]?.text !== "|") break;
    }
  }
  for (let i = 0; i < list.length; i += 1) {
    if (at(i, "ComputedFields", ":")) {
      i += 2;
      while (list[i + 1]?.text === "|") i += 2;
      continue;
    }
    // الحقل المحسوب عضوٌ بنوعٍ بسيط (`boolean | null`)، لا كائن الدالة في `Functions`.
    if (computed.has(list[i]!.text) && list[i + 1]?.text === ":" && list[i + 2]?.text !== "{") {
      let j = i + 2;
      while (j < list.length && list[j]!.text !== "}" && !(list[j + 1]?.text === ":" && j > i + 2 && list[j - 1]?.text !== "|")) j += 1;
      i = j - 1;
      continue;
    }
    if (at(i, "Record", "<", "PropertyKey", "never", ">") && out.at(-1)?.text === ":" && out.at(-2)?.text === "Args") {
      out.push({ ...list[i]!, text: "never" });
      i += 4;
      continue;
    }
    // `Omit<Database["public"]["Tables"][T]["Row"], Database["public"]["Tables"][T]["ComputedFields"]>`
    const table = list[i + 10]?.text ?? "";
    const row = ["Database", "[", '"public"', "]", "[", '"Tables"', "]", "[", table, "]", "[", '"Row"', "]"];
    const fields = [...row.slice(0, 11), '"ComputedFields"', "]"];
    if (at(i, "Omit", "<", ...row) && at(i + 2 + row.length, ...fields, ">")) {
      for (let k = 0; k < row.length; k += 1) out.push({ ...list[i + 2 + k]! });
      i += 2 + row.length + fields.length;
      continue;
    }
    if (at(i, "NonNullable", "<", "Json", ">")) {
      out.push({ ...list[i + 2]! });
      i += 3;
      continue;
    }
    out.push(list[i]!);
  }
  return out;
}

function unquoteKeys(out: Token[]): Token[] {
  // اسم المفتاح منصوصاً أو مجرّداً سواء: `"public":` و`public:` مفتاحٌ واحد.
  for (let i = 0; i < out.length - 1; i += 1) {
    const name = out[i]!.text;
    const next = out[i + 1]!.text;
    if (name.startsWith('"') && (next === ":" || next === "?")) {
      const bare = JSON.parse(name) as string;
      if (/^[A-Za-z_$][\w$]*$/.test(bare)) out[i] = { ...out[i]!, text: bare };
    }
  }
  return out;
}

/** أول موضعٍ يختلف فيه الرمزان، أو ‎-1 إن تطابقا. */
export function firstDifference(left: Token[], right: Token[]): number {
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) if (left[i]?.text !== right[i]?.text) return i;
  return -1;
}

function lineOf(source: string, pos: number): number {
  let line = 1;
  for (let i = 0; i < pos && i < source.length; i += 1) if (source.charCodeAt(i) === 10) line += 1;
  return line;
}
