-- ════════════════════════════════════════════════════════════════════════════
-- النهائي من الخطة كاملة، ومعيار «لم يحفظ» (adr/0083، قرار الراعي ٢١ ديسمبر ٢٠٢٦)
--
-- خفض الراعي شرط حجز النهائي من إتمام الخطة إلى ٨٠٪ من أحاديثها، والأسئلة من الخطة كاملة كأنه أتمّها.
-- والشرط نفسه بيانات (exams.entry_percentage) تُضبط في الحي بإذن مستقل؛ وهذه الهجرة ما يلزم الكود:
--
-- ١ · fn_exam_pool: الشفهي (النهائي) من نصيب مساره كله، لا ممّا بلغه في لقطة الأهلية. والتجريبي كما هو
--     (ممّا بلغه الآن)، وعن بعد كما هو. وحصص الكتب في fn_draw_paper تتبع المجمَّع، فتصير على الخطة كلها.
-- ٢ · deduction_criteria.zeroes_question: معيارٌ يصفّر درجة السؤال في النهائي («لم يحفظ»: عجز عن البدء
--     بعد مفتاح البداية)، في النهائي والتجريبي. وفي التجريبي يُعرض سؤاله أيضاً في «أحاديث تحتاج مراجعة».
--     fn_evaluation_total وfn_trial_result وfn_judge_sheet تقرؤه، وحارس المعيار المستعمَل يشمله.
-- ٣ · fn_booking_place: رسالة الرفض بالنسبة لا بإتمام الخطة.
-- ٤ · fn_my_bookable: عمود for_exam (نوعٌ مربوط باختبار)، لتنبيه صفحة الحجز أن أسئلة النهائي من الخطة كاملة.
--
-- بنية: عمود zeroes_question · سياسات: لا شيء (سياسات deduction_criteria تشمل العمود) ·
-- منح: fn_my_bookable لـauthenticated كما كانت.
--
-- تراجع: نعم — حذف العمود، وإعادة fn_exam_pool من 20261020120000_exam_scope.sql، وfn_evaluation_total من
--   20261216100100_trial_exam.sql، وfn_trial_result من 20261216130000_trial_score.sql، وfn_judge_sheet من
--   20261216100100_trial_exam.sql، وfn_guard_used_criterion من 20261208100000_question_patterns.sql،
--   وfn_booking_place وfn_my_bookable من 20261217130000_booking_gate_after_sorting.sql.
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

-- ══ ١ · البنية ══

alter table public.deduction_criteria
  add column zeroes_question boolean not null default false;
comment on column public.deduction_criteria.zeroes_question is
  'adr/0083 | يصفّر درجة السؤال في النهائي («لم يحفظ»). وفي التجريبي لا خصم به، ويُعرض سؤاله للمراجعة.';

-- ══ ٢ · النهائي من الخطة كاملة ══

select pg_temp.patch_n('public.fn_exam_pool(uuid, uuid, uuid[])'::regprocedure,
$o$    -- التقريب أو القياس بالأيام (مراجعة الخطة م٤ · م٥). والشفهي كما هو: ما بلغه في لقطة الأهلية.$o$,
$n$    -- التقريب أو القياس بالأيام (مراجعة الخطة م٤ · م٥). والشفهي (النهائي) من نصيب مساره كله، ولو تأهّل
    -- بأقل من إتمامه (adr/0083). والتجريبي ممّا بلغه الآن.$n$);
select pg_temp.patch_n('public.fn_exam_pool(uuid, uuid, uuid[])'::regprocedure,
$o$                   else coalesce(me.reached, 0) end$o$,
$n$                   when me.exam_type = 'oral' then me.share
                   else coalesce(me.reached, 0) end$n$);

-- ══ ٣ · «لم يحفظ» ══

-- النهائي: سؤالٌ عُلِّم بمعيارٍ مصفِّر درجته صفر.
create or replace function public.fn_evaluation_total(p_evaluation_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case
    when exists (select 1 from public.evaluation_deductions d
                 join public.deduction_criteria c on c.id = d.criterion_id
                 where d.evaluation_answer_id = ea.id and d.deleted_at is null and c.zeroes_question) then 0
    else greatest(0, q.score
      - coalesce((
          select sum(c.deduction_value * d.times) from public.evaluation_deductions d
          join public.deduction_criteria c on c.id = d.criterion_id
          where d.evaluation_answer_id = ea.id and d.deleted_at is null
        ), 0)
      - coalesce(qp.opening_deduction, 0) * cardinality(ea.opened))
  end), 0)
  from public.evaluation_answers ea
  join public.questions q on q.id = ea.question_id
  left join public.question_patterns qp on qp.id = q.pattern_id
  where ea.evaluation_id = p_evaluation_id and ea.deleted_at is null;
$$;
revoke all on function public.fn_evaluation_total(uuid) from public;

-- التجريبي كالنهائي (قرار الراعي ٢١ ديسمبر ١٥:١٥): المصفِّر يجعل السؤال صفراً، ولا يُعدّ في الأخطاء؛
-- سؤاله في review (نصّه وجوابه) لا في mistakes إلا إن كان فيه خطأٌ غيره.
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$           greatest(0, q.score
             - coalesce((select sum(c.deduction_value * (m.value)::int)
                         from jsonb_each_text(r.marks) m
                         join public.deduction_criteria c on c.id = (m.key)::uuid), 0)
             - coalesce(qp.opening_deduction, 0) * cardinality(r.opened)) as got$o$,
