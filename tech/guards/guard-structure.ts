import { scan, type Finding, type Guard, type SourceFile } from "./harness.ts";

/**
 * حارس البنية.
 *
 * **حدّ الدعوى:** يكشف بناءً موازياً للجوامع — جدول خام، تخطيط موضعي،
 * عنصر تنقّل خارج مصدره — وتصديراً غير دالّة من ملف `"use server"`.
 * **لا يكشف** صحّة استخدام الجامع ولا اكتمال أعمدته — ذلك للمراجعة.
 */

/**
 * الحارس لا يمسح نفسه: كوده يحوي بالضرورة الأنماط التي يصطادها.
 * هذا **حدّ دعوى** لا استثناء — لا شيء يُسكَت، بل لا شيء يُدَّعى فحصه أصلاً.
 */
const SELF = "tech/guards/";

/** ما لا يظهر في نصّ للمستخدم — وسببه. */
const UI_FORBIDDEN: [RegExp, string][] = [
  [/adr\/\d/, "مرجع قرار معماري"],
  [/\bBR-[A-Z]+-\d/, "رمز قاعدة عمل"],
  [/المرحلة الثانية/, "وعدٌ بمرحلة قادمة"],
  [/لاحقاً|قريباً/, "وعدٌ بما سيأتي"],
  [/لم يُبنَ|لم تُبنَ|لم يُبن|لم تُبن|يُبنى مع|قيد البناء/, "إعلانٌ عن غير المبني"],
  [/["'`][^"'`]*\*\*[^"'`]*["'`]/, "رمز تنسيق ** يظهر حرفياً"],
];

/**
 * ينزع التعليقات ويُبقي الأسطر في مواضعها — فرقم السطر في البلاغ صحيح.
 * تقريبيّ عمداً: `//` بعد `:` (عنوان) أو داخل نصّ لا يُعدّ تعليقاً.
 */
