/**
 * وضع الجلسة — أي تجربةٍ يرى الداخل: المشارك أم الإدارة (`adr/0032`).
 *
 * **الحساب واحد والصفتان تجتمعان**، والباب الذي دخل منه هو ما يحدّد ما يراه.
 * فمن دخل من `/admin` يرى شاشات العمل، ومن دخل من `/sign-in` يرى رحلته —
 * ولمن يجمعهما مفتاحٌ في الرأس ينتقل به.
 *
 * **وهذا ترتيبٌ للتجربة لا حاجزٌ أمني:** الصلاحيات في الأدوار وسياسات القاعدة،
 * والوضع لا يمنح أحداً شيئاً ولا يمنعه ممّا يملك.
 */

export const MODE_COOKIE = "sonan.mode";

export type SessionMode = "participant" | "staff";

export function isSessionMode(value: unknown): value is SessionMode {
  return value === "participant" || value === "staff";
}

/**
 * كوكي **آخر وضع** (`adr/0072`) — يبقى بعد الخروج، فمن يجمع الصفتين يدخل من بوابة المشاركين
 * إلى آخر مكانٍ كان فيه. على الجهاز نفسه وحده: لا هجرة، وعلى جهازٍ جديد يحكم الباب.
 */
export const LAST_MODE_COOKIE = "sonan.last-mode";

/**
 * الوضع المعمول به (`adr/0032` · معدَّلاً بـ`adr/0072`): **الحساب ذو الصفة الواحدة لا يُخيَّر**.
 *
 * - صاحب الدور بلا مشاركة **إلى الإدارة** أيّاً كان الباب — المسمّع الداخل من بوابة المشاركين
 *   كان يُعرض عليه «أكمل تسجيلك» كطالبٍ جديد، بلا مفتاحٍ ولا مدخلٍ إلى عمله (جلسة ١٤ ديسمبر).
 * - والمشارك بلا دور **إلى المشاركة** — فلا تُفتح له إدارةٌ فارغة لكوكيٍّ بقي على جهازٍ مشترك.
 * - ومن يجمعهما: ما اختاره الباب أو المفتاح. وبلا كوكي: الإدارة.
 * - ومن لا هذا ولا ذاك: ما اختاره الباب، وإلا المشاركة.
 */
export function resolveMode(cookie: string | undefined, hasRole: boolean, isParticipant: boolean): SessionMode {
  if (hasRole && !isParticipant) return "staff";
  if (!hasRole && isParticipant) return "participant";
  if (isSessionMode(cookie)) return cookie;
  return hasRole ? "staff" : "participant";
}

/**
 * الوضع الذي يكتبه الباب عند الدخول (`adr/0072`): بوابة الإدارة تكتب الإدارة، وبوابة المشاركين
 * تكتب **آخر وضعٍ** كان فيه صاحب الجهاز، وإلا المشاركة. وما لا يليق بالحساب يصحّحه `resolveMode`.
 */
export function doorMode(gate: SessionMode, lastMode: string | undefined): SessionMode {
  if (gate === "staff") return "staff";
  return isSessionMode(lastMode) ? lastMode : "participant";
}

/** المسارات التي لا معنى لها في وضع المشارك — شاشات عمل الإدارة. */
const STAFF_PREFIXES = ["/programs", "/team", "/participants", "/settings", "/audit", "/inbox", "/stats"];

export function isStaffPath(path: string): boolean {
  return STAFF_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/** الباب الذي يُردّ إليه غير الداخل — بحسب ما كان قاصداً. */
export function gateFor(path: string): "/admin" | "/sign-in" {
  return isStaffPath(path) ? "/admin" : "/sign-in";
}
