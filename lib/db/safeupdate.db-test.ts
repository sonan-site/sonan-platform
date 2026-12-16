import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * لا UPDATE ولا DELETE بلا WHERE في دوالّ القاعدة.
 *
 * **العطب الذي أنشأ هذا الملف (١٦ ديسمبر ٢٠٢٦):** Supabase يحمّل `pg-safeupdate` لطلبات الموقع
 * (`authenticator`)، فيرفض كل تحديثٍ أو حذفٍ بلا شرط. و`fn_draw_paper` وزّعت حصص الكتب بـ
 * `update pg_temp.draw_books set quota = …` بلا شرط، فتعذّر بدء التجريبي على الحي، ونجح في
 * الاختبارات لأنها تتصل بـ`postgres` بلا هذه الإضافة. وتحميلها في الاختبار يحتاج مشرفاً.
 *
 * فالفحص **بنيوي**: يقرأ أجسام دوالّ plpgsql في `public` كلها، فالدالة القادمة تدخله وحدها.
 * والشرط الذي لا يقيّد شيئاً يُكتب `where true` صراحةً.
 */

let db: Client;

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
});

describe("safeupdate", () => {
  it("**كل UPDATE وDELETE في الدوالّ بشرط WHERE**، وإلا رفضه الحي", async () => {
    const { rows } = await db.query<{ fn: string; st: string }>(`
      with f as (
        select p.oid::regprocedure::text fn, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') src
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        join pg_language l on l.oid = p.prolang
        where n.nspname = 'public' and l.lanname = 'plpgsql'
      ), s as (
        select fn, btrim(regexp_replace(st, '\\s+', ' ', 'g')) st
        from f, regexp_split_to_table(src, ';') st
      )
      select fn, left(st, 160) st from s
      where (st ~* '(^|\\s)update\\s+\\S+(\\s+\\w+)?\\s+set\\s' or st ~* '(^|\\s)delete\\s+from\\s')
        and st !~* '\\swhere(\\s|$)'
      order by fn`);
    expect(rows).toEqual([]);
  });
});
