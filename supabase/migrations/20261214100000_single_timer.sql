-- وقتٌ واحد للمحاولة عن بعد، والتنقّل الحر بين أسئلة الورقة، وإظهار نص الحديث، ورفع حدّي الخيار والجواب (adr/0070).
--
-- ١ · المهلة = started_at + الأسئلة × الزمن + ٢ث، ولو تجاوزت closes_at. والمنقضية مسلَّمةٌ حكماً كما كانت.
-- ٢ · fn_attempt_state ترجع الورقة كلها: أسئلتها وخياراتها واختيار المشارك و has_text، والوقت الباقي.
--     ولا ترجع خانة الجواب. و p_index يحفظ آخر سؤالٍ عُرض في current_index للعودة إليه.
-- ٣ · fn_answer_question تكتب جواب أي سؤالٍ في الورقة وتعيد كتابته، والاختيار الفارغ مسح. لا تحرّك ولا تسلّم.
--     وترجع الحالة بلا الأسئلة: الورقة بخياراتها الطويلة تُرسل مرةً عند الفتح لا مع كل نقرة.
-- ٤ · fn_submit_attempt (جديدة): التسليم قبل الوقت.
-- ٥ · fn_question_text (جديدة): نص «الجواب للمحكّم» لسؤالٍ في ورقة محاولةٍ مفتوحة لصاحبها، وتسجّل أول فتح.
-- ٦ · لا تخطّي: تُسحب منحة fn_skip_question، والتغطية بلا حدّ التخطّي.
-- ٧ · fn_exam_results تزيد texts_opened: ما فُتح نصه في أعلى محاولة.
-- ٨ · حدّ الخيار ٢٠٠٠، وحدّ الجواب ٦٠٠٠.
--
-- تراجع: نعم — الدوال من 20261012120000_exam_hardening.sql و20261208100000_question_patterns.sql، وإعادة منحة
--   fn_skip_question، وحذف text_opened_at و fn_submit_attempt و fn_question_text، والقيدان إلى ٣٠٠ و٢٠٠٠
--   (يفشلان إن وُجد نصٌّ أطول: pnpm db:backup قبله).

-- ══ البنية ══

-- محاولةٌ مفتوحة تُختم بالمهلة الجديدة فوراً: توقف الهجرة، فلا تُختم محاولةٌ حيّة بصمت.
do $$
declare
  v_n int;
begin
  select count(*) into v_n
  from public.remote_attempts a join public.exams e on e.id = a.exam_id
  where a.submitted_at is null and a.deleted_at is null
    and now() > a.started_at + make_interval(secs => e.question_count * e.seconds_per_question + 2);
  if v_n > 0 then
    raise exception 'adr/0070: % محاولة مفتوحة ستُختم فوراً بالوقت الواحد — تُحسم قبل الهجرة', v_n;
  end if;
end;
$$;

alter table public.remote_answers add column text_opened_at timestamptz;
comment on column public.remote_answers.text_opened_at is
  'adr/0070 | أول فتحٍ لنص الحديث لهذا السؤال. لا يمسّ الدرجة.';
comment on table public.remote_answers is
  'adr/0048 · adr/0070 | answered_at فارغ وليس متخطّى = لم يُجب. والجواب يُعاد كتابته ما دامت المحاولة مفتوحة.';
comment on table public.remote_attempts is
  'adr/0048 · adr/0070 | الأسئلة تُسحب عند البدء وتُثبَّت. وقتٌ واحد من started_at. current_index آخر سؤالٍ عُرض، و current_started_at و skips_used بلا استعمال.';

alter table public.question_options drop constraint chk_question_options_text;
alter table public.question_options add constraint chk_question_options_text
  check (char_length(btrim(text)) between 1 and 2000);

alter table public.questions drop constraint chk_questions_answer;
alter table public.questions add constraint chk_questions_answer
  check (char_length(correct_answer_text) <= 6000);

-- ══ الدوال ══

