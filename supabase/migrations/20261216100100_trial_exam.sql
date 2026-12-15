-- الاختبار التجريبي بديل المرحلي، والفتح بمفتاح الحديث، والخصم بعدد مرات الوقوع، وقاعدتا السحب (adr/0073).
--
-- ١ · نوع `trial`: محاولاتٌ فوق remote_attempts/remote_answers، بلا وقتٍ ولا درجة ولا اجتياز ولا محكّم.
--     المحاولة تُحسب من بدئها وتُستأنف، وتُختم بإغلاق النافذة. والأسئلة شفهية (oral/both بجوابها)
--     مما بلغه المشارك الآن، بعدد أسئلة الاختبار.
-- ٢ · المختبِر يعلّم على جوال المشارك بأسماء معايير الخصم بلا قيمها (أو «بلا خطأ»)، وما فُتح عليه
--     من الأحاديث. والنتيجة: عدد الأسئلة السليمة وقائمة الأخطاء بأنواعها، بلا درجة.
-- ٣ · الفتح (للتجريبي والنهائي): عمود questions.opening_words سطرٌ لكل حديث، و
--     question_patterns.opening_deduction خصم الحديث المفتوح (فارغ = لا خصم، كـ«ما بعده»).
-- ٤ · الخصم بعدد مرات الوقوع: evaluation_deductions.times، وevaluation_answers.opened لما فُتح.
--     fn_evaluation_total = Σ أقصى(٠، الدرجة − Σ القيمة × المرات − خصم الفتح × المفتوح).
-- ٥ · السحب (fn_draw_paper) للتجريبي والنهائي: لا يجتمع سؤالان تتداخل أحاديثهما (questions.unit_sequences،
--     وفارغه = وحدته) إلا الأصل وتابعه، والورقة موزّعة على كتب المسار بنسبة أحاديثها فيما بلغه.
--     وحصة الكتاب تغلب حصة الصعوبة، فإن قصرت الورقة أُرخيت حصص الكتب، ومنع التداخل لا يُرخى.
-- ٦ · fn_my_exams تُظهر التجريبي، وتُخفي اختباراً عن بعد أُغلقت نافذته ولم يدخله المشارك.
-- ٧ · fn_announce_trial: إعلان التجريبي في الجرس لمن يحقّ له، مرةً للاختبار.
--
-- تراجع: نعم — الدوال من 20261208100000_question_patterns.sql و20261214100000_single_timer.sql
--   و20261012130000_final_hardening.sql و20261012120000_exam_hardening.sql و20261020120000_exam_scope.sql،
--   وحذف الأعمدة السبعة والدوال الجديدة، وقيد الإعداد بلا فرع trial. ويفشل حذف الأعمدة بلا خسارةٍ
--   إن وُجدت محاولات تجريبية أو خصومٌ مكرّرة: pnpm db:backup قبله.

-- ══ ١ · البنية ══

alter table public.exams drop constraint chk_exams_settings_by_type;
alter table public.exams add constraint chk_exams_settings_by_type
  check (
    case exam_type
      when 'remote' then
        seconds_per_question is not null and max_skips is not null and max_attempts is not null
        and judge_count is null and award_percentage is null
      when 'oral' then
        judge_count is not null and award_percentage is not null
        and seconds_per_question is null and max_skips is null and max_attempts is null
        and opens_at is null and closes_at is null
      -- التجريبي: محاولاتٌ ونافذة، بلا وقتٍ ولا تخطٍّ ولا محكّمين ولا شرطٍ ولا نسبة دخول (adr/0073).
      when 'trial' then
        max_attempts is not null and stage = 'interim'
        and seconds_per_question is null and max_skips is null
        and judge_count is null and award_percentage is null
        and prerequisite_exam_id is null and entry_percentage is null
      else false
    end
  );

alter table public.questions
  add column opening_words text,
  add column unit_sequences int[],
  add constraint chk_questions_opening_words
    check (opening_words is null or char_length(opening_words) <= 6000),
  add constraint chk_questions_unit_sequences
    check (unit_sequences is null
           or (cardinality(unit_sequences) between 1 and 60 and array_position(unit_sequences, null) is null
               and 0 < all (unit_sequences)));
comment on column public.questions.opening_words is
  'adr/0073 | مفتاح كل حديثٍ في الجواب، سطرٌ لكل حديث بترتيب أحاديث «الجواب للمحكّم». فارغ = لا فتح في هذا السؤال.';
comment on column public.questions.unit_sequences is
  'adr/0073 | أرقام كل الأحاديث التي يمسّها السؤال، لمنع اجتماع سؤالين تتداخل أحاديثهما. فارغ = وحدته وحدها.';

alter table public.question_patterns
  add column opening_deduction numeric(4,2),
  add constraint chk_question_patterns_opening check (opening_deduction is null or opening_deduction between 0 and 10);
comment on column public.question_patterns.opening_deduction is
  'adr/0073 | خصم كل حديثٍ فُتح على المشارك في أسئلة هذا النمط. فارغ = الفتح بلا خصم («ما بعده»).';

alter table public.remote_answers
  add column marks jsonb not null default '{}'::jsonb,
  add column opened int[] not null default '{}',
  add constraint chk_remote_answers_marks check (jsonb_typeof(marks) = 'object');
comment on column public.remote_answers.marks is
  'adr/0073 | التجريبي: {معرّف المعيار: عدد المرات} مما علّمه المختبِر. و answered_at وقت التعليم (فارغ = لم يُعلَّم).';
comment on column public.remote_answers.opened is
  'adr/0073 | التجريبي: رتب الأحاديث (من ١) التي فُتح فيها على المشارك.';

alter table public.evaluation_deductions
  add column times smallint not null default 1,
  add constraint chk_evaluation_deductions_times check (times between 1 and 20);
comment on column public.evaluation_deductions.times is
  'adr/0073 | عدد مرات وقوع الخطأ في السؤال. الخصم = قيمة المعيار × المرات.';

alter table public.evaluation_answers
  add column opened int[] not null default '{}';
comment on column public.evaluation_answers.opened is
  'adr/0073 | رتب الأحاديث (من ١) التي فتح فيها المحكّم على المشارك. خصمها من opening_deduction لنمط السؤال.';

-- ══ ٢ · مساعدات ══

/** عدد أحاديث الجواب: كتلٌ بينها سطرٌ فارغ. */
create or replace function public.fn_answer_blocks(p_text text)
returns int
language sql
immutable
set search_path = ''
as $$
  select count(*)::int from regexp_split_to_table(btrim(coalesce(p_text, '')), '\n[ \t\r]*\n') b
  where btrim(b) <> '';
$$;

/** رقعةٌ على تعريف دالّةٍ حيّ: كل مواضع النص القديم، بعددٍ متوقَّع. */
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

-- ══ ٣ · المحاولة: المهلة والبوابة والبدء والحارس ══

