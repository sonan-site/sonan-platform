-- ════════════════════════════════════════════════════════════════════════════
-- السحب تحت safeupdate (عيب في adr/0073، قِيس على الحي ١٦ ديسمبر ٢٠٢٦)
--
-- Supabase يحمّل pg-safeupdate لطلبات الموقع (PostgREST)، فيرفض كل UPDATE أو DELETE بلا WHERE.
-- وfn_draw_paper توزّع حصص الكتب بـ«update pg_temp.draw_books set quota = …» بلا شرط، فيفشل بدء
-- التجريبي على الحي برسالة إنجليزية («تعذّر بدء المحاولة»)، وينجح في القاعدة مباشرة وفي الاختبارات.
-- والدالة نفسها يسحب بها النهائي الشفهي. الإصلاح «where true» على ذلك السطر وحده، بلا تغيير في المنطق.
--
-- البنية: لا شيء · السياسات: لا شيء · المنح: لا تغيير (create or replace يُبقي منح الدالة).
-- ════════════════════════════════════════════════════════════════════════════

create or replace function pg_temp.patch_n(p_fn regprocedure, p_old text, p_new text, p_times int default 1)
returns void language plpgsql as $$
declare
  v_def text := replace(pg_get_functiondef(p_fn), chr(13) || chr(10), chr(10));
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '%: موضع التبديل ليس % مرة', p_fn, p_times;
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

select pg_temp.patch_n('public.fn_draw_paper(uuid, uuid, int, uuid[], uuid, boolean)'::regprocedure,
$o$update pg_temp.draw_books set quota = (p_n * units) / v_units;$o$,
$n$update pg_temp.draw_books set quota = (p_n * units) / v_units where true;$n$);
