-- ════════════════════════════════════════════════════════════════════════════
-- ورقة التجريبي بقدر ما بلغه المشارك (adr/0074، قرار الراعي ١٥ ديسمبر ٢٠٢٦)
--
-- قِيس على الحي بعد تعريف التجريبي: ٥٧٦ من ٦٨٥ مشاركاً (٨٤٪) لا تكتمل ورقتهم، لأن الأسئلة
-- مما بلغه المشارك، وأكثرهم في أول خطته. فالتجريبي وحده يقبل ورقةً أقصر من عدد أسئلته:
-- تُسحب حتى عدد نهائي المسار، وأقلها ٣ أسئلة. والمرحلي عن بعد كما كان: ورقته كاملة أو لا يبدأ.
--
-- البنية: لا شيء · السياسات: لا شيء · المنح: لا تغيير (fn_start_attempt لـauthenticated كما هي).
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

select pg_temp.patch_n('public.fn_start_attempt(uuid)'::regprocedure,
$o$  if coalesce(cardinality(v_ids), 0) < e.question_count then
    raise exception 'أسئلة الاختبار لما بلغته لم تكتمل بعد — تواصل مع إدارة البرنامج'
      using errcode = '23514';
  end if;$o$,
$n$  if e.exam_type = 'trial' then
    -- التجريبي بقدر ما بلغه: حتى عدد أسئلته، وأقلّه ٣ (adr/0074).
    if coalesce(cardinality(v_ids), 0) < least(3, e.question_count) then
      raise exception 'التجريبي يحتاج ٣ أسئلة على الأقل مما حفظته، ولم تبلغها بعد — أكمل حفظك ثم ارجع إليه'
        using errcode = '23514';
    end if;
  elsif coalesce(cardinality(v_ids), 0) < e.question_count then
    raise exception 'أسئلة الاختبار لما بلغته لم تكتمل بعد — تواصل مع إدارة البرنامج'
      using errcode = '23514';
  end if;$n$);