/** مهلة المحاولة: وقتٌ واحد من بدئها في عن بعد، وإغلاق النافذة في التجريبي. فارغ = بلا مهلة. */
create or replace function public.fn_attempt_deadline(p_attempt_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when e.exam_type = 'trial' then e.closes_at
              when e.seconds_per_question is null then null
              else a.started_at + make_interval(secs => e.question_count * e.seconds_per_question + 2)
         end
  from public.remote_attempts a join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id;
$$;

create or replace function public.fn_exam_started(p_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when e.exam_type in ('remote', 'trial')
              then exists (select 1 from public.remote_attempts a where a.exam_id = e.id)
              else e.sorted_at is not null
                   or exists (select 1 from public.session_participants sp join public.exam_sessions s on s.id = sp.session_id
                               where s.exam_id = e.id)
         end
  from public.exams e where e.id = p_exam_id;
$$;

create or replace function public.fn_exam_gate(p_exam_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e        record;
  pa       record;
  v_pid    uuid := public.fn_exam_participant(p_exam_id);
  v_pct    numeric;
  v_best   record;
  v_pre    record;
  v_out    text[] := '{}';
begin
  select * into e from public.exams where id = p_exam_id and deleted_at is null;
  if e.id is null or e.exam_type not in ('remote', 'trial') then
    return array['الاختبار غير متاح'];
  end if;
  if v_pid is null then
    return array['لست مسجّلاً في هذا البرنامج'];
  end if;
  select * into pa from public.participants where id = v_pid;

  if e.track_id is not null and e.track_id is distinct from pa.track_id then
    return array['هذا الاختبار لمسارٍ غير مسارك'];
  end if;
  if not public.fn_follows_plan(pa.status) then
    return array['مشاركتك لا تتيح الاختبار الآن'];
  end if;

  -- المفتوحة تُستأنف ما لم تنقضِ مهلتها.
  if exists (select 1 from public.remote_attempts a
              where a.exam_id = p_exam_id and a.participant_id = v_pid and a.submitted_at is null
                and a.deleted_at is null and not public.fn_attempt_done(a.id)) then
    return v_out;
  end if;

  if e.opens_at is not null and now() < e.opens_at then
    v_out := array_append(v_out, 'لم تُفتح نافذة الاختبار بعد');
  end if;
  if e.closes_at is not null and now() > e.closes_at then
    v_out := array_append(v_out, 'أُغلقت نافذة الاختبار');
  end if;

  if e.entry_percentage is not null then
    select p.percent into v_pct from public.fn_progress_at(v_pid, now()) p;
    if coalesce(v_pct, 0) < e.entry_percentage then
      v_out := array_append(v_out, format('يُفتح لك بإنجاز %s٪ من خطتك — إنجازك الآن %s٪',
        trim_scale(e.entry_percentage), trim_scale(coalesce(v_pct, 0))));
    end if;
  end if;

  if e.prerequisite_exam_id is not null then
    select * into v_pre from public.exams where id = e.prerequisite_exam_id;
    if v_pre.exam_type <> 'remote' or not coalesce((select b.passed from public.fn_exam_best(v_pre.id, v_pid) b), false) then
      v_out := array_append(v_out, format('يُشترط اجتياز «%s» أولاً', v_pre.name));
    end if;
  end if;

  -- التجريبي بلا اجتياز (adr/0073): المحاولات وحدها تمنع.
  select * into v_best from public.fn_exam_best(p_exam_id, v_pid);
  if e.exam_type = 'remote' and v_best.passed then
    v_out := array_append(v_out, 'اجتزت هذا الاختبار');
  elsif coalesce(v_best.attempts, 0) >= e.max_attempts then
    v_out := array_append(v_out, 'استنفدت محاولاتك');
  end if;

  return v_out;
end;
$$;

drop function public.fn_my_exams(uuid);
create function public.fn_my_exams(p_participant_id uuid)
returns table (
  exam_id uuid, name text, stage public.exam_stage,
  opens_at timestamptz, closes_at timestamptz,
  question_count int, seconds_per_question int, max_skips int, max_attempts int,
  pass_percentage numeric, entry_percentage numeric,
  attempts int, best_percent numeric, passed boolean, open_attempt_id uuid, blockers text[],
  exam_type public.exam_type
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pa record;
begin
  select * into pa from public.participants
  where id = p_participant_id and deleted_at is null and user_id = (select auth.uid());
  if pa.id is null then
    return;
  end if;

  return query
    select e.id, e.name, e.stage, e.opens_at, e.closes_at,
           e.question_count, e.seconds_per_question, e.max_skips, e.max_attempts,
           e.pass_percentage, e.entry_percentage,
           coalesce(b.attempts, 0),
           case when e.exam_type = 'remote' then b.best_percent end,
           e.exam_type = 'remote' and coalesce(b.passed, false),
           (select a.id from public.remote_attempts a
             where a.exam_id = e.id and a.participant_id = pa.id and a.submitted_at is null
               and a.deleted_at is null and not public.fn_attempt_done(a.id)),
           public.fn_exam_gate(e.id),
           e.exam_type
    from public.exams e
    cross join lateral public.fn_exam_best(e.id, pa.id) b
    where e.program_id = pa.program_id and e.deleted_at is null and e.exam_type in ('remote', 'trial')
      and (e.track_id is null or e.track_id = pa.track_id)
      and (e.opens_at is null or now() >= e.opens_at - interval '7 days')
      -- أُغلقت نافذته ولم يدخله: لا بطاقة له (قفل المرحلي، adr/0073).
      and not (e.closes_at is not null and now() > e.closes_at and coalesce(b.attempts, 0) = 0)
    order by e.opens_at nulls first, e.created_at;
end;
$$;

-- حارس الإعداد: قفل التجريبي بعد بدئه، وختم محاولاته بتغيير الإغلاق.
select pg_temp.patch_n('public.fn_guard_exam_settings()'::regprocedure,
$o$  elsif v_started then
    v_locked := array['pass_percentage', 'question_count', 'judge_count',$o$,
$n$  elsif v_started and old.exam_type = 'trial' then
    v_locked := array['question_count', 'track_id',
                      'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct'];
  elsif v_started then
    v_locked := array['pass_percentage', 'question_count', 'judge_count',$n$);
select pg_temp.patch_n('public.fn_guard_exam_settings()'::regprocedure,
$o$  if old.exam_type = 'remote' and new.closes_at is distinct from old.closes_at then$o$,
$n$  if old.exam_type in ('remote', 'trial') and new.closes_at is distinct from old.closes_at then$n$);

-- التغطية: التجريبي لكل محاولاته، ونطاقه ما بلغه.
select pg_temp.patch_n('public.fn_bank_coverage(uuid)'::regprocedure,
$o$case when e.exam_type = 'remote' then coalesce(e.max_attempts, 1) else 1 end$o$,
$n$case when e.exam_type in ('remote', 'trial') then coalesce(e.max_attempts, 1) else 1 end$n$, 2);

-- ══ ٤ · التجريبي: الحالة والتعليم والإنهاء والنتيجة ══

/** محاولة تجريبية لصاحبها مقفولة، أو خطأ. */
create or replace function public.fn_my_trial_locked(p_attempt_id uuid)
returns public.remote_attempts
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.remote_attempts;
begin
  a := public.fn_my_attempt_locked(p_attempt_id);
  if a.id is null or (select e.exam_type from public.exams e where e.id = a.exam_id) <> 'trial' then
    raise exception 'المحاولة غير موجودة' using errcode = 'P0002';
  end if;
  return a;
end;
$$;

/**
 * نتيجة المحاولة التجريبية: بلا درجة — السليم، وغير المعلَّم، والأخطاء بأنواعها، والأسئلة التي فيها خطأ
 * بنص حديثها. والفتح خطأٌ حيث لنمطه خصم (التسميع)، وبلا خطأ حيث لا خصم («ما بعده»).
 */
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
           case when coalesce(qp.opening_deduction, 0) > 0 then cardinality(r.opened) else 0 end as opened_errors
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
    select 'فُتح عليك في التسميع', 1000000, sum(opened_errors)::int from ans having sum(opened_errors) > 0
  )
  select jsonb_build_object(
    'total', (select count(*) from paper),
    'marked', (select count(*) from ans),
    'clean', (select count(*) from ans where marks = '{}'::jsonb and opened_errors = 0),
    'unmarked', (select count(*) from paper) - (select count(*) from ans),
    'opened', (select coalesce(sum(cardinality(opened)), 0) from ans),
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
 * الورقة للمختبِر: كل سؤالٍ بنصه ونمطه (بلا صعوبة) وجوابه ومفاتيحه، وما علّمه. والمعايير بأسمائها بلا قيمها.
 * والمسلَّمة ترجع نتيجتها. و p_index آخر سؤالٍ عُرض، للعودة إليه.
 */
create or replace function public.fn_trial_state(p_attempt_id uuid, p_index int default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.remote_attempts := public.fn_my_trial_locked(p_attempt_id);
  e record;
begin
  select * into e from public.exams where id = a.exam_id;

  if a.submitted_at is null and public.fn_attempt_done(a.id) then
    update public.remote_attempts set submitted_at = public.fn_attempt_deadline(a.id)
     where id = a.id returning * into a;
  end if;

  if a.submitted_at is not null then
    return jsonb_build_object(
      'status', 'submitted', 'exam', e.name, 'attempt_no', a.attempt_no, 'max_attempts', e.max_attempts,
      'result', public.fn_trial_result(a.id)
    );
  end if;

  if p_index is not null and p_index between 1 and cardinality(a.question_ids) then
    update public.remote_attempts set current_index = p_index - 1 where id = a.id returning * into a;
  end if;

  return jsonb_build_object(
    'status', 'open', 'exam', e.name, 'attempt_no', a.attempt_no, 'max_attempts', e.max_attempts,
    'closes_at', e.closes_at,
    'index', least(a.current_index, cardinality(a.question_ids) - 1) + 1,
    'total', cardinality(a.question_ids),
    'criteria', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'description', c.description)
                                           order by c.sort_order, c.created_at), '[]')
                 from public.deduction_criteria c
                 where c.program_id = e.program_id and c.question_id is null and c.deleted_at is null),
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'text', q.text, 'pattern', qp.name,
               'answer', q.correct_answer_text,
               'opening_words', nullif(btrim(coalesce(q.opening_words, '')), ''),
               -- الفتح يُعدّ خطأً أم لا — بلا قيمة الخصم.
               'opening_is_error', coalesce(qp.opening_deduction, 0) > 0,
               'marked', r.answered_at is not null,
               'marks', coalesce(r.marks, '{}'::jsonb),
               'opened', coalesce(to_jsonb(r.opened), '[]'::jsonb),
               'criteria', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'description', c.description)
                                                      order by c.sort_order, c.created_at), '[]')
                            from public.deduction_criteria c
                            where c.question_id = q.id and c.deleted_at is null)
             ) order by x.ord), '[]')
      from unnest(a.question_ids) with ordinality as x(qid, ord)
      join public.questions q on q.id = x.qid
      left join public.question_patterns qp on qp.id = q.pattern_id
      left join public.remote_answers r on r.attempt_id = a.id and r.question_id = q.id and r.deleted_at is null
    )
  );
