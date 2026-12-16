-- ════════════════════════════════════════════════════════════════════════════
-- درجة التجريبي بحسب تقييم المختبِر (adr/0076، قرار الراعي ١٦ ديسمبر ٢٠٢٦، ينقض «بلا درجة» في adr/0073)
--
-- واسم «فُتح عليك في التسميع» في الأخطاء صار «مفتاح البداية» (لا يلتبس بمعيار «الفتح»).
-- النتيجة تزيد ثلاثة مفاتيح: score وmax_score وpercent، بحساب النهائي نفسه (fn_evaluation_total):
-- كل سؤال أقصى(٠، درجته − Σ قيمة المعيار × مراته − خصم المفتاح × ما قُرئ)، على المعلَّم وحده.
--
-- ومعها fn_exam_criteria: معايير التحكيم بلا قيمها لصفحة الشرح قبل البدء.
--
-- البنية: لا شيء · السياسات: لا شيء · المنح: fn_trial_result كما هي، وfn_exam_criteria لـauthenticated وحده.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.fn_trial_result(p_attempt_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with paper as (
    select x.qid, x.ord from public.remote_attempts a cross join unnest(a.question_ids) with ordinality as x(qid, ord)
    where a.id = p_attempt_id
  ), ans as (
    select r.*, p.ord, q.text, q.correct_answer_text as answer, qp.name as pattern,
           coalesce(qp.opening_deduction, 0) > 0 as opening_is_error,
           case when coalesce(qp.opening_deduction, 0) > 0 then cardinality(r.opened) else 0 end as opened_errors,
           q.score as max_score,
           greatest(0, q.score
             - coalesce((select sum(c.deduction_value * (m.value)::int)
                         from jsonb_each_text(r.marks) m
                         join public.deduction_criteria c on c.id = (m.key)::uuid), 0)
             - coalesce(qp.opening_deduction, 0) * cardinality(r.opened)) as got
    from public.remote_answers r
    join paper p on p.qid = r.question_id
    join public.questions q on q.id = r.question_id
    left join public.question_patterns qp on qp.id = q.pattern_id
    where r.attempt_id = p_attempt_id and r.answered_at is not null and r.deleted_at is null
  ), errs as (
    select c.label, c.sort_order, sum((m.value)::int)::int as n
    from ans r cross join lateral jsonb_each_text(r.marks) m
    join public.deduction_criteria c on c.id = (m.key)::uuid
    group by c.id, c.label, c.sort_order
    union all
    select 'مفتاح البداية', 1000000, sum(opened_errors)::int from ans having sum(opened_errors) > 0
  )
  select jsonb_build_object(
    'total', (select count(*) from paper),
    'marked', (select count(*) from ans),
    'clean', (select count(*) from ans where marks = '{}'::jsonb and opened_errors = 0),
    'unmarked', (select count(*) from paper) - (select count(*) from ans),
    'opened', (select coalesce(sum(cardinality(opened)), 0) from ans),
    -- الدرجة بحساب النهائي (fn_evaluation_total) على المعلَّم وحده (adr/0076).
    'score', (select coalesce(sum(got), 0) from ans),
    'max_score', (select coalesce(sum(max_score), 0) from ans),
    'percent', (select case when coalesce(sum(max_score), 0) > 0
                            then round(100 * sum(got) / sum(max_score), 1) end from ans),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', n) order by n desc, sort_order), '[]')
               from errs),
    'mistakes', (select coalesce(jsonb_agg(jsonb_build_object(
                   'text', r.text, 'pattern', r.pattern, 'answer', r.answer, 'opened', r.opened_errors,
                   'errors', (select coalesce(jsonb_agg(jsonb_build_object('label', c.label, 'count', (m.value)::int)
                                                        order by c.sort_order), '[]')
                              from jsonb_each_text(r.marks) m join public.deduction_criteria c on c.id = (m.key)::uuid)
                 ) order by r.ord), '[]')
                 from ans r where r.marks <> '{}'::jsonb or r.opened_errors > 0)
  );
$$;

/**
 * معايير التحكيم لصفحة الشرح قبل البدء (adr/0076): أسماؤها وأوصافها بترتيبها، بلا قيمها — كما في ورقة
 * المختبِر. للمشارك في برنامج الاختبار وحده، والمعايير نفسها لا تُقرأ له من جدولها (سياستها للإدارة والمحكّم).
 */
create or replace function public.fn_exam_criteria(p_exam_id uuid)
returns table (id uuid, label text, description text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.label, c.description
  from public.exams e
  join public.deduction_criteria c on c.program_id = e.program_id and c.question_id is null and c.deleted_at is null
  where e.id = p_exam_id and e.deleted_at is null
    and public.fn_exam_participant(p_exam_id) is not null
  order by c.sort_order, c.created_at;
$$;
revoke all on function public.fn_exam_criteria(uuid) from public, anon;
grant execute on function public.fn_exam_criteria(uuid) to authenticated;