/** مهلة المحاولة: وقتٌ واحد من بدئها، ولو تجاوز الإغلاق. فارغ = اختبارٌ بلا زمن. */
create or replace function public.fn_attempt_deadline(p_attempt_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when e.seconds_per_question is null then null
              else a.started_at + make_interval(secs => e.question_count * e.seconds_per_question + 2)
         end
  from public.remote_attempts a join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id;
$$;

/** صفّ المحاولة لصاحبها مقفولاً، أو لا شيء. */
create or replace function public.fn_my_attempt_locked(p_attempt_id uuid)
returns public.remote_attempts
language sql
volatile
security definer
set search_path = ''
as $$
  select at.* from public.remote_attempts at
  join public.participants pa on pa.id = at.participant_id
  where at.id = p_attempt_id and at.deleted_at is null and pa.user_id = (select auth.uid())
  for update of at;
$$;

drop function public.fn_attempt_state(uuid);
create function public.fn_attempt_state(p_attempt_id uuid, p_index int default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a      public.remote_attempts;
  e      record;
  v_s    record;
  v_dl   timestamptz;
begin
  a := public.fn_my_attempt_locked(p_attempt_id);
  if a.id is null then
    raise exception 'المحاولة غير موجودة' using errcode = 'P0002';
  end if;
  select * into e from public.exams where id = a.exam_id;

  -- انقضت مهلتها: تُختم كما هي.
  if a.submitted_at is null and public.fn_attempt_done(a.id) then
    update public.remote_attempts set submitted_at = public.fn_attempt_deadline(a.id)
     where id = a.id returning * into a;
  end if;

  if a.submitted_at is not null then
    select * into v_s from public.fn_attempt_score(a.id);
    return jsonb_build_object(
      'status', 'submitted', 'exam', e.name, 'attempt_no', a.attempt_no,
      'score', v_s.score, 'max', v_s.max_score, 'percent', v_s.percent,
      'passed', v_s.percent >= e.pass_percentage, 'pass_percentage', e.pass_percentage
    );
  end if;

  -- آخر سؤالٍ عُرض: للعودة إليه بعد الانقطاع.
  if p_index is not null and p_index between 1 and cardinality(a.question_ids) then
    update public.remote_attempts set current_index = p_index - 1 where id = a.id returning * into a;
  end if;

  v_dl := public.fn_attempt_deadline(a.id);
  return jsonb_build_object(
    'status', 'open', 'exam', e.name, 'attempt_no', a.attempt_no,
    'index', least(a.current_index, cardinality(a.question_ids) - 1) + 1,
    'total', cardinality(a.question_ids),
    'answered', (select count(*) from public.remote_answers r
                 where r.attempt_id = a.id and r.answered_at is not null and not r.is_skipped
                   and r.question_id = any(a.question_ids)),
    'seconds_left', case when v_dl is null then null
                         else floor(greatest(0, extract(epoch from v_dl - now()) - 2)) end,
    'seconds_total', e.question_count * e.seconds_per_question,
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'text', q.text, 'type', q.question_type,
               'has_text', btrim(q.correct_answer_text) <> '',
               'selected', coalesce(to_jsonb(r.selected_option_ids), '[]'::jsonb),
               'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.sort_order), '[]')
                           from public.question_options o where o.question_id = q.id and o.deleted_at is null)
             ) order by x.ord), '[]')
      from unnest(a.question_ids) with ordinality as x(qid, ord)
      join public.questions q on q.id = x.qid
      left join public.remote_answers r on r.attempt_id = a.id and r.question_id = q.id
    )
  );
end;
$$;

/** جواب أي سؤالٍ في الورقة، ويُعاد كتابته. والاختيار الفارغ مسح. والمرفوض (بعد المهلة أو سؤالٌ خارج الورقة) يُعلَم بـ`late`.
    ترجع الحالة بلا `questions`. */