end;
$$;

/**
 * تعليم المختبِر سؤالاً: معاييره بتكرارها (المكرّر يُعدّ مرات)، وفارغها «بلا خطأ»، وما فُتح من أحاديثه.
 * p_criterion_ids فارغ القيمة (null) يمحو التعليم. وبعد الإغلاق أو التسليم يُعلَم بـ`late`.
 */
create or replace function public.fn_trial_mark(p_attempt_id uuid, p_question_id uuid,
                                                p_criterion_ids uuid[], p_opened int[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a       public.remote_attempts := public.fn_my_trial_locked(p_attempt_id);
  q       record;
  v_prog  uuid := (select program_id from public.exams where id = a.exam_id);
  v_marks jsonb;
  v_open  int[];
begin
  if a.submitted_at is not null or public.fn_attempt_done(a.id) then
    return jsonb_build_object('ok', false, 'late', true);
  end if;
  if not (p_question_id = any(a.question_ids)) then
    raise exception 'السؤال ليس في ورقتك' using errcode = '42501';
  end if;

  if p_criterion_ids is null then
    update public.remote_answers set answered_at = null, marks = '{}', opened = '{}'
     where attempt_id = a.id and question_id = p_question_id;
    return jsonb_build_object('ok', true, 'late', false);
  end if;

  select qq.* into q from public.questions qq where qq.id = p_question_id;

  if exists (select 1 from unnest(p_criterion_ids) cid
              where cid is null or not exists (
                select 1 from public.deduction_criteria c
                where c.id = cid and c.program_id = v_prog and c.deleted_at is null
                  and (c.question_id is null or c.question_id = p_question_id))) then
    raise exception 'معيار خطأٍ غير معروف' using errcode = '23514';
  end if;
  select coalesce(jsonb_object_agg(cid, n), '{}') into v_marks
  from (select cid, count(*) as n from unnest(p_criterion_ids) cid group by cid) t;
  if exists (select 1 from jsonb_each_text(v_marks) m where m.value::int > 20) then
    raise exception 'الخطأ الواحد لا يُعلَّم أكثر من ٢٠ مرة في السؤال' using errcode = '23514';
  end if;

  v_open := coalesce((select array_agg(distinct o order by o) from unnest(coalesce(p_opened, '{}')) o), '{}');
  if cardinality(v_open) > 0 then
    if nullif(btrim(coalesce(q.opening_words, '')), '') is null then
      raise exception 'لا فتح في هذا السؤال' using errcode = '23514';
    end if;
    if exists (select 1 from unnest(v_open) o
                where o is null or o < 1 or o > greatest(public.fn_answer_blocks(q.correct_answer_text), 1)) then
      raise exception 'رتبة الحديث المفتوح خارج أحاديث الجواب' using errcode = '23514';
    end if;
  end if;

  insert into public.remote_answers (attempt_id, question_id, marks, opened, answered_at)
  values (a.id, p_question_id, v_marks, v_open, now())
  on conflict (attempt_id, question_id) do update
    set marks = excluded.marks, opened = excluded.opened, answered_at = excluded.answered_at;
  return jsonb_build_object('ok', true, 'late', false);
end;
$$;

/** إنهاء المحاولة التجريبية: تُسلَّم وترجع نتيجتها. */
create or replace function public.fn_trial_finish(p_attempt_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.remote_attempts := public.fn_my_trial_locked(p_attempt_id);
begin
  if a.submitted_at is null then
    update public.remote_attempts
       set submitted_at = case when public.fn_attempt_done(a.id) then public.fn_attempt_deadline(a.id) else now() end
     where id = a.id;
  end if;
  return public.fn_trial_state(p_attempt_id);
end;
$$;

/** أرقام التجريبي للإدارة — بلا أسماء (adr/0073). */
create or replace function public.fn_trial_stats(p_exam_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e record;
begin
  select * into e from public.exams where id = p_exam_id and deleted_at is null;
  if e.id is null or not public.fn_has_permission('exams.manage', e.program_id) then
    raise exception 'لا تملك عرض هذا الاختبار' using errcode = '42501';
  end if;
  if e.exam_type <> 'trial' then
    raise exception 'ليس اختباراً تجريبياً' using errcode = '23514';
  end if;

  return (
    with att as (
      select a.* from public.remote_attempts a where a.exam_id = p_exam_id and a.deleted_at is null
    ), per as (
      select participant_id, count(*)::int as n from att group by participant_id
    ), ans as (
      select r.*, case when coalesce(qp.opening_deduction, 0) > 0 then cardinality(r.opened) else 0 end as opened_errors
      from public.remote_answers r join att a on a.id = r.attempt_id
      join public.questions q on q.id = r.question_id
      left join public.question_patterns qp on qp.id = q.pattern_id
      where r.answered_at is not null and r.deleted_at is null and r.question_id = any(a.question_ids)
    ), errs as (
      select c.label, c.sort_order, sum((m.value)::int)::int as n
      from ans r cross join lateral jsonb_each_text(r.marks) m
      join public.deduction_criteria c on c.id = (m.key)::uuid
      group by c.id, c.label, c.sort_order
      union all
      select 'الفتح في التسميع', 1000000, sum(opened_errors)::int from ans having sum(opened_errors) > 0
    )
    select jsonb_build_object(
      'eligible', (select count(*) from public.participants pa
                   where pa.program_id = e.program_id and pa.deleted_at is null and pa.user_id is not null
                     and public.fn_follows_plan(pa.status)
                     and (e.track_id is null or pa.track_id = e.track_id)),
      'participants', (select count(*) from per),
      'attempts', (select count(*) from att),
      'finished', (select count(*) from att where public.fn_attempt_done(att.id)),
      'by_attempts', (select coalesce(jsonb_object_agg(n, c), '{}') from (select n, count(*) as c from per group by n) t),
      'marked', (select count(*) from ans),
      'clean', (select count(*) from ans where marks = '{}'::jsonb and opened_errors = 0),
      'opened', (select coalesce(sum(cardinality(opened)), 0) from ans),
      'opened_errors', (select coalesce(sum(opened_errors), 0) from ans),
      'errors', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', n) order by n desc, sort_order), '[]')
                 from errs)
    )
  );
end;
$$;

-- ══ ٥ · الإعلان ══

insert into public.notification_kinds (code, label) values
  ('trial_opened', 'الاختبار التجريبي متاح')
on conflict (code) do nothing;

/**
 * إعلان التجريبي في الجرس وعلى الجهاز لكل مشاركٍ يحقّ له — مرةً للاختبار (مفتاح trial_opened:<الاختبار>).
 * يُرفض قبل فتح النافذة وبعد إغلاقها: الإشعار يَعِد باختبارٍ متاح. يُرجع عدد من وصلهم الآن.
 */
create or replace function public.fn_announce_trial(p_exam_id uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e   record;
  v_n int;
begin
  select * into e from public.exams where id = p_exam_id and deleted_at is null;
  if e.id is null or not public.fn_has_permission('exams.manage', e.program_id) then
    raise exception 'لا تملك إدارة هذا الاختبار' using errcode = '42501';
  end if;
  if e.exam_type <> 'trial' then
    raise exception 'الإعلان للاختبار التجريبي وحده' using errcode = '23514';
  end if;
  if (e.opens_at is not null and now() < e.opens_at) or (e.closes_at is not null and now() > e.closes_at) then
    raise exception 'نافذة الاختبار ليست مفتوحة الآن' using errcode = '23514';
  end if;

  insert into public.notifications (recipient_id, kind, payload, status, sent_at, ref_key)
  select pa.user_id, 'trial_opened',
         jsonb_build_object('participant_id', pa.id, 'program_id', pa.program_id,
                            'exam_id', e.id, 'exam_name', e.name),
         'sent', now(), 'trial_opened:' || e.id
  from public.participants pa
  where pa.program_id = e.program_id
    and pa.user_id is not null and pa.deleted_at is null
    and public.fn_follows_plan(pa.status)
    and (e.track_id is null or pa.track_id = e.track_id)
  on conflict (recipient_id, ref_key) where deleted_at is null do nothing;
  get diagnostics v_n = row_count;

  perform public.fn_write_audit('trial_announced', 'exams', e.id, null, jsonb_build_object('recipients', v_n));
  return v_n;
end;
$$;

select pg_temp.patch_n('public.fn_my_notifications(integer)'::regprocedure,
$o$              when n.kind = 'bookings_opened' then n.payload ->> 'type_name' end,$o$,
$n$              when n.kind = 'bookings_opened' then n.payload ->> 'type_name'
              when n.kind = 'trial_opened' then n.payload ->> 'exam_name' end,$n$);
select pg_temp.patch_n('public.fn_push_claim(integer)'::regprocedure,
$o$              when c.kind = 'bookings_opened' then c.payload ->> 'type_name' end,$o$,
$n$              when c.kind = 'bookings_opened' then c.payload ->> 'type_name'
              when c.kind = 'trial_opened' then c.payload ->> 'exam_name' end,$n$);

-- ══ ٦ · التحكيم: الخصم بعدد مرات الوقوع، والفتح ══

/** مجموع التقييم: لكل سؤال أقصى(٠، الدرجة − Σ القيمة × المرات − خصم الفتح × المفتوح). */
create or replace function public.fn_evaluation_total(p_evaluation_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(greatest(0, q.score
    - coalesce((
        select sum(c.deduction_value * d.times) from public.evaluation_deductions d
        join public.deduction_criteria c on c.id = d.criterion_id
        where d.evaluation_answer_id = ea.id and d.deleted_at is null
      ), 0)
    - coalesce(qp.opening_deduction, 0) * cardinality(ea.opened)
  )), 0)
  from public.evaluation_answers ea
  join public.questions q on q.id = ea.question_id
  left join public.question_patterns qp on qp.id = q.pattern_id
  where ea.evaluation_id = p_evaluation_id and ea.deleted_at is null;
$$;
revoke all on function public.fn_evaluation_total(uuid) from public;

drop function public.fn_judge_mark(uuid, uuid, uuid, uuid[], uuid, text);
/**
 * تعليم المحكّم سؤالاً. المعيار المكرّر في p_criterion_ids يُعدّ مرات (adr/0073)، و p_opened رتب الأحاديث
 * المفتوحة (فارغ القيمة = يبقى ما كان). يُدقَّق التغيّر لا كل نقرة.
 */
create function public.fn_judge_mark(
  p_session_id     uuid,
  p_participant_id uuid,
  p_question_id    uuid,
  p_criterion_ids  uuid[],
  p_judge_id       uuid default null,
  p_reason         text default null,
  p_opened         int[] default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_judge  uuid := public.fn_evaluation_judge(p_session_id, p_judge_id);
  v_prog   uuid := public.fn_session_program(p_session_id);
  v_eval   uuid;
  v_ans    uuid;
  v_appr   timestamptz;
  v_before uuid[];
  v_obefore int[];
  v_new    uuid[] := coalesce((select array_agg(x order by x) from unnest(coalesce(p_criterion_ids, '{}')) x), '{}');
  v_open   int[];
  q        record;
begin
  if not exists (select 1 from public.session_participants
                  where session_id = p_session_id and participant_id = p_participant_id and deleted_at is null
                    and p_question_id = any(question_ids)) then
    raise exception 'السؤال ليس من أسئلة هذا المشارك' using errcode = '23514';
  end if;

  insert into public.judge_evaluations (session_id, judge_id, participant_id)
  values (p_session_id, v_judge, p_participant_id)
  on conflict (session_id, judge_id, participant_id) where deleted_at is null do nothing;
  select id, approved_at into v_eval, v_appr from public.judge_evaluations
  where session_id = p_session_id and judge_id = v_judge and participant_id = p_participant_id and deleted_at is null;
  if v_appr is not null then
    raise exception 'اعتُمد التقييم وأُقفل — يُعاد فتحه من الإدارة' using errcode = '23514';
  end if;
  -- اكتمل له عدد اللجنة من غيره (بعد استبدال محكّم): تقييمٌ زائد يغيّر المتوسط.
  if (select count(distinct je.judge_id) from public.judge_evaluations je
       where je.session_id = p_session_id and je.participant_id = p_participant_id
         and je.judge_id <> v_judge and je.approved_at is not null and je.deleted_at is null)
     >= (select e.judge_count from public.exam_sessions s join public.exams e on e.id = s.exam_id where s.id = p_session_id) then
    raise exception 'اكتمل تقييم هذا المشارك من لجنته — لا يُقيَّم ثانيةً' using errcode = '23514';
  end if;

  select ea.id,
         coalesce((select array_agg(d.criterion_id order by d.criterion_id) from public.evaluation_deductions d
                   cross join generate_series(1, d.times)
                   where d.evaluation_answer_id = ea.id and d.deleted_at is null), '{}'),
         ea.opened
    into v_ans, v_before, v_obefore
  from public.evaluation_answers ea where ea.evaluation_id = v_eval and ea.question_id = p_question_id and ea.deleted_at is null;
  v_obefore := coalesce(v_obefore, '{}');

  -- المعيار الحيّ للبرنامج وللسؤال، أو المؤرشف إن كان معلَّماً من قبل (لا يُضاف جديداً).
  if exists (select 1 from unnest(v_new) cid
              where not exists (select 1 from public.deduction_criteria c
                                 where c.id = cid and c.program_id = v_prog
                                   and (c.question_id is null or c.question_id = p_question_id)
                                   and (c.deleted_at is null or cid = any(coalesce(v_before, '{}'))))) then
    raise exception 'معيار خصمٍ غير معروف' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(v_new) cid group by cid having count(*) > 20) then
    raise exception 'الخطأ الواحد لا يُعلَّم أكثر من ٢٠ مرة في السؤال' using errcode = '23514';
  end if;

  select qq.correct_answer_text, qq.opening_words into q from public.questions qq where qq.id = p_question_id;
  v_open := case when p_opened is null then v_obefore
                 else coalesce((select array_agg(distinct o order by o) from unnest(p_opened) o), '{}') end;
  if cardinality(v_open) > 0 and v_open is distinct from v_obefore then
    if nullif(btrim(coalesce(q.opening_words, '')), '') is null then
      raise exception 'لا فتح في هذا السؤال' using errcode = '23514';
    end if;
    if exists (select 1 from unnest(v_open) o
                where o is null or o < 1 or o > greatest(public.fn_answer_blocks(q.correct_answer_text), 1)) then
      raise exception 'رتبة الحديث المفتوح خارج أحاديث الجواب' using errcode = '23514';
    end if;
  end if;

  if v_judge <> (select auth.uid()) then
    if btrim(coalesce(p_reason, '')) = '' then
      raise exception 'اذكر سبب الإدخال عن المحكّم' using errcode = '23514';
    end if;
    insert into public.retroactive_entries (evaluation_id, entered_by, reason)
    values (v_eval, (select auth.uid()), btrim(p_reason));
  end if;

  insert into public.evaluation_answers (evaluation_id, question_id, opened)
  values (v_eval, p_question_id, v_open)
  on conflict (evaluation_id, question_id) where deleted_at is null
    do update set evaluated_at = now(), opened = excluded.opened
  returning id into v_ans;

  update public.evaluation_deductions set deleted_at = now()
   where evaluation_answer_id = v_ans and deleted_at is null and not (criterion_id = any(v_new));
  update public.evaluation_deductions d set times = t.n
    from (select cid, count(*)::smallint as n from unnest(v_new) cid group by cid) t
   where d.evaluation_answer_id = v_ans and d.deleted_at is null and d.criterion_id = t.cid and d.times <> t.n;
  insert into public.evaluation_deductions (evaluation_answer_id, criterion_id, times)
  select v_ans, cid, count(*)::smallint from unnest(v_new) cid group by cid
  on conflict (evaluation_answer_id, criterion_id) where deleted_at is null do nothing;

  if v_before is distinct from v_new or v_obefore is distinct from v_open then
    perform public.fn_write_audit('evaluation_marked', 'judge_evaluations', v_eval,
      jsonb_build_object('question_id', p_question_id, 'criteria', v_before, 'opened', v_obefore),
      jsonb_build_object('question_id', p_question_id, 'criteria', v_new, 'opened', v_open, 'judge_id', v_judge));
  end if;

  update public.exam_sessions set status = 'in_progress', opened_at = coalesce(opened_at, now())
   where id = p_session_id and status = 'scheduled';

  return public.fn_judge_sheet(p_session_id, p_participant_id, p_judge_id);
end;
$$;

/** الورقة — المعيار المكرّر يتكرّر في marked بعدد مراته، والمفاتيح وما فُتح وخصمه (adr/0073). */
create or replace function public.fn_judge_sheet(p_session_id uuid, p_participant_id uuid, p_judge_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_judge uuid := public.fn_evaluation_judge(p_session_id, p_judge_id);
  sp      record;
  je      record;
  v_prog  uuid := public.fn_session_program(p_session_id);
begin
  select * into sp from public.session_participants
  where session_id = p_session_id and participant_id = p_participant_id and deleted_at is null;
  if sp.id is null then
    raise exception 'المشارك ليس في هذه الجلسة' using errcode = 'P0002';
  end if;
  select * into je from public.judge_evaluations
  where session_id = p_session_id and participant_id = p_participant_id and judge_id = v_judge and deleted_at is null;

  return jsonb_build_object(
    'participant', (select jsonb_build_object('name', pr.full_name, 'registration_no', pa.registration_no)
                    from public.participants pa join public.profiles pr on pr.user_id = pa.user_id
                    where pa.id = p_participant_id),
    'approved', je.approved_at is not null,
    'total', case when je.id is null then 0 else public.fn_evaluation_total(je.id) end,
    'max', (select coalesce(sum(q.score), 0) from public.questions q where q.id = any(sp.question_ids)),
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'text', q.text, 'answer', q.correct_answer_text, 'score', q.score,
        'pattern', qp.name,
        'opening_words', nullif(btrim(coalesce(q.opening_words, '')), ''),
        'opening_deduction', qp.opening_deduction,
        'opened', coalesce(to_jsonb(ea.opened), '[]'::jsonb),
        'evaluated', ea.id is not null,
        'marked', coalesce((select jsonb_agg(d.criterion_id) from public.evaluation_deductions d
                            cross join generate_series(1, d.times)
                            where d.evaluation_answer_id = ea.id and d.deleted_at is null), '[]'::jsonb),
        'criteria', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'value', c.deduction_value,
                                                                  'description', c.description,
                                                                  'archived', c.deleted_at is not null)
                                               order by c.question_id nulls first, c.sort_order, c.created_at), '[]'::jsonb)
                     from public.deduction_criteria c
                     where c.program_id = v_prog and (c.question_id is null or c.question_id = q.id)
                       and (c.deleted_at is null
                            or exists (select 1 from public.evaluation_deductions d
                                        where d.evaluation_answer_id = ea.id and d.criterion_id = c.id and d.deleted_at is null)))
      ) order by n), '[]'::jsonb)
      from unnest(sp.question_ids) with ordinality as u(qid, n)
      join public.questions q on q.id = u.qid
      left join public.question_patterns qp on qp.id = q.pattern_id
      left join public.evaluation_answers ea on ea.evaluation_id = je.id and ea.question_id = q.id and ea.deleted_at is null
    )
  );
