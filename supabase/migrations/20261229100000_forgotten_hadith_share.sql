-- ════════════════════════════════════════════════════════════════════════════
-- «لم يحفظ» يخصم نصيب الحديث المنسي لا السؤال كله (adr/0085، قرار الراعي ٢٩ ديسمبر ٢٠٢٦)
--
-- كان المعيار المصفِّر (deduction_criteria.zeroes_question، adr/0083) يصفّر السؤال كله، فمن نسي حديثاً من
-- ثلاثة خسر العشر كاملة. فصار: يُضغط مرةً عن كل حديثٍ منسي، ولكل مرةٍ نصيبُ حديثٍ من درجة السؤال.
-- والسؤال ذو الحديث الواحد (ومنه الإكمال وعزو الراوي) يبقى صفراً كما كان.
--
-- ١ · fn_question_hadiths: كم حديثاً يُطلب في السؤال — مشتقٌّ لا مخزَّن:
--     «ما بعده» (فتحٌ بلا خصم): عدد سطور كلمات الفتح، والحديث الأول منها لأن المشارك يقرؤه؛
--     التسميع (فتحٌ بخصم): العدد المطلوب في نص السؤال، لا سطور الفتح — فهي كل أحاديث الراوي المقبولة؛
--     بلا كلمات فتح (الإكمال، عزو الراوي): واحد.
-- ٢ · fn_question_points: درجة السؤال — الموضع الواحد للنهائي والتجريبي. ومفتاح بداية الحديث المنسي لا يُخصم
--     معه (لكل خطأ خصمٌ واحد، adr/0076).
-- ٣ · fn_evaluation_total وfn_trial_result تحسبان بها.
-- ٤ · fn_judge_sheet وfn_trial_state ترسلان hadiths، وfn_trial_state ترسل zeroes — ليقف العدّاد عند عدد الأحاديث.
--     والدرجات المعروضة بمنزلتين، لأن الأنصبة كسور.
--
-- بنية: لا شيء · سياسات: لا شيء · منح: الدالتان الجديدتان داخليتان، لا منحة لدورٍ تطبيقي.
--
-- أثر: نتائج التجريبي المسلَّمة تُحسب عند عرضها، فما عُلِّم فيه «لم يحفظ» في سؤالٍ متعدد الأحاديث ترتفع درجته.
--
-- تراجع: نعم — إعادة الدوال الخمس من 20261221100000_final_full_plan_not_memorized.sql وما ترقّعه (وكشف الجلسة من 20261011150000)،
--   ثم حذف الدالتين الجديدتين.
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

comment on column public.deduction_criteria.zeroes_question is
  'adr/0085 | يخصم نصيب الحديث المنسي من درجة السؤال («لم يحفظ»)، والسؤال كله إن كان حديثاً واحداً. في النهائي والتجريبي.';

-- ══ ١ · عدد أحاديث السؤال ══

create function public.fn_question_hadiths(p_text text, p_opening_words text, p_opening_deduction numeric)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_opening_words, ''), E' \t\r\n') = '' then 1
    when coalesce(p_opening_deduction, 0) > 0 then
      case when p_text like '%ثلاثة أحاديث%' then 3 when p_text like '%حديثين%' then 2 else 1 end
    else (select count(*)::int from regexp_split_to_table(p_opening_words, E'\n') l where btrim(l, E' \t\r') <> '')
  end;
$$;
revoke all on function public.fn_question_hadiths(text, text, numeric) from public, anon, authenticated, service_role;

-- ══ ٢ · درجة السؤال ══

create function public.fn_question_points(
  p_score numeric, p_hadiths int, p_forgotten int, p_deductions numeric, p_opening_deduction numeric, p_opened int
)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_forgotten >= p_hadiths then 0
    else greatest(0, p_score * (p_hadiths - p_forgotten) / p_hadiths
                     - p_deductions
                     - coalesce(p_opening_deduction, 0) * greatest(0, p_opened - p_forgotten))
  end;
$$;
revoke all on function public.fn_question_points(numeric, int, int, numeric, numeric, int) from public, anon, authenticated, service_role;

-- ══ ٣ · النهائي والتجريبي ══