$n$           case when exists (select 1 from jsonb_each_text(r.marks) m
                             join public.deduction_criteria c on c.id = (m.key)::uuid
                             where c.zeroes_question) then 0
           else greatest(0, q.score
             - coalesce((select sum(c.deduction_value * (m.value)::int)
                         from jsonb_each_text(r.marks) m
                         join public.deduction_criteria c on c.id = (m.key)::uuid), 0)
             - coalesce(qp.opening_deduction, 0) * cardinality(r.opened)) end as got,
           exists (select 1 from jsonb_each_text(r.marks) m
                   join public.deduction_criteria c on c.id = (m.key)::uuid
                   where c.zeroes_question) as not_memorized,
           exists (select 1 from jsonb_each_text(r.marks) m
                   join public.deduction_criteria c on c.id = (m.key)::uuid
                   where not c.zeroes_question) as has_errors$n$);
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$    join public.deduction_criteria c on c.id = (m.key)::uuid
    group by c.id, c.label, c.sort_order$o$,
$n$    join public.deduction_criteria c on c.id = (m.key)::uuid
    where not c.zeroes_question
    group by c.id, c.label, c.sort_order$n$);
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$                              from jsonb_each_text(r.marks) m join public.deduction_criteria c on c.id = (m.key)::uuid)$o$,
$n$                              from jsonb_each_text(r.marks) m join public.deduction_criteria c on c.id = (m.key)::uuid
                              where not c.zeroes_question)$n$);
select pg_temp.patch_n('public.fn_trial_result(uuid)'::regprocedure,
$o$                 from ans r where r.marks <> '{}'::jsonb or r.opened_errors > 0)$o$,
$n$                 from ans r where r.has_errors or r.opened_errors > 0),
    -- «أحاديث تحتاج مراجعة» (adr/0083): ما عُلِّم «لم يحفظ»، بنصّه الصحيح.
    'review', (select coalesce(jsonb_agg(jsonb_build_object('text', r.text, 'answer', r.answer) order by r.ord), '[]')
               from ans r where r.not_memorized)$n$);

-- ورقة المحكّم: المعيار المصفِّر يُعرف، فتقول الورقة «يصفّر السؤال» وتحسب درجته صفراً كالقاعدة.
select pg_temp.patch_n('public.fn_judge_sheet(uuid, uuid, uuid)'::regprocedure,
$o$jsonb_build_object('id', c.id, 'label', c.label, 'value', c.deduction_value,$o$,
$n$jsonb_build_object('id', c.id, 'label', c.label, 'value', c.deduction_value,
                                                                  'zeroes', c.zeroes_question,$n$);

-- المعيار المستعمَل: تصفيره كقيمته، لا يتغيّر بعد أن يُخصم به.
select pg_temp.patch_n('public.fn_guard_used_criterion()'::regprocedure,
$o$  if (new.label, new.deduction_value, new.question_id, new.program_id)
     is not distinct from (old.label, old.deduction_value, old.question_id, old.program_id) then$o$,
$n$  if (new.label, new.deduction_value, new.zeroes_question, new.question_id, new.program_id)
     is not distinct from (old.label, old.deduction_value, old.zeroes_question, old.question_id, old.program_id) then$n$);

-- ══ ٤ · الحجز ══

select pg_temp.patch_n('public.fn_booking_place(uuid, uuid, int, int, uuid)'::regprocedure,
$o$'هذه المواعيد لمن تأهّل للاختبار — أتمّ خطتك أولاً'$o$,
$n$'هذه المواعيد لمن تأهّل للاختبار — لم تبلغ نسبة الإنجاز المطلوبة بعد'$n$);

-- for_exam: نوعٌ مربوطٌ باختبار — صفحة الحجز تنبّه أن أسئلته من الخطة كاملة. تغيير نوع الإرجاع يلزمه إسقاط.
do $do$
declare
  v_def text := replace(pg_get_functiondef('public.fn_my_bookable(uuid)'::regprocedure), chr(13) || chr(10), chr(10));
  v_old_ret text := 'closes_at timestamp with time zone, mine boolean)';
  v_old_sel text := $o$                 where b.slot_id = s.id and b.participant_id = v_pa.id and b.cancelled_at is null and b.deleted_at is null)
  from public.booking_types t$o$;
begin
  if position(v_old_ret in v_def) = 0 or position(v_old_sel in v_def) = 0 then
    raise exception 'fn_my_bookable: موضع التبديل غير موجود';
  end if;
  v_def := replace(v_def, v_old_ret, 'closes_at timestamp with time zone, mine boolean, for_exam boolean)');
  v_def := replace(v_def, v_old_sel, $n$                 where b.slot_id = s.id and b.participant_id = v_pa.id and b.cancelled_at is null and b.deleted_at is null),
         t.exam_id is not null
  from public.booking_types t$n$);
  drop function public.fn_my_bookable(uuid);
  execute v_def;
end;
$do$;
revoke all on function public.fn_my_bookable(uuid) from public, anon;
grant execute on function public.fn_my_bookable(uuid) to authenticated;