end;
$$;

-- ══ ٧ · البنك: كلمات الفتح وأحاديث السؤال ══

select pg_temp.patch_n('public.fn_save_question(uuid, uuid, jsonb)'::regprocedure,
$o$  v_id       uuid;
begin$o$,
$n$  v_id       uuid;
  -- adr/0073: مفتاح كل حديث سطراً، وأحاديث السؤال كلها لمنع التداخل.
  v_opening  text := nullif(btrim(coalesce(p_q ->> 'opening_words', '')), '');
  v_seqs     int[];
begin$n$);

select pg_temp.patch_n('public.fn_save_question(uuid, uuid, jsonb)'::regprocedure,
$o$  if p_question_id is null then
    insert into public.questions$o$,
$n$  if jsonb_typeof(p_q -> 'unit_sequences') = 'array' and jsonb_array_length(p_q -> 'unit_sequences') > 0 then
    begin
      select array_agg(distinct (x)::int order by (x)::int) into v_seqs
      from jsonb_array_elements_text(p_q -> 'unit_sequences') x;
    exception when others then
      raise exception '«أحاديث السؤال» أرقامٌ صحيحة' using errcode = '23514';
    end;
    if exists (select 1 from unnest(v_seqs) s
                where not exists (select 1 from public.content_units u
                                   where u.program_id = p_program_id and u.deleted_at is null and u.sequence = s)) then
      raise exception '«أحاديث السؤال» فيها رقمٌ ليس في مادة البرنامج' using errcode = '23514';
    end if;
  end if;
  if v_opening is not null then
    if v_type <> 'open' then
      raise exception 'كلمات الفتح للسؤال الشفهي وحده' using errcode = '23514';
    end if;
    if (select count(*) from regexp_split_to_table(v_opening, '\n') l where btrim(l) <> '')
       <> public.fn_answer_blocks(v_answer) then
      raise exception 'كلمات الفتح سطرٌ لكل حديثٍ في الجواب — عدد الأسطر % وعدد الأحاديث %',
        (select count(*) from regexp_split_to_table(v_opening, '\n') l where btrim(l) <> ''),
        public.fn_answer_blocks(v_answer) using errcode = '23514';
    end if;
  end if;

  if p_question_id is null then
    insert into public.questions$n$);

