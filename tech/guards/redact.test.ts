import { describe, expect, it } from "vitest";
import { redactSecrets } from "./redact";

const SECRET = "s3cr3t-P@ss";

describe("إخفاء الأسرار من رسالة الخطأ", () => {
  it("**سطر فشل الأمر** لا يحمل كلمة المرور ولا المضيف", () => {
    const line = `Command failed: /usr/bin/node supabase.js gen types typescript --schema public --db-url postgresql://postgres.abc:${SECRET}@aws-0.pooler.supabase.com:6543/postgres`;
    const out = redactSecrets(line);
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain("pooler.supabase.com");
    expect(out).toContain("Command failed");
  });

  it("**رابطٌ خارج `--db-url`** وصيغة `=` يُخفيان كذلك", () => {
    expect(redactSecrets(`connect to postgres://u:${SECRET}@h/db failed`)).not.toContain(SECRET);
    expect(redactSecrets(`--db-url=postgresql://u:${SECRET}@h/db`)).not.toContain(SECRET);
  });

  it("**رمز الوصول** يُخفى، والنصّ العادي يبقى", () => {
    expect(redactSecrets("token sbp_0123456789abcdef rejected")).not.toContain("0123456789abcdef");
    expect(redactSecrets("لا اتصال بالشبكة")).toBe("لا اتصال بالشبكة");
  });
});