create or replace function public.fn_evaluation_total(p_evaluation_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(public.fn_question_points(
    q.score, public.fn_question_hadiths(q.text, q.opening_words, qp.opening_deduction),
    d.forgotten, d.deductions, qp.opening_deduction, cardinality(ea.opened))), 0)
  from public.evaluation_answers ea
  join public.questions q on q.id = ea.question_id
  left join public.question_patterns qp on qp.id = q.pattern_id
  cross join lateral (
    select coalesce(sum(x.times) filter (where c.zeroes_question), 0)::int as forgotten,
           coalesce(sum(c.deduction_value * x.times) filter (where not c.zeroes_question), 0) as deductions
    from public.evaluation_deductions x
    join public.deduction_criteria c on c.id = x.criterion_id
    where x.evaluation_answer_id = ea.id and x.deleted_at is null
  ) d
  where ea.evaluation_id = p_evaluation_id and ea.deleted_at is null;
$$;
revoke all on function public.fn_evaluation_total(uuid) from public, anon, authenticated;

select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$    left join public.question_patterns qp on qp.id = q.pattern_id
    where r.attempt_id$o$,
$n$    left join public.question_patterns qp on qp.id = q.pattern_id
    cross join lateral (
      select coalesce(sum((m.value)::int) filter (where c.zeroes_question), 0)::int as forgotten,
             coalesce(sum(c.deduction_value * (m.value)::int) filter (where not c.zeroes_question), 0) as deductions
      from jsonb_each_text(r.marks) m
      join public.deduction_criteria c on c.id = (m.key)::uuid
    ) d
    where r.attempt_id$n$);
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$           case when coalesce(qp.opening_deduction, 0) > 0 then cardinality(r.opened) else 0 end as opened_errors,$o$,
$n$           case when coalesce(qp.opening_deduction, 0) > 0 then greatest(0, cardinality(r.opened) - d.forgotten) else 0 end as opened_errors,$n$);
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$           case when exists (select 1 from jsonb_each_text(r.marks) m
                             join public.deduction_criteria c on c.id = (m.key)::uuid
                             where c.zeroes_question) then 0
           else greatest(0, q.score
             - coalesce((select sum(c.deduction_value * (m.value)::int)
                         from jsonb_each_text(r.marks) m
                         join public.deduction_criteria c on c.id = (m.key)::uuid), 0)
             - coalesce(qp.opening_deduction, 0) * cardinality(r.opened)) end as got,
           exists (select 1 from jsonb_each_text(r.marks) m
                   join public.deduction_criteria c on c.id = (m.key)::uuid
                   where c.zeroes_question) as not_memorized,$o$,
$n$           public.fn_question_points(q.score, public.fn_question_hadiths(q.text, q.opening_words, qp.opening_deduction),
             d.forgotten, d.deductions, qp.opening_deduction, cardinality(r.opened)) as got,
           d.forgotten > 0 as not_memorized,$n$);
-- الأنصبة كسورٌ (١٠ ÷ ٣): تُعرض الدرجة بمنزلتين، والنسبة تُحسب قبل التقريب.
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$(select coalesce(sum(got), 0) from ans)$o$,
$n$(select round(coalesce(sum(got), 0), 2) from ans)$n$);

-- ══ ٤ · الورقتان ══

select pg_temp.patch_n('public.fn_judge_sheet(uuid, uuid, uuid)'::regprocedure,
$o$        'opening_deduction', qp.opening_deduction,$o$,
$n$        'opening_deduction', qp.opening_deduction,
        'hadiths', public.fn_question_hadiths(q.text, q.opening_words, qp.opening_deduction),$n$);
select pg_temp.patch_n('public.fn_judge_sheet(uuid, uuid, uuid)'::regprocedure,
$o$else public.fn_evaluation_total(je.id) end$o$,
$n$else round(public.fn_evaluation_total(je.id), 2) end$n$);

-- كشف الجلسة للإدارة: درجة المحكّم بمنزلتين كورقته.
select pg_temp.patch_n('public.fn_session_evaluations(uuid)'::regprocedure,
$o$then null else public.fn_evaluation_total(je.id) end$o$,
$n$then null else round(public.fn_evaluation_total(je.id), 2) end$n$);

select pg_temp.patch_n('public.fn_trial_state(uuid, int)'::regprocedure,
$o$               'opening_is_error', coalesce(qp.opening_deduction, 0) > 0,$o$,
$n$               'opening_is_error', coalesce(qp.opening_deduction, 0) > 0,
               'hadiths', public.fn_question_hadiths(q.text, q.opening_words, qp.opening_deduction),$n$);
select pg_temp.patch_n('public.fn_trial_state(uuid, int)'::regprocedure,
$o$jsonb_build_object('id', c.id, 'label', c.label, 'description', c.description)$o$,
$n$jsonb_build_object('id', c.id, 'label', c.label, 'description', c.description, 'zeroes', c.zeroes_question)$n$, 2);