select pg_temp.patch_n('public.fn_save_question(uuid, uuid, jsonb)'::regprocedure,
$o$                                  correct_answer_text, pattern_id, parent_question_id)
    values (
      p_program_id, v_track, v_unit, btrim(p_q ->> 'text'), v_type, v_usage,
      coalesce(nullif(p_q ->> 'score', '')::numeric, 1), v_answer, v_pattern, v_parent
    )$o$,
$n$                                  correct_answer_text, pattern_id, parent_question_id, opening_words, unit_sequences)
    values (
      p_program_id, v_track, v_unit, btrim(p_q ->> 'text'), v_type, v_usage,
      coalesce(nullif(p_q ->> 'score', '')::numeric, 1), v_answer, v_pattern, v_parent, v_opening, v_seqs
    )$n$);

select pg_temp.patch_n('public.fn_save_question(uuid, uuid, jsonb)'::regprocedure,
$o$           parent_question_id = case when p_q ? 'parent_question_id' then v_parent else parent_question_id end$o$,
$n$           parent_question_id = case when p_q ? 'parent_question_id' then v_parent else parent_question_id end,
           opening_words = case when p_q ? 'opening_words' then v_opening else opening_words end,
           unit_sequences = case when p_q ? 'unit_sequences' then v_seqs else unit_sequences end$n$);