create or replace function public.fn_answer_question(p_attempt_id uuid, p_question_id uuid, p_option_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a     public.remote_attempts;
  v_sel uuid[];
  v_ok  boolean := false;
begin
  a := public.fn_my_attempt_locked(p_attempt_id);
  if a.id is not null and a.submitted_at is null and not public.fn_attempt_done(a.id)
     and p_question_id = any(a.question_ids) then
    v_sel := coalesce((select array_agg(o.id) from public.question_options o
                        where o.question_id = p_question_id and o.deleted_at is null
                          and o.id = any(coalesce(p_option_ids, '{}'))), '{}');
    insert into public.remote_answers (attempt_id, question_id, selected_option_ids, answered_at)
    values (a.id, p_question_id, v_sel, case when cardinality(v_sel) > 0 then now() end)
    on conflict (attempt_id, question_id) do update
      set selected_option_ids = excluded.selected_option_ids, answered_at = excluded.answered_at;
    v_ok := true;
  end if;

  return (public.fn_attempt_state(p_attempt_id) - 'questions') || jsonb_build_object('late', not v_ok);
end;
$$;

/** تسليم المحاولة قبل وقتها. وبعد المهلة تُختم بتاريخ مهلتها. */
create or replace function public.fn_submit_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.remote_attempts;
begin
  a := public.fn_my_attempt_locked(p_attempt_id);
  if a.id is null then
    raise exception 'المحاولة غير موجودة' using errcode = 'P0002';
  end if;
  if a.submitted_at is null then
    update public.remote_attempts
       set submitted_at = case when public.fn_attempt_done(a.id) then public.fn_attempt_deadline(a.id) else now() end
     where id = a.id;
  end if;
  return public.fn_attempt_state(p_attempt_id);
end;
$$;

/** نص «الجواب للمحكّم» لسؤالٍ في ورقة محاولةٍ مفتوحة لصاحبها، ويُسجَّل أول فتح. فارغ = لا نص. */
create or replace function public.fn_question_text(p_attempt_id uuid, p_question_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a      public.remote_attempts;
  v_text text;
begin
  a := public.fn_my_attempt_locked(p_attempt_id);
  if a.id is null or a.submitted_at is not null or public.fn_attempt_done(a.id) then
    raise exception 'المحاولة غير مفتوحة' using errcode = '42501';
  end if;
  if not (p_question_id = any(a.question_ids)) then
    raise exception 'السؤال ليس في ورقتك' using errcode = '42501';
  end if;
  select nullif(btrim(q.correct_answer_text), '') into v_text from public.questions q where q.id = p_question_id;
  if v_text is null then
    return null;
  end if;
  insert into public.remote_answers (attempt_id, question_id, text_opened_at)
  values (a.id, p_question_id, now())
  on conflict (attempt_id, question_id) do update
    set text_opened_at = coalesce(public.remote_answers.text_opened_at, excluded.text_opened_at);
  return v_text;
end;
$$;

drop function public.fn_exam_results(uuid);
create function public.fn_exam_results(p_exam_id uuid)
returns table (
  participant_id uuid, full_name text, registration_no int, track_id uuid,
  attempts int, open_attempt boolean, best_percent numeric, passed boolean, texts_opened int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_program uuid := (select program_id from public.exams where id = p_exam_id);
begin
  if v_program is null or not public.fn_has_permission('exams.manage', v_program) then
    raise exception 'لا تملك عرض نتائج هذا الاختبار' using errcode = '42501';
  end if;
  return query
    select pa.id, pr.full_name, pa.registration_no, pa.track_id,
           coalesce(b.attempts, 0),
           exists (select 1 from public.remote_attempts a where a.exam_id = p_exam_id and a.participant_id = pa.id
                     and a.submitted_at is null and a.deleted_at is null and not public.fn_attempt_done(a.id)),
           b.best_percent, coalesce(b.passed, false),
           -- ما فُتح نصه في أعلى محاولةٍ مسلَّمة (adr/0070)، وإلا في آخر محاولة.
           coalesce((
             select count(*)::int from public.remote_answers r
             where r.text_opened_at is not null and r.attempt_id = (
               select a.id from public.remote_attempts a
               cross join lateral public.fn_attempt_score(a.id) sc
               where a.exam_id = p_exam_id and a.participant_id = pa.id and a.deleted_at is null
               order by public.fn_attempt_done(a.id) desc, sc.percent desc, a.attempt_no desc
               limit 1)
           ), 0)
    from public.participants pa
    join public.profiles pr on pr.user_id = pa.user_id
    cross join lateral public.fn_exam_best(p_exam_id, pa.id) b
    where pa.program_id = v_program and pa.deleted_at is null
      and exists (select 1 from public.remote_attempts a where a.exam_id = p_exam_id and a.participant_id = pa.id
                    and a.deleted_at is null)
    order by b.best_percent desc nulls last, pa.registration_no;
end;
$$;

-- التغطية: المطلوب = الأسئلة × المحاولات، بلا حدّ التخطّي (adr/0070).
create or replace function public.fn_bank_coverage(p_program_id uuid)
returns table(exam_id uuid, exam_name text, track_id uuid, track_name text, scope_units integer,
              available integer, needed integer,
              easy_available integer, easy_needed integer, medium_available integer, medium_needed integer,
              hard_available integer, hard_needed integer, untagged integer, orphans integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.fn_has_permission('exams.manage', p_program_id) then
    raise exception 'لا تملك إدارة بنك الأسئلة' using errcode = '42501';
  end if;
  return query
    with scope as (
      select e.id as eid, e.name as ename, e.exam_type,
             -- عن بعد: لكل المحاولات بلا تكرار (الهجرة ٠٩٨)، ولا تخطّي (adr/0070).
             e.question_count
               * case when e.exam_type = 'remote' then coalesce(e.max_attempts, 1) else 1 end as need,
             case when e.exam_type = 'remote' then coalesce(e.max_attempts, 1) else 1 end as times,
             public.fn_difficulty_quotas(e.question_count, e.difficulty_easy_pct, e.difficulty_medium_pct,
                                         e.difficulty_hard_pct) as quota,
             t.id as tid, t.name as tname, t.sort_order,
             case when e.exam_type = 'remote' and e.entry_percentage is not null
                  then ceil(public.fn_track_unit_count(t.id) * coalesce(e.scope_to_pct, nullif(e.entry_percentage, 0), 100) / 100.0)::int
                  when e.exam_type = 'remote'
                  then ceil(public.fn_track_unit_count(t.id) * coalesce(e.scope_to_pct, 100) / 100.0)::int
                  else public.fn_track_unit_count(t.id) end as lim,
             case when e.exam_type = 'remote'
                  then ceil(public.fn_track_unit_count(t.id) * coalesce(e.scope_from_pct, 0) / 100.0)::int + 1
                  else 1 end as lo
      from public.exams e
      join public.tracks t on t.program_id = e.program_id and t.deleted_at is null
      where e.program_id = p_program_id and e.deleted_at is null
        and (e.track_id is null or e.track_id = t.id)
    ),
    inscope as (
      select s.eid, s.tid, q.id, q.parent_question_id,
             case p.difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 end as lvl
      from scope s
      join public.questions q on q.program_id = p_program_id and q.deleted_at is null
                             and (q.track_id is null or q.track_id = s.tid)
      join public.content_units u on u.id = q.content_unit_id
      left join public.question_patterns p on p.id = q.pattern_id and p.deleted_at is null
      where public.fn_track_ordinal_of(s.tid, u.sequence) between s.lo and s.lim
        and case s.exam_type
              when 'remote' then q.usage in ('remote', 'both') and q.question_type <> 'open'
              else q.usage in ('oral', 'both') and btrim(q.correct_answer_text) <> ''
            end
    ),
    tagged as (
      select i.*, (i.parent_question_id is not null and not exists (
                     select 1 from inscope pi where pi.eid = i.eid and pi.tid = i.tid and pi.id = i.parent_question_id
                       and pi.parent_question_id is null)) as orphan
      from inscope i
    )
    select s.eid, s.ename, s.tid, s.tname, greatest(s.lim - s.lo + 1, 0),
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and not g.orphan),
           s.need,
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and not g.orphan and g.lvl = 1),
           s.quota[1] * s.times,
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and not g.orphan and g.lvl = 2),
           s.quota[2] * s.times,
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and not g.orphan and g.lvl = 3),
           s.quota[3] * s.times,
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and not g.orphan and g.lvl is null),
           (select count(*)::int from tagged g where g.eid = s.eid and g.tid = s.tid and g.orphan)
    from scope s
    order by s.ename, s.sort_order;