function stripComments(text: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  // `\r` يُنزع أولاً: في ملفات نهايات Windows لا يطابق `.` ما قبله فيبقى التعليق.
  return text
    .replace(/\r/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .split(String.fromCharCode(10))
    .map((line) => line.replace(/(^|[^:"'`\\])\/\/.*$/, "$1"))
    .join(String.fromCharCode(10));
}

export const guardStructure: Guard = {
  name: "guard-structure",
  claim:
    "يكشف: <table> خام · DataTable في مكوّن خادم · تخطيط موضعي · <nav> خارج مصدره · تصدير غير دالّة من " +
    "ملف \"use server\" · قيمة من ملف \"use client\" في وحدة خادم · قراءة الرصد صفوفاً خاماً · شرحٌ برمجي أو وعدٌ في نصّ الواجهة · Zod بلا مدخله العربي. لا يكشف: جودة الصياغة ولا صحّة استخدام الجامع.",

  run(files) {
    const findings: Finding[] = [];

    for (const f of files.filter((x) => x.ext === ".tsx" && !x.path.startsWith(SELF))) {
      findings.push(
        ...scan(f, /<table[\s>]/, "raw-table", () =>
          "جدول خام. استخدم DataTable من components/shared — الحالة في الرابط والبطاقات على الجوال مبنيّة فيه.",
        ),
      );
      // الجدول الجامع مكوّن متصفح وأعمدته دوالّ: من مكوّن خادم لا تُمرَّر، فتسقط الصفحة وقت العرض
      // ولا يكشفها فحص الأنواع (بلاغ ١٦ نوفمبر: «صوتك» و«الإحصاءات»).
      if (!/^\s*["']use client["']/.test(f.text)) {
        findings.push(
          // `\b` لا `[\s>]`: الفحص سطراً سطراً، و`<DataTable` في آخر سطره لا يليه شيء.
          ...scan(f, /<DataTable\b/, "data-table-in-server", () =>
            "DataTable من مكوّن خادم — أعمدته دوالّ لا تعبر إلى المتصفح فتسقط الصفحة. ارسمه من مكوّن \"use client\" يستلم البيانات وحدها.",
          ),
        );
      }
      findings.push(
        ...scan(f, /<nav[\s>]/, "nav-outside-source", () =>
          "عنصر تنقّل خارج التخطيط الجامع. مصدر التنقّل الوحيد config/navigation.ts.",
        ),
      );
    }

    // تخطيط موضعي: أي layout تحت app/ عدا الجذر يجب أن يمرّ بالتخطيط الجامع
    //
    // **والمتفرّع لا يُحاسَب حساب البديل:** تخطيطٌ تحت تخطيطٍ يستدعي `AppLayout`
    // يُصيَّر **داخله** لا بدلاً عنه (تبويبات البرنامج مثلاً). فالمخالفة أن يكون
    // للفرع جدٌّ بلا جامع، لا أن يكون له جدٌّ به.
    const wrapped = new Set(
      files
        .filter((f) => f.path.endsWith("layout.tsx") && f.text.includes("AppLayout"))
        .map((f) => f.path.slice(0, -"layout.tsx".length)),
    );
    for (const f of files) {
      if (!f.path.startsWith("app/") || !f.path.endsWith("layout.tsx")) continue;
      if (f.path === "app/layout.tsx") continue;
      if (f.text.includes("AppLayout")) continue;
      const dir = f.path.slice(0, -"layout.tsx".length);
      if ([...wrapped].some((w) => dir.startsWith(w) && dir !== w)) continue;
      findings.push({
        rule: "local-layout",
        file: f.path,
        line: 1,
        message: "تخطيط موضعي لا يمرّ بـ AppLayout. التخطيط الجامع واحد لا يُنسَخ.",
      });
    }

    // ── ملف `"use server"` لا يُصدِّر إلا دوالّ غير متزامنة ──
    // **عطبٌ يمرّ من `next build` ومن كل الاختبارات ثم يكسر الصفحة وقت
    // التشغيل.** وقع فعلاً على أربع شاشات مصادقة وشاشة الخطط، فتعذّر الدخول
    // إلى المنصة كلها. والقاعدة بنيوية فيُمسكها حارس لا مراجعة.
    for (const f of files) {
      if (f.ext !== ".ts" && f.ext !== ".tsx") continue;
      if (f.path.startsWith(SELF)) continue;
      if (!/^\s*["']use server["'];/m.test(f.text)) continue;

      const lines = f.text.split(String.fromCharCode(10));
      lines.forEach((line, index) => {
        const match = /^export\s+(?:const|let|var|class|function)\s/.exec(line);
        if (!match) return;
        if (/^export\s+async\s+function\s/.test(line)) return;
        findings.push({
          rule: "use-server-non-function-export",
          file: f.path,
          line: index + 1,
          message:
            "ملف \"use server\" يُصدِّر غير دالّة غير متزامنة. يكسر الصفحة وقت " +
            "التشغيل ولا يكشفه البناء — انقل القيمة إلى وحدة عادية.",
        });
      });
    }

    // ── قيمة من ملف `"use client"` لا تُستورد في وحدة خادم ──
    // تصلها مرجعَ متصفح (دالّة) لا القيمة، ويمرّ من البناء وفحص الأنواع. وقع فعلاً:
    // `DEFAULT_PAGE_SIZE` من الجدول الجامع صار `NaN` في خمس صفحات خادم، فجدول البنك
    // يقول «لا أسئلة» وجدول المادة «لا مادة» والعدد فوقهما ظاهر. والمكوّن (اسمٌ يبدأ
    // بحرف كبير بلا شرطة سفلية) والنوع مستثنيان: عبورهما هو الغرض من الحدّ.
    const isClient = (f: SourceFile) => /^\s*["']use client["']/.test(f.text);
    const byPath = new Map(files.map((f) => [f.path, f]));
    const resolve = (from: string, spec: string): SourceFile | undefined => {
      let base: string;
      if (spec.startsWith("@/")) base = spec.slice(2);
      else if (spec.startsWith(".")) {
        const parts = from.split("/").slice(0, -1);
        for (const seg of spec.split("/")) {
          if (seg === "..") parts.pop();
          else if (seg !== ".") parts.push(seg);
        }
        base = parts.join("/");
      } else return undefined;
      for (const cand of [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`]) {
        const hit = byPath.get(cand);
        if (hit) return hit;
      }
      return undefined;
    };
    for (const f of files) {
      if (f.ext !== ".ts" && f.ext !== ".tsx") continue;
      if (f.path.startsWith(SELF) || isClient(f) || /\.(db-)?test\.tsx?$/.test(f.path)) continue;
      const importRe = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;
      let m: RegExpExecArray | null;
      while ((m = importRe.exec(f.text)) !== null) {
        if (m[1]) continue;
        const target = resolve(f.path, m[3]!);
        if (!target || !isClient(target)) continue;
        const values = m[2]!
          .split(",")
          .map((n) => n.trim())
          .filter((n) => n && !n.startsWith("type "))
          .map((n) => n.split(/\s+as\s+/)[0]!.trim())
          .filter((n) => !/^[A-Z][A-Za-z0-9]*$/.test(n) || /^[A-Z0-9_]+$/.test(n));
        for (const name of values) {
          findings.push({
            rule: "client-value-in-server",
            file: f.path,
            line: f.text.slice(0, m.index).split(String.fromCharCode(10)).length,
            message:
              `«${name}» قيمة من ملف "use client" (${target.path}) في وحدة خادم — تصلها مرجعَ متصفح لا القيمة، ` +
              "ولا يكشفه البناء. انقلها إلى وحدة عادية واستوردها منها.",
          });
        }
      }
    }

    // ── لا شرح برمجي ولا وعود فيما يراه المستخدم ──
    // «المرحلة الثانية» و«لم تُبنَ بعد» و`adr/0022` كانت تُعرض للمُعِدّ والمشارك.
    // ما لم يُبنَ لا يُعرض ولا يُعتذر عنه، ورموز التوثيق للمطوّر لا للشاشة.
    // يُفحص النصّ **بعد نزع التعليقات** — فالتعليق يبقى حرّاً في مراجعه.
    for (const f of files) {
      if (f.ext !== ".ts" && f.ext !== ".tsx") continue;
      const inScope = f.path.startsWith("app/") || f.path.startsWith("components/") || f.path.startsWith("lib/");
      if (!inScope || /\.(db-)?test\.tsx?$/.test(f.path)) continue;

      stripComments(f.text)
        .split(String.fromCharCode(10))
        .forEach((line, index) => {
          for (const [pattern, what] of UI_FORBIDDEN) {
            if (!pattern.test(line)) continue;
            findings.push({
              rule: "dev-text-in-ui",
              file: f.path,
              line: index + 1,
              message: `${what} في نصّ قد يراه المستخدم. اكتب ما هو موجود بلغة الشاشة، أو انقله إلى تعليق.`,
            });
          }
        });
    }

    // ── Zod من مدخله العربي وحده ──
    // استيراده مباشرة يتجاوز إعداد الرسائل العربية، فتظهر تحت الحقل رسالة
    // إنجليزية. `lib/env.ts` خارجها: رسائله لمن يُشغّل الخادم لا للمستخدم.
    for (const f of files) {
      if (f.ext !== ".ts" && f.ext !== ".tsx") continue;
      if (f.path === "lib/validation/z.ts" || f.path === "lib/env.ts" || f.path.startsWith(SELF)) continue;
      findings.push(
        ...scan(f, /from\s+["']zod["']/, "zod-direct-import", () =>
          "استيراد zod مباشرة. استورد z من @/lib/validation/z لتبقى رسائل التحقق عربية.",
        ),
      );
    }

    // ── الرصد لا يُقرأ صفوفاً خاماً في الشاشات ──
    // صفّ لكل حقل في كل يوم: يبلغ سقف واجهة REST (ألف صفّ) فيُقطَع **بصمت**،
    // وقد أعاد لكل مشارك يوماً أتمّه سلفاً (الهجرة ٠٢٩). القراءة عبر
    // `fn_journey_state` و`fn_day_tasks` و`fn_program_participants` التي تُجمّع في القاعدة.
    for (const f of files) {
      if (!f.path.startsWith("app/") || (f.ext !== ".ts" && f.ext !== ".tsx")) continue;
      findings.push(
        ...scan(f, /\.from\(\s*["'](?:field_marks|day_completions|field_counts)["']\s*\)/, "raw-tracking-read", () =>
          "قراءة خام لسجلّ الرصد من شاشة. يُقطَع عند ألف صفّ بصمت — استخدم fn_journey_state أو fn_day_tasks أو fn_program_participants.",
        ),
      );
    }

    return findings;
  },
};