-- ══ ٨ · السحب: منع التداخل وتوزيع الكتب ══

/**
 * يصلح السؤال للورقة الآن؟ لا يتداخل مع ما اختير إلا أصله أو تابعه أو أخوه (adr/0073)، وكتابه لم يبلغ
 * حصته ما دام p_book. تقرأ جدولَي السحب المؤقتين لـfn_draw_paper.
 */
create or replace function public.fn_draw_fits(p_id uuid, p_book boolean)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  d record;
begin
  select * into d from pg_temp.draw_pool where id = p_id;
  if exists (select 1 from pg_temp.draw_pool o
              where o.picked and o.id <> d.id and o.hs && d.hs
                and o.id is distinct from d.parent and o.parent is distinct from d.id
                and not (o.parent is not null and o.parent = d.parent)) then
    return false;
  end if;
  if exists (select 1 from pg_temp.draw_extra x where x.hs && d.hs
               and x.id is distinct from d.parent and x.parent is distinct from d.id) then
    return false;
  end if;
  if p_book and d.book is not null
     and (select count(*) from pg_temp.draw_pool o where o.picked and o.book = d.book)
         >= coalesce((select b.quota from pg_temp.draw_books b where b.book = d.book), 0) then
    return false;
  end if;
  return true;
end;
$$;

-- ورقة الاختبار (adr/0069 · adr/0073). p_like: سؤالٌ يُستبدل، فيُسحب له بديلٌ أوليّ من نمطه ثم مستواه،
-- لا يتداخل مع بقية p_exclude. p_least_seen: الأقل ظهوراً أولاً (عن بعد والتجريبي)، والشفهي عشوائي.
-- تُرجع حتى p_n سؤالاً، وقصرها عن p_n يحكم فيه المستدعي برسالته القائمة.
create or replace function public.fn_draw_paper(p_exam_id uuid, p_participant_id uuid, p_n int,
                                                p_exclude uuid[], p_like uuid, p_least_seen boolean)
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e          record;
  lk         record;
  r          record;
  c          record;
  v_dist     boolean;
  v_book     boolean := true;
  v_ids      uuid[];
  v_quota    int[];
  v_short    int[] := array[0, 0, 0];
  v_order    int[];
  v_seq      int := 0;
  v_k        int;
  v_i        int;
  v_need     int;
  v_got      int;
  v_lvl      int;
  v_from     int;
  v_repl     uuid;
  v_units    int;
  v_left     int;
