-- ════════════════════════════════════════════════════════════════════════════
-- سحب الورقة يعمل تحت safeupdate (إصلاح adr/0073)
--
-- طلبات الموقع تمرّ بدور authenticator، وSupabase يحمّل له safeupdate: يرفض UPDATE وDELETE بلا WHERE.
-- وحصص الكتب في fn_draw_paper تُحدَّث بلا WHERE، فيفشل كل سحبٍ يوزّع على الكتب من الموقع
-- («UPDATE requires a WHERE clause»، 21000) — التجريبي والنهائي معاً — ويمرّ في الاختبارات
-- لأنها تتصل مباشرةً بلا safeupdate. ظهر على الحي في أول تجربة للتجريبي (١٦ ديسمبر ٢٠٢٦).
--
-- الإصلاح «where true» على السطر وحده؛ لا تغيير في المنطق. ومسحُ دوال public كلها على الحي
-- لم يجد غيره (بقيتها ON CONFLICT … DO UPDATE، ولا يمسّها safeupdate).
--
-- البنية: لا شيء · السياسات: لا شيء · المنح: لا تغيير (create or replace يحفظ المنح).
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

select pg_temp.patch_n('public.fn_draw_paper(uuid,uuid,integer,uuid[],uuid,boolean)'::regprocedure,
$o$update pg_temp.draw_books set quota = (p_n * units) / v_units;$o$,
$n$update pg_temp.draw_books set quota = (p_n * units) / v_units where true;$n$);