end;
$$;

-- ══ السياسات ══
-- لا تتغيّر: قراءة remote_attempts و remote_answers لصاحبها ولمدير البرنامج، والعمود الجديد تحتها.
-- والكتابة من الدوال وحدها.

-- ══ المنح ══
revoke all on function public.fn_attempt_deadline(uuid) from public, anon, authenticated;
revoke all on function public.fn_my_attempt_locked(uuid) from public, anon, authenticated;
revoke all on function public.fn_attempt_state(uuid, int) from public, anon;
grant execute on function public.fn_attempt_state(uuid, int) to authenticated;
revoke all on function public.fn_answer_question(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.fn_answer_question(uuid, uuid, uuid[]) to authenticated;
revoke all on function public.fn_submit_attempt(uuid) from public, anon;
grant execute on function public.fn_submit_attempt(uuid) to authenticated;
revoke all on function public.fn_question_text(uuid, uuid) from public, anon;
grant execute on function public.fn_question_text(uuid, uuid) to authenticated;
revoke all on function public.fn_exam_results(uuid) from public, anon;
grant execute on function public.fn_exam_results(uuid) to authenticated;
revoke all on function public.fn_bank_coverage(uuid) from public, anon;
grant execute on function public.fn_bank_coverage(uuid) to authenticated;
-- لا تخطّي (adr/0070): تبقى الدالة للتراجع، ولا يناديها أحد.
revoke all on function public.fn_skip_question(uuid, uuid) from public, anon, authenticated;