begin
  if coalesce(p_n, 0) <= 0 then
    return '{}';
  end if;
  select * into e from public.exams where id = p_exam_id;
  v_dist := e.difficulty_easy_pct is not null
            and exists (select 1 from public.question_patterns qp
                         where qp.program_id = e.program_id and qp.deleted_at is null);

  create temp table if not exists draw_pool (
    id uuid primary key, pattern uuid, lvl int, prank int, parent uuid,
    seen int not null, rnd float8 not null, brnd float8,
    picked boolean not null default false, seq int,
    hs int[] not null, book uuid, unit int
  ) on commit drop;
  create temp table if not exists draw_books (book uuid primary key, units int not null, quota int not null default 0)
    on commit drop;
  create temp table if not exists draw_extra (id uuid primary key, parent uuid, hs int[] not null) on commit drop;
  truncate pg_temp.draw_pool, pg_temp.draw_books, pg_temp.draw_extra;

  -- ترتيب النمط داخل صعوبته كما تعرضه الشاشة: sort_order ثم الأقدم — فالتعادل لا يُكسر بالمعرّف.
  insert into pg_temp.draw_pool (id, pattern, lvl, prank, parent, seen, rnd, hs, book, unit)
  select q.id, p.id,
         case p.difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 end,
         p.rk, q.parent_question_id,
         case when p_least_seen then coalesce(s.n, 0) else 0 end, random(),
         coalesce(q.unit_sequences, array[u.sequence]), u.section_id, u.sequence
  from public.fn_exam_pool(p_exam_id, p_participant_id, coalesce(p_exclude, '{}')) x
  join public.questions q on q.id = x
  join public.content_units u on u.id = q.content_unit_id
  left join (select qp.id, qp.difficulty,
                    row_number() over (partition by qp.difficulty order by qp.sort_order, qp.created_at, qp.id)::int as rk
             from public.question_patterns qp
             where qp.program_id = e.program_id and qp.deleted_at is null) p on p.id = q.pattern_id
  left join public.fn_exam_seen(p_exam_id, p_participant_id) s on p_least_seen and s.question_id = x;

  -- التابع لا يبقى إلا مع أصله في المجمَّع: حيّاً، وفي النطاق، وصالحاً للاستعمال، وغير مستبعَد.
  delete from pg_temp.draw_pool d
  where d.parent is not null and not exists (select 1 from pg_temp.draw_pool p where p.id = d.parent);

  -- البديل في التخطّي والاستبدال: أوليٌّ من نمط المستبدَل، ثم مستواه، ثم الأصعب الأقرب، ثم الأسهل، ثم بلا نمط.
  -- ولا يتداخل مع بقية الورقة (p_exclude سوى المستبدَل).
  if p_like is not null then
    insert into pg_temp.draw_extra (id, parent, hs)
    select q.id, q.parent_question_id, coalesce(q.unit_sequences, array[u.sequence])
    from public.questions q join public.content_units u on u.id = q.content_unit_id
    where q.id = any(coalesce(p_exclude, '{}')) and q.id <> p_like
      and q.id is distinct from (select q2.parent_question_id from public.questions q2 where q2.id = p_like);
    select q.pattern_id as pattern,
           case p.difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 end as lvl
      into lk
    from public.questions q left join public.question_patterns p on p.id = q.pattern_id and p.deleted_at is null
    where q.id = p_like;
    v_ids := '{}';
    for c in select d.id from pg_temp.draw_pool d
             where d.parent is null
             order by case when not v_dist or lk.lvl is null then 0
                           when d.pattern = lk.pattern then 0
                           when d.lvl = lk.lvl then 1
                           when d.lvl > lk.lvl then 1 + (d.lvl - lk.lvl)
                           when d.lvl < lk.lvl then 3 + (lk.lvl - d.lvl)
                           else 9 end,
                      d.seen,
                      case when v_dist then coalesce(d.prank, 0) else 0 end,
                      d.rnd loop
      exit when cardinality(v_ids) >= p_n;
      continue when not public.fn_draw_fits(c.id, false);
      v_ids := v_ids || c.id;
      update pg_temp.draw_pool set picked = true where id = c.id;
    end loop;
    return v_ids;
  end if;

  -- حصص الكتب: بنسبة أحاديث كل كتابٍ مما تمسّه أسئلة المجمَّع (أي ما بلغه)، والباقي لأكبر الكسور ثم للأسبق.
  insert into pg_temp.draw_books (book, units)
  select d.book, count(distinct h) from pg_temp.draw_pool d cross join unnest(d.hs) h
  where d.parent is null and d.book is not null group by d.book;
  v_units := (select sum(units) from pg_temp.draw_books);
  if coalesce(v_units, 0) > 0 then
    update pg_temp.draw_books set quota = (p_n * units) / v_units;
    v_left := p_n - (select sum(quota) from pg_temp.draw_books);
    update pg_temp.draw_books b set quota = b.quota + 1
      from (select bb.book from pg_temp.draw_books bb
            order by (p_n * bb.units) % v_units desc,
                     (select min(d.unit) from pg_temp.draw_pool d where d.book = bb.book)
            limit greatest(v_left, 0)) t
     where b.book = t.book;
  end if;

  if v_dist then
    v_quota := public.fn_difficulty_quotas(p_n, e.difficulty_easy_pct, e.difficulty_medium_pct, e.difficulty_hard_pct);

    -- أ · حصة كل نمطٍ له سؤالٌ أوليّ في المجمَّع: بالتساوي، والزيادة للأصعب ترتيباً.
    for v_lvl in reverse 3..1 loop
      select count(distinct pattern) into v_k from pg_temp.draw_pool where parent is null and lvl = v_lvl;
      continue when v_k = 0 or v_quota[v_lvl] = 0;
      v_i := 0;
      for r in select pattern from pg_temp.draw_pool where parent is null and lvl = v_lvl
               group by pattern order by min(prank), pattern loop
        v_i := v_i + 1;
        v_need := v_quota[v_lvl] / v_k + case when v_i <= v_quota[v_lvl] % v_k then 1 else 0 end;
        v_got := 0;
        for c in select id from pg_temp.draw_pool
                 where parent is null and pattern = r.pattern and not picked
                 order by seen, rnd loop
          exit when v_got >= v_need;
          continue when not public.fn_draw_fits(c.id, true);
          v_seq := v_seq + 1;
          v_got := v_got + 1;
          update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
        end loop;
      end loop;
    end loop;

    -- ب · نقصُ نمطٍ من أنماط مستواه: الأقل ظهوراً، والتعادل للأصعب ترتيباً.
    for v_lvl in reverse 3..1 loop
      v_short[v_lvl] := v_quota[v_lvl] - (select count(*) from pg_temp.draw_pool where picked and lvl = v_lvl);
      continue when v_short[v_lvl] <= 0;
      for c in select id from pg_temp.draw_pool
               where parent is null and lvl = v_lvl and not picked
               order by seen, prank, rnd loop
        exit when v_short[v_lvl] <= 0;
        continue when not public.fn_draw_fits(c.id, true);
        v_seq := v_seq + 1;
        update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
        v_short[v_lvl] := v_short[v_lvl] - 1;
      end loop;
    end loop;

    -- ج · نقصُ مستوى: من الأصعب الأقرب فالأبعد، ثم من الأسهل الأقرب فالأبعد.
    for v_lvl in reverse 3..1 loop
      continue when v_short[v_lvl] <= 0;
      v_order := case v_lvl when 3 then array[2, 1] when 2 then array[3, 1] else array[2, 3] end;
      foreach v_from in array v_order loop
        exit when v_short[v_lvl] <= 0;
        for c in select id from pg_temp.draw_pool
                 where parent is null and lvl = v_from and not picked
                 order by seen, prank, rnd loop
          exit when v_short[v_lvl] <= 0;
          continue when not public.fn_draw_fits(c.id, true);
          v_seq := v_seq + 1;
          update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
          v_short[v_lvl] := v_short[v_lvl] - 1;
        end loop;
      end loop;
    end loop;

    -- د · ثم ما بلا نمط.
    v_need := p_n - (select count(*) from pg_temp.draw_pool where picked);
    for c in select id from pg_temp.draw_pool
             where parent is null and lvl is null and not picked
             order by seen, rnd loop
      exit when v_need <= 0;
      continue when not public.fn_draw_fits(c.id, true);
      v_seq := v_seq + 1;
      v_need := v_need - 1;
      update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
    end loop;
  end if;

  -- بلا توزيع، أو بقي نقص: حصة الكتاب تغلب الصعوبة (adr/0073) — أيّ أوليٍّ صالح، الأقرب مستوىً لما نقص.
  -- ثم إن بقي نقص تُرخى حصص الكتب، ولا يُرخى منع التداخل.
  foreach v_book in array array[true, false] loop
    v_need := p_n - (select count(*) from pg_temp.draw_pool where picked);
    exit when v_need <= 0;
    for c in select id from pg_temp.draw_pool
             where parent is null and not picked
             order by seen, case when v_dist then coalesce(prank, 99) else 0 end, rnd loop
      exit when v_need <= 0;
      continue when not public.fn_draw_fits(c.id, v_book);
      v_seq := v_seq + 1;
      v_need := v_need - 1;
      update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
    end loop;
  end loop;

  -- هـ · التابع يحلّ محلّ آخر ما اختير في مستواه (من نمطه أولاً ثم من كتابه)، فلا تتغيّر أعداد المستويات،
  -- ولا يُقدَّم أكثر ظهوراً على أقلّ منه. فإن لم يوجد مستبدَل جاء الأصل وحده.
  -- والورقة الناقصة يُضاف إليها التابع بلا إزاحة: الإزاحة فيها تُسقط سؤالاً لا يعود (مراجعة ح٢).
  for r in select p.id from pg_temp.draw_pool p
           where p.picked and exists (select 1 from pg_temp.draw_pool x where x.parent = p.id and not x.picked)
           order by p.seq loop
    -- قائمة الحلقة تُقرأ مرّة عند فتحها: أصلٌ أُزيح بعدها لا يأتي تابعه (مراجعة ح١).
    continue when not exists (select 1 from pg_temp.draw_pool where id = r.id and picked);
    for c in select id, pattern, lvl, seen, book from pg_temp.draw_pool
             where parent = r.id and not picked order by seen, rnd loop
      continue when not public.fn_draw_fits(c.id, false);
      if (select count(*) from pg_temp.draw_pool where picked) < p_n then
        v_seq := v_seq + 1;
        update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
        continue;
      end if;
      v_repl := null;
      select d.id into v_repl from pg_temp.draw_pool d
      where d.picked and d.parent is null and d.id <> r.id
        and not exists (select 1 from pg_temp.draw_pool x where x.parent = d.id and x.picked)
        and d.seen >= c.seen
        and (not v_dist or d.lvl is not distinct from c.lvl)
      order by (d.pattern is not distinct from c.pattern) desc,
               (d.book is not distinct from c.book) desc,
               exists (select 1 from pg_temp.draw_pool x where x.parent = d.id),
               d.seq desc
      limit 1;
      continue when v_repl is null;
      update pg_temp.draw_pool set picked = false, seq = null where id = v_repl;
      v_seq := v_seq + 1;
      update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
    end loop;
  end loop;

  -- و · وإن بقي نقص: توابع أصولٍ في الورقة.
  v_need := p_n - (select count(*) from pg_temp.draw_pool where picked);
  for c in select d.id from pg_temp.draw_pool d
           where not d.picked and d.parent is not null
             and exists (select 1 from pg_temp.draw_pool p where p.id = d.parent and p.picked)
           order by d.seen, d.rnd loop
    exit when v_need <= 0;
    continue when not public.fn_draw_fits(c.id, false);
    v_seq := v_seq + 1;
    v_need := v_need - 1;
    update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
  end loop;

  -- ز · الترتيب: كتلٌ عشوائية، والتابع بعد أصله مباشرة.
  update pg_temp.draw_pool set brnd = random() where picked and parent is null;
  select array_agg(d.id order by coalesce(p.brnd, d.brnd), (d.parent is not null), d.seq) into v_ids
  from pg_temp.draw_pool d left join pg_temp.draw_pool p on p.id = d.parent
  where d.picked;
  return coalesce(v_ids, '{}');
