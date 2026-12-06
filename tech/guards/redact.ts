/**
 * إخفاء الأسرار من نصٍّ يُطبع (رسالة خطأ أداةٍ خارجية).
 *
 * رسالة `execFile` عند الفشل تبدأ بـ«Command failed:» ونصّ الأمر كاملاً — ومنه `--db-url` بكلمة مرور
 * القاعدة. فكل رابط قاعدة يُستبدل كله، وكل قيمةٍ بعد `--db-url` كذلك، ولو لم تكن رابطاً معروف الشكل.
 */
export function redactSecrets(text: string): string {
  return text
    .replace(/--db-url(?:=|\s+)\S+/gi, "--db-url <مخفي>")
    .replace(/\b(?:postgres(?:ql)?|mysql|redis):\/\/\S+/gi, "<رابط قاعدة مخفي>")
    .replace(/\b(sbp_|sb_secret_)[A-Za-z0-9_-]+/g, "$1<مخفي>");
}