end;
$$;

-- ══ ٨٫٥ · خصم الفتح على النمط: يُقفل كالصعوبة ══
-- تغييره بعد بدء اختبارٍ موزَّع يغيّر درجاتٍ محسوبة، فحكمه حكم الصعوبة والترتيب:
-- لا يتغيّر بعد القفل إلا تعديلاً رجعياً بسبب (fn_override_pattern)، ويدخل سجلّ التدقيق.

select pg_temp.patch_n('public.fn_guard_question_pattern()'::regprocedure,
  'if (new.difficulty, new.sort_order) is distinct from (old.difficulty, old.sort_order)',
  'if (new.difficulty, new.sort_order, new.opening_deduction) is distinct from (old.difficulty, old.sort_order, old.opening_deduction)');
select pg_temp.patch_n('public.fn_guard_question_pattern()'::regprocedure,
  'تغيير صعوبة النمط أو ترتيبه يغيّر عدالة السحب',
  'تغيير صعوبة النمط أو ترتيبه أو خصم الفتح فيه يغيّر عدالة السحب أو الدرجات');

select pg_temp.patch_n('public.fn_audit_question_pattern()'::regprocedure,
  '''sort_order'', old.sort_order,',
  '''sort_order'', old.sort_order, ''opening_deduction'', old.opening_deduction,');
select pg_temp.patch_n('public.fn_audit_question_pattern()'::regprocedure,
  '''sort_order'', new.sort_order,',
  '''sort_order'', new.sort_order, ''opening_deduction'', new.opening_deduction,');

-- التعديل الرجعي يقبل المفتاح opening_deduction: قيمةٌ من ٠ إلى ١٠، أو فارغ = بلا خصم.
select pg_temp.patch_n('public.fn_override_pattern(uuid, jsonb, text)'::regprocedure,
  '  update public.question_patterns set difficulty = v_diff where id = pt.id and difficulty <> v_diff;',
  '  if c ? ''opening_deduction'' then
    update public.question_patterns
       set opening_deduction = nullif(c ->> ''opening_deduction'', '''')::numeric
     where id = pt.id and opening_deduction is distinct from nullif(c ->> ''opening_deduction'', '''')::numeric;
  end if;
  update public.question_patterns set difficulty = v_diff where id = pt.id and difficulty <> v_diff;');

-- ══ ٩ · السياسات ══
-- لا تتغيّر: الأعمدة الجديدة تحت سياسات جداولها القائمة (قراءة المحاولة لصاحبها ولمدير البرنامج،
-- والبنك والتقييم لمن يملكهما). والكتابة من الدوال وحدها.

-- ══ ١٠ · المنح ══
revoke all on function public.fn_answer_blocks(text) from public, anon, authenticated;
revoke all on function public.fn_my_trial_locked(uuid) from public, anon, authenticated;
revoke all on function public.fn_trial_result(uuid) from public, anon, authenticated;
revoke all on function public.fn_draw_fits(uuid, boolean) from public, anon, authenticated;
revoke all on function public.fn_draw_paper(uuid, uuid, int, uuid[], uuid, boolean) from public, anon, authenticated;
revoke all on function public.fn_evaluation_total(uuid) from public, anon, authenticated;

revoke all on function public.fn_my_exams(uuid) from public, anon;
grant execute on function public.fn_my_exams(uuid) to authenticated;
revoke all on function public.fn_trial_state(uuid, int) from public, anon;
grant execute on function public.fn_trial_state(uuid, int) to authenticated;
revoke all on function public.fn_trial_mark(uuid, uuid, uuid[], int[]) from public, anon;
grant execute on function public.fn_trial_mark(uuid, uuid, uuid[], int[]) to authenticated;
revoke all on function public.fn_trial_finish(uuid) from public, anon;
grant execute on function public.fn_trial_finish(uuid) to authenticated;
revoke all on function public.fn_trial_stats(uuid) from public, anon;
grant execute on function public.fn_trial_stats(uuid) to authenticated;
revoke all on function public.fn_announce_trial(uuid) from public, anon;
grant execute on function public.fn_announce_trial(uuid) to authenticated;
revoke all on function public.fn_judge_mark(uuid, uuid, uuid, uuid[], uuid, text, int[]) from public, anon;
grant execute on function public.fn_judge_mark(uuid, uuid, uuid, uuid[], uuid, text, int[]) to authenticated;
