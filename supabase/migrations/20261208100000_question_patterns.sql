-- أنماط الأسئلة وصعوبتها، والسؤال التابع، وسحب الأسئلة بتوزيع الصعوبة (adr/0069).
--
-- ١ · question_patterns: لكل برنامج أنماطٌ باسمٍ وصعوبة (سهل · متوسط · صعب) وترتيبٍ داخل صعوبتها
--     (الأصغر الأصعب). والصعوبة صفة النمط لا السؤال. أرشفة نمطٍ عليه أسئلة تُرفض، وتغيير صعوبته
--     أو ترتيبه يُقفل ببدء اختبارٍ موزَّع في البرنامج إلا رجعياً بسبب (fn_override_pattern).
-- ٢ · questions.pattern_id (اختياري) وparent_question_id (السؤال الأصل، اختياري): عمق التبعية
--     مستوى واحد، والتابع لا يُسحب إلا مع أصله وبعده (trg_questions_parent).
-- ٣ · exams.difficulty_*_pct: توزيع الصعوبة، الثلاثة فارغة (بلا توزيع، كما كان) أو مجموعها ١٠٠.
--     تدخل قائمتَي القفل والتسجيل في fn_guard_exam_settings، ولا تدخل حارس النتائج.
-- ٤ · fn_draw_paper: الورقة الواحدة للمرحلي والشفهي والتخطّي والاستبدال. بلا نسبٍ ولا أنماطٍ ولا
--     توابع تُرجع حرفاً ما كانت تُرجعه الدوال قبلها (الاستعلام نفسه)، فلا يتغيّر اختبارٌ قائم.
-- ٥ · deduction_criteria.description: وصف المعيار للمحكّم في ورقته.
-- ٦ · لا يُقفل شيء ولا يُكتب في اختبارٍ قائم: الأعمدة كلها فارغة افتراضاً.
--
-- تراجع: نعم، وفيه فقد الأنماط والنسب والأوصاف المُدخلة (يُؤخذ db:backup قبل الدفع الحي):
--   أعد تعريف fn_start_attempt وfn_skip_question وfn_bank_coverage وfn_guard_exam_settings
--   وfn_override_exam_settings من 20261020120000_exam_scope.sql، وfn_draw_oral وfn_replace_oral_question
--   من 20261012130000_final_hardening.sql، وfn_save_question من 20261012110000، وfn_import_questions
--   من 20261011100000، وfn_judge_sheet وfn_exam_lock_state من تعريفيهما السابقين؛ ثم:
--   drop function public.fn_draw_paper(uuid, uuid, int, uuid[], uuid, boolean), public.fn_difficulty_quotas(int, int, int, int),
--     public.fn_override_pattern(uuid, jsonb, text), public.fn_patterns_locked(uuid), public.fn_exam_started(uuid);
--   drop trigger trg_questions_parent on public.questions; drop function public.fn_guard_question_parent();
--   alter table public.questions drop column pattern_id, drop column parent_question_id, drop constraint uq_questions_id_program;
--   alter table public.exams drop constraint chk_exams_difficulty, drop column difficulty_easy_pct,
--     drop column difficulty_medium_pct, drop column difficulty_hard_pct;
--   alter table public.deduction_criteria drop constraint chk_deduction_criteria_description, drop column description;
--   drop table public.question_patterns; drop type public.question_difficulty;

-- ══ البنية ══
create type public.question_difficulty as enum ('easy', 'medium', 'hard');

create table public.question_patterns (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs(id),
  name        text not null,
  difficulty  public.question_difficulty not null,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint chk_question_patterns_name check (char_length(btrim(name)) between 2 and 60),
  constraint uq_question_patterns_id_program unique (id, program_id)
);
create unique index uq_question_patterns_name on public.question_patterns (program_id, lower(btrim(name)))
  where deleted_at is null;
create index idx_question_patterns_program on public.question_patterns (program_id) where deleted_at is null;

comment on table public.question_patterns is
  'adr/0069 | أنماط الأسئلة لكل برنامج. الصعوبة صفة النمط، وsort_order داخل الصعوبة (الأصغر الأصعب).';

create trigger trg_question_patterns_updated_at before update on public.question_patterns
  for each row execute function public.fn_set_updated_at();

alter table public.questions
  add constraint uq_questions_id_program unique (id, program_id),
  add column pattern_id uuid,
  add column parent_question_id uuid;
alter table public.questions
  add constraint fk_questions_pattern foreign key (pattern_id, program_id)
    references public.question_patterns (id, program_id),
  add constraint fk_questions_parent foreign key (parent_question_id, program_id)
    references public.questions (id, program_id),
  add constraint chk_questions_parent_self check (parent_question_id is null or parent_question_id <> id);
create index idx_questions_pattern on public.questions (pattern_id) where pattern_id is not null;
create index idx_questions_parent on public.questions (parent_question_id) where parent_question_id is not null;

comment on column public.questions.pattern_id is 'adr/0069 | نمط السؤال، ومنه صعوبته. فارغ = بلا نمط.';
comment on column public.questions.parent_question_id is
  'adr/0069 | السؤال الأصل. التابع لا يُسحب إلا معه وبعده مباشرة، ولا يكون أصلاً لغيره.';

alter table public.exams
  add column difficulty_easy_pct smallint,
  add column difficulty_medium_pct smallint,
  add column difficulty_hard_pct smallint;
alter table public.exams
  add constraint chk_exams_difficulty check (
    (difficulty_easy_pct is null and difficulty_medium_pct is null and difficulty_hard_pct is null)
    or (difficulty_easy_pct between 0 and 100 and difficulty_medium_pct between 0 and 100
        and difficulty_hard_pct between 0 and 100
        and difficulty_easy_pct + difficulty_medium_pct + difficulty_hard_pct = 100));

comment on column public.exams.difficulty_easy_pct is
  'adr/0069 | توزيع الصعوبة (مع المتوسط والصعب): الثلاثة فارغة = بلا توزيع، أو مجموعها ١٠٠.';

alter table public.deduction_criteria
  add column description text;
alter table public.deduction_criteria
  add constraint chk_deduction_criteria_description
    check (description is null or char_length(btrim(description)) between 1 and 300);

-- بدء الاختبار — مصدرٌ واحد لحارس الإعداد وحالة القفل وقفل الأنماط.
create or replace function public.fn_exam_started(p_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when e.exam_type = 'remote'
              then exists (select 1 from public.remote_attempts a where a.exam_id = e.id)
              else e.sorted_at is not null
                   or exists (select 1 from public.session_participants sp join public.exam_sessions s on s.id = sp.session_id
                               where s.exam_id = e.id)
         end
  from public.exams e where e.id = p_exam_id;
$$;

create or replace function public.fn_exam_lock_state(p_program_id uuid)
returns table(exam_id uuid, locked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, public.fn_exam_started(e.id)
  from public.exams e
  where e.program_id = p_program_id and e.deleted_at is null
    and public.fn_has_permission('exams.manage', p_program_id);
$$;

-- أنماط البرنامج مقفلة متى بدأ فيه اختبارٌ موزَّع: تغيير صعوبة نمطٍ أو ترتيبه يغيّر عدالة السحب.
create or replace function public.fn_patterns_locked(p_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exams e
    where e.program_id = p_program_id and e.deleted_at is null
      and e.difficulty_easy_pct is not null and public.fn_exam_started(e.id));
$$;

create or replace function public.fn_guard_question_pattern()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  if new.program_id is distinct from old.program_id then
    raise exception 'برنامج النمط لا يتغيّر' using errcode = '23514';
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    select count(*) into v_n from public.questions where pattern_id = old.id and deleted_at is null;
    if v_n > 0 then
      raise exception 'على هذا النمط % سؤالاً — انقلها إلى نمطٍ آخر أو أرشفها أولاً', v_n using errcode = '23514';
    end if;
  end if;
  if (new.difficulty, new.sort_order) is distinct from (old.difficulty, old.sort_order)
     and coalesce(current_setting('app.pattern_override', true), '') <> old.program_id::text
     and public.fn_patterns_locked(old.program_id) then
    raise exception 'بدأ اختبارٌ موزَّع في البرنامج: تغيير صعوبة النمط أو ترتيبه يغيّر عدالة السحب — عدّله تعديلاً رجعياً بسبب'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trg_question_patterns_guard before update on public.question_patterns
  for each row execute function public.fn_guard_question_pattern();

create or replace function public.fn_audit_question_pattern()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(current_setting('app.pattern_override_reason', true), '');
begin
  if (select auth.uid()) is null or not exists (select 1 from public.fn_my_permissions()) then
    return null;
  end if;
  perform public.fn_write_audit('question_pattern_changed', 'question_patterns', new.id,
    case when tg_op = 'UPDATE'
         then jsonb_build_object('name', old.name, 'difficulty', old.difficulty, 'sort_order', old.sort_order,
                                 'deleted_at', old.deleted_at) end,
    jsonb_build_object('name', new.name, 'difficulty', new.difficulty, 'sort_order', new.sort_order,
                       'deleted_at', new.deleted_at)
      || case when v_reason is not null and coalesce(current_setting('app.pattern_override', true), '') = new.program_id::text
              then jsonb_build_object('reason', v_reason) else '{}'::jsonb end);
  return null;
end;
$$;

create trigger trg_question_patterns_audit after insert or update on public.question_patterns
  for each row execute function public.fn_audit_question_pattern();

-- قيود التابع: عمقٌ واحد، واستعماله داخل استعمال أصله، ومساره مسار أصله أو أصله عامّ.
create or replace function public.fn_guard_question_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  if new.parent_question_id is not null then
    if new.parent_question_id = new.id then
      raise exception 'السؤال لا يكون أصل نفسه' using errcode = '23514';
    end if;
    -- قفلٌ مشترك على الأصل: لا يصير تابعاً في معاملةٍ متزامنة فينشأ عمقان.
    select * into p from public.questions
    where id = new.parent_question_id and program_id = new.program_id and deleted_at is null
    for share;
    if p.id is null then
      raise exception 'السؤال الأصل غير موجود في البنك' using errcode = '23514';
    end if;
    if p.parent_question_id is not null then
      raise exception 'الأصل المختار تابعٌ لسؤالٍ آخر — اختر أصلاً لا يتبع غيره' using errcode = '23514';
    end if;
    if exists (select 1 from public.questions c where c.parent_question_id = new.id and c.deleted_at is null) then
      raise exception 'لهذا السؤال توابع — لا يصير تابعاً' using errcode = '23514';
    end if;
    if not (p.usage = 'both' or p.usage = new.usage) then
      raise exception 'استعمال التابع أوسع من أصله — كل اختبارٍ يدخله التابع يلزم أن يدخله أصله' using errcode = '23514';
    end if;
    if p.track_id is not null and new.track_id is distinct from p.track_id then
      raise exception 'مسار التابع غير مسار أصله' using errcode = '23514';
    end if;
  end if;
  -- أصلٌ تتغيّر حاله: توابعه الحيّة تبقى موافقةً له.
  if tg_op = 'UPDATE' and exists (
       select 1 from public.questions c
       where c.parent_question_id = new.id and c.deleted_at is null
         and (not (new.usage = 'both' or new.usage = c.usage)
              or (new.track_id is not null and c.track_id is distinct from new.track_id))) then
    raise exception 'لهذا السؤال توابع لا توافق استعماله أو مساره الجديد — عدّلها أولاً' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trg_questions_parent before insert or update of parent_question_id, usage, track_id, deleted_at
  on public.questions for each row execute function public.fn_guard_question_parent();

-- حصص المستويات [سهل، متوسط، صعب]: لكلٍّ floor(n × نسبته ÷ ١٠٠)، والباقي واحدٌ لكل مستوى
-- من الأصعب نزولاً مما نسبته فوق الصفر. ونظيرتها في lib/exams/difficulty.ts للمعاينة (اختبار تكافؤ).
create or replace function public.fn_difficulty_quotas(p_n int, p_easy int, p_medium int, p_hard int)
returns int[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_pct int[] := array[p_easy, p_medium, p_hard];
  v_q   int[];
  v_rem int;
  i     int;
begin
  if p_n is null or p_n <= 0 or p_easy is null or p_medium is null or p_hard is null
     or p_easy + p_medium + p_hard <> 100 then
    return null;
  end if;
  v_q := array[(p_n * p_easy) / 100, (p_n * p_medium) / 100, (p_n * p_hard) / 100];
  v_rem := p_n - v_q[1] - v_q[2] - v_q[3];
  for i in reverse 3..1 loop
    exit when v_rem = 0;
    if v_pct[i] > 0 then
      v_q[i] := v_q[i] + 1;
      v_rem := v_rem - 1;
    end if;
  end loop;
  return v_q;
end;
$$;

-- ورقة الاختبار (adr/0069). p_like: سؤالٌ يُستبدل (التخطّي والاستبدال)، فيُسحب له بديلٌ أوليّ من نمطه
-- ثم مستواه. p_least_seen: الأقل ظهوراً أولاً (المرحلي)، والشفهي عشوائي كما كان.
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
  v_children boolean;
  v_ids      uuid[];
  v_quota    int[];
  v_short    int[] := array[0, 0, 0];
  v_order    int[];
  v_seq      int := 0;
  v_k        int;
  v_i        int;
  v_need     int;
  v_lvl      int;
  v_from     int;
  v_repl     uuid;
begin
  if coalesce(p_n, 0) <= 0 then
    return '{}';
  end if;
  select * into e from public.exams where id = p_exam_id;
  v_dist := e.difficulty_easy_pct is not null
            and exists (select 1 from public.question_patterns qp
                         where qp.program_id = e.program_id and qp.deleted_at is null);
  v_children := exists (select 1 from public.questions q
                         where q.program_id = e.program_id and q.deleted_at is null and q.parent_question_id is not null);

  -- بلا توزيعٍ ولا توابع: الاستعلام القائم نفسه، فالورقة هي هي.
  if not v_dist and not v_children then
    if p_least_seen then
      select array_agg(x) into v_ids from (
        select x from public.fn_exam_pool(p_exam_id, p_participant_id, coalesce(p_exclude, '{}')) x
        left join public.fn_exam_seen(p_exam_id, p_participant_id) s on s.question_id = x
        order by coalesce(s.n, 0), random()
        limit p_n
      ) t;
    else
      select array_agg(x) into v_ids from (
        select x from public.fn_exam_pool(p_exam_id, p_participant_id, coalesce(p_exclude, '{}')) x limit p_n
      ) t;
    end if;
    return coalesce(v_ids, '{}');
  end if;

  create temp table if not exists draw_pool (
    id uuid primary key, pattern uuid, lvl int, prank int, parent uuid,
    seen int not null, rnd float8 not null, brnd float8,
    picked boolean not null default false, seq int
  ) on commit drop;
  truncate pg_temp.draw_pool;

  -- ترتيب النمط داخل صعوبته كما تعرضه الشاشة: sort_order ثم الأقدم — فالتعادل لا يُكسر بالمعرّف.
  insert into pg_temp.draw_pool (id, pattern, lvl, prank, parent, seen, rnd)
  select q.id, p.id,
         case p.difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 end,
         p.rk, q.parent_question_id,
         case when p_least_seen then coalesce(s.n, 0) else 0 end, random()
  from public.fn_exam_pool(p_exam_id, p_participant_id, coalesce(p_exclude, '{}')) x
  join public.questions q on q.id = x
  left join (select qp.id, qp.difficulty,
                    row_number() over (partition by qp.difficulty order by qp.sort_order, qp.created_at, qp.id)::int as rk
             from public.question_patterns qp
             where qp.program_id = e.program_id and qp.deleted_at is null) p on p.id = q.pattern_id
  left join public.fn_exam_seen(p_exam_id, p_participant_id) s on p_least_seen and s.question_id = x;

  -- التابع لا يبقى إلا مع أصله في المجمَّع: حيّاً، وفي النطاق، وصالحاً للاستعمال، وغير مستبعَد.
  delete from pg_temp.draw_pool d
  where d.parent is not null and not exists (select 1 from pg_temp.draw_pool p where p.id = d.parent);

  -- البديل في التخطّي والاستبدال: أوليٌّ من نمط المستبدَل، ثم مستواه، ثم الأصعب الأقرب، ثم الأسهل، ثم بلا نمط.
  if p_like is not null then
    select q.pattern_id as pattern,
           case p.difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 end as lvl
      into lk
    from public.questions q left join public.question_patterns p on p.id = q.pattern_id and p.deleted_at is null
    where q.id = p_like;
    select array_agg(id) into v_ids from (
      select d.id from pg_temp.draw_pool d
      where d.parent is null
      order by case when not v_dist or lk.lvl is null then 0
                    when d.pattern = lk.pattern then 0
                    when d.lvl = lk.lvl then 1
                    when d.lvl > lk.lvl then 1 + (d.lvl - lk.lvl)
                    when d.lvl < lk.lvl then 3 + (lk.lvl - d.lvl)
                    else 9 end,
               d.seen,
               case when v_dist then coalesce(d.prank, 0) else 0 end,
               d.rnd
      limit p_n
    ) t;
    return coalesce(v_ids, '{}');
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
        for c in select id from pg_temp.draw_pool
                 where parent is null and pattern = r.pattern and not picked
                 order by seen, rnd limit v_need loop
          v_seq := v_seq + 1;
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
               order by seen, prank, rnd limit v_short[v_lvl] loop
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
                 order by seen, prank, rnd limit v_short[v_lvl] loop
          v_seq := v_seq + 1;
          update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
          v_short[v_lvl] := v_short[v_lvl] - 1;
        end loop;
      end loop;
    end loop;

    -- د · ثم ما بلا نمط.
    v_need := v_short[1] + v_short[2] + v_short[3];
    if v_need > 0 then
      for c in select id from pg_temp.draw_pool
               where parent is null and lvl is null and not picked
               order by seen, rnd limit v_need loop
        v_seq := v_seq + 1;
        update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
      end loop;
    end if;
  else
    -- بلا توزيع وفي البنك توابع: الأوليّة بالأقل ظهوراً ثم العشوائي.
    for c in select id from pg_temp.draw_pool where parent is null order by seen, rnd limit p_n loop
      v_seq := v_seq + 1;
      update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
    end loop;
  end if;

  -- هـ · التابع يحلّ محلّ آخر ما اختير في مستواه (من نمطه أولاً)، فلا تتغيّر أعداد المستويات،
  -- ولا يُقدَّم أكثر ظهوراً على أقلّ منه. فإن لم يوجد مستبدَل جاء الأصل وحده.
  -- والورقة الناقصة يُضاف إليها التابع بلا إزاحة: الإزاحة فيها تُسقط سؤالاً لا يعود (مراجعة ح٢).
  for r in select p.id from pg_temp.draw_pool p
           where p.picked and exists (select 1 from pg_temp.draw_pool x where x.parent = p.id and not x.picked)
           order by p.seq loop
    -- قائمة الحلقة تُقرأ مرّة عند فتحها: أصلٌ أُزيح بعدها لا يأتي تابعه (مراجعة ح١).
    continue when not exists (select 1 from pg_temp.draw_pool where id = r.id and picked);
    for c in select id, pattern, lvl, seen from pg_temp.draw_pool
             where parent = r.id and not picked order by seen, rnd loop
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
  if v_need > 0 then
    for c in select d.id from pg_temp.draw_pool d
             where not d.picked and d.parent is not null
               and exists (select 1 from pg_temp.draw_pool p where p.id = d.parent and p.picked)
             order by d.seen, d.rnd limit v_need loop
      v_seq := v_seq + 1;
      update pg_temp.draw_pool set picked = true, seq = v_seq where id = c.id;
    end loop;
  end if;

  -- ز · الترتيب: كتلٌ عشوائية، والتابع بعد أصله مباشرة.
  update pg_temp.draw_pool set brnd = random() where picked and parent is null;
  select array_agg(d.id order by coalesce(p.brnd, d.brnd), (d.parent is not null), d.seq) into v_ids
  from pg_temp.draw_pool d left join pg_temp.draw_pool p on p.id = d.parent
  where d.picked;
  return coalesce(v_ids, '{}');
end;
$$;

create or replace function public.fn_start_attempt(p_exam_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e        record;
  v_pid    uuid := public.fn_exam_participant(p_exam_id);
  v_gate   text[];
  v_open   uuid;
  v_ids    uuid[];
  v_no     int;
  v_id     uuid;
begin
  if not public.fn_is_active() then
    raise exception 'حسابك موقوف' using errcode = '42501';
  end if;
  v_gate := public.fn_exam_gate(p_exam_id);
  if cardinality(v_gate) > 0 then
    raise exception '%', v_gate[1] using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('attempt:' || p_exam_id::text || v_pid::text, 0));

  -- المنقضية تُختم أولاً: لا تحجز مكان المحاولة المفتوحة.
  perform public.fn_seal_expired_attempts(p_exam_id);

  select id into v_open from public.remote_attempts
  where exam_id = p_exam_id and participant_id = v_pid and submitted_at is null and deleted_at is null;
  if v_open is not null then
    return v_open;
  end if;

  select * into e from public.exams where id = p_exam_id;
  -- الورقة بتوزيع الصعوبة إن ضُبط (adr/0069)، والأقل ظهوراً أولاً (الهجرة ٠٩٨).
  v_ids := public.fn_draw_paper(p_exam_id, v_pid, e.question_count, '{}', null, true);
  if coalesce(cardinality(v_ids), 0) < e.question_count then
    raise exception 'أسئلة الاختبار لما بلغته لم تكتمل بعد — تواصل مع إدارة البرنامج'
      using errcode = '23514';
  end if;

  select coalesce(max(attempt_no), 0) + 1 into v_no from public.remote_attempts
  where exam_id = p_exam_id and participant_id = v_pid and deleted_at is null;

  insert into public.remote_attempts (exam_id, participant_id, attempt_no, question_ids)
  values (p_exam_id, v_pid, v_no, v_ids)
  returning id into v_id;
  -- لا تدقيق: سجلّ التدقيق للأفعال الإدارية، والمحاولة نفسها سجلٌّ بوقت بدئها.
  return v_id;
end;
$$;

create or replace function public.fn_skip_question(p_attempt_id uuid, p_question_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a       record;
  e       record;
  v_new   uuid;
  v_seen  uuid[];
  v_idx   int;
  v_child uuid;
  v_sub   uuid;
  v_ids   uuid[];
begin
  select at.* into a from public.remote_attempts at
  join public.participants pa on pa.id = at.participant_id
  where at.id = p_attempt_id and at.deleted_at is null and at.submitted_at is null
    and pa.user_id = (select auth.uid())
  for update of at;
  if a.id is null then
    return public.fn_attempt_state(p_attempt_id);
  end if;
  select * into e from public.exams where id = a.exam_id;

  if public.fn_attempt_done(a.id)
     or a.question_ids[a.current_index + 1] <> p_question_id
     or now() > a.current_started_at + make_interval(secs => e.seconds_per_question + 2) then
    return public.fn_attempt_state(p_attempt_id) || jsonb_build_object('late', true);
  end if;
  if a.skips_used >= e.max_skips then
    raise exception 'استنفدت حدّ التخطّي' using errcode = '23514';
  end if;

  v_seen := a.question_ids || coalesce((select array_agg(question_id) from public.remote_answers where attempt_id = a.id), '{}');
  -- البديل من نمطه ومستواه، والأقل ظهوراً أولاً (الهجرة ٠٩٨ · adr/0069).
  v_new := (public.fn_draw_paper(a.exam_id, a.participant_id, 1, v_seen, p_question_id, true))[1];
  if v_new is null then
    raise exception 'لا سؤال بديلاً — أجب عن هذا السؤال' using errcode = '23514';
  end if;

  -- تخطّي الأصل يُبدل توابعه التي تليه ولم تظهر بعد، وهو تخطٍّ واحد. والتابع المُبدَل لم يُعرض فلا يُعدّ.
  v_ids := a.question_ids;
  v_ids[a.current_index + 1] := v_new;
  v_seen := v_seen || v_new;
  v_idx := a.current_index + 2;
  while v_idx <= cardinality(v_ids) loop
    select q.id into v_child from public.questions q where q.id = v_ids[v_idx] and q.parent_question_id = p_question_id;
    exit when v_child is null;
    v_sub := (public.fn_draw_paper(a.exam_id, a.participant_id, 1, v_seen, v_child, true))[1];
    if v_sub is null then
      raise exception 'لا سؤال بديلاً — أجب عن هذا السؤال' using errcode = '23514';
    end if;
    v_ids[v_idx] := v_sub;
    v_seen := v_seen || v_sub;
    v_idx := v_idx + 1;
    v_child := null;
  end loop;

  insert into public.remote_answers (attempt_id, question_id, is_skipped, answered_at)
  values (a.id, p_question_id, true, now())
  on conflict (attempt_id, question_id) do nothing;
  update public.remote_attempts
     set question_ids = v_ids, skips_used = skips_used + 1, current_started_at = now()
   where id = a.id and current_index = a.current_index;

  return public.fn_attempt_state(p_attempt_id);
end;
$$;

create or replace function public.fn_draw_oral(p_exam_id uuid, p_participant_id uuid)
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n   int := (select question_count from public.exams where id = p_exam_id);
  v_ids uuid[];
  v_who text;
begin
  v_ids := public.fn_draw_paper(p_exam_id, p_participant_id, v_n, '{}', null, false);
  if coalesce(cardinality(v_ids), 0) < v_n then
    select pr.full_name || ' (' || coalesce(t.name, '—') || ')' into v_who
    from public.participants pa join public.profiles pr on pr.user_id = pa.user_id
    left join public.tracks t on t.id = pa.track_id
    where pa.id = p_participant_id;
    raise exception 'أسئلة الشفهي لا تكفي %: % من % — أضف أسئلةً شفهية لنطاق مساره',
      v_who, coalesce(cardinality(v_ids), 0), v_n using errcode = '23514';
  end if;
  return v_ids;
end;
$$;

create or replace function public.fn_replace_oral_question(p_session_id uuid, p_participant_id uuid, p_question_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sp       record;
  v_new    uuid;
  v_sub    uuid;
  v_ids    uuid[];
  v_used   uuid[];
  v_child  uuid;
begin
  if not public.fn_has_permission('exams.manage', public.fn_session_program(p_session_id)) then
    raise exception 'لا تملك إدارة هذه الجلسة' using errcode = '42501';
  end if;
  select s.*, es.exam_id into sp from public.session_participants s join public.exam_sessions es on es.id = s.session_id
  where s.session_id = p_session_id and s.participant_id = p_participant_id and s.deleted_at is null
  for update of s;
  if sp.id is null or not (p_question_id = any(sp.question_ids)) then
    raise exception 'السؤال ليس في ورقة هذا المشارك' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.evaluation_answers ea join public.judge_evaluations je on je.id = ea.evaluation_id
              where je.session_id = p_session_id and je.participant_id = p_participant_id
                and ea.question_id = p_question_id and ea.deleted_at is null) then
    raise exception 'قُيِّم هذا السؤال — لا يُستبدل' using errcode = '23514';
  end if;
  -- أصلٌ قُيِّم تابعُه لا يُستبدل: التابع لا يُفهم بلا أصله.
  if exists (select 1 from public.evaluation_answers ea join public.judge_evaluations je on je.id = ea.evaluation_id
              join public.questions q on q.id = ea.question_id
              where je.session_id = p_session_id and je.participant_id = p_participant_id
                and q.parent_question_id = p_question_id and q.id = any(sp.question_ids) and ea.deleted_at is null) then
    raise exception 'قُيِّم تابعُه — لا يُستبدل أصله' using errcode = '23514';
  end if;

  v_new := (public.fn_draw_paper(sp.exam_id, p_participant_id, 1, sp.question_ids, p_question_id, false))[1];
  if v_new is null then
    raise exception 'لا سؤال شفهياً بديلاً في نطاقه' using errcode = '23514';
  end if;
  v_ids := array_replace(sp.question_ids, p_question_id, v_new);
  v_used := sp.question_ids || v_new;
  -- وتوابعه في الورقة تُستبدل معه.
  for v_child in select q.id from public.questions q
                 where q.parent_question_id = p_question_id and q.id = any(sp.question_ids) loop
    v_sub := (public.fn_draw_paper(sp.exam_id, p_participant_id, 1, v_used, v_child, false))[1];
    if v_sub is null then
      raise exception 'لا سؤال شفهياً بديلاً في نطاقه' using errcode = '23514';
    end if;
    v_ids := array_replace(v_ids, v_child, v_sub);
    v_used := v_used || v_sub;
  end loop;
  update public.session_participants set question_ids = v_ids where id = sp.id;
end;
$$;

-- الحفظ يقبل النمط والأصل (adr/0069)، وقيود التابع في trg_questions_parent.
create or replace function public.fn_save_question(p_program_id uuid, p_question_id uuid, p_q jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usage    public.question_usage;
  v_type     public.question_type;
  v_unit     uuid;
  v_track    uuid := nullif(p_q ->> 'track_id', '')::uuid;
  v_pattern  uuid := nullif(p_q ->> 'pattern_id', '')::uuid;
  v_parent   uuid := nullif(p_q ->> 'parent_question_id', '')::uuid;
  v_options  jsonb := coalesce(p_q -> 'options', '[]'::jsonb);
  v_answer   text := btrim(coalesce(p_q ->> 'answer', ''));
  v_count    int;
  v_correct  int;
  v_id       uuid;
begin
  if not public.fn_has_permission('exams.manage', p_program_id) then
    raise exception 'لا تملك إدارة بنك الأسئلة في هذا البرنامج' using errcode = '42501';
  end if;

  begin
    v_usage := coalesce(nullif(p_q ->> 'usage', ''), 'remote')::public.question_usage;
  exception when others then
    raise exception 'الاستعمال: عن بعد أو شفهي أو كلاهما' using errcode = '23514';
  end;

  -- الشفهي مفتوحٌ دائماً: لا يُنتظر نوعه من الشاشة.
  if v_usage = 'oral' then
    v_type := 'open';
  else
    begin
      v_type := (p_q ->> 'type')::public.question_type;
    exception when others then
      raise exception 'نوع السؤال غير معروف — مفرد أو متعدّد أو صح/خطأ' using errcode = '23514';
    end;
    if v_type is null or v_type = 'open' then
      raise exception 'السؤال المفتوح للشفهي وحده — والمرحلي مفرد أو متعدّد أو صح/خطأ' using errcode = '23514';
    end if;
  end if;

  if v_type = 'true_false' and v_usage <> 'remote' then
    raise exception 'صح/خطأ لا يكون شفهياً — اجعله «عن بعد»' using errcode = '23514';
  end if;
  if v_usage <> 'remote' and v_answer = '' then
    raise exception 'اكتب الجواب للمحكّم — يُشترط لما يدخل الشفهي' using errcode = '23514';
  end if;

  if v_pattern is not null and not exists (
       select 1 from public.question_patterns
       where id = v_pattern and program_id = p_program_id and deleted_at is null) then
    raise exception 'النمط غير موجود في البرنامج' using errcode = '23514';
  end if;

  select u.id into v_unit
  from public.content_units u
  where u.program_id = p_program_id and u.deleted_at is null
    and u.sequence = nullif(p_q ->> 'unit_sequence', '')::int;
  if v_unit is null then
    raise exception 'رقم الوحدة % ليس في مادة البرنامج', coalesce(p_q ->> 'unit_sequence', '(فارغ)')
      using errcode = '23514';
  end if;

  if v_type = 'open' then
    v_options := '[]'::jsonb;
  elsif v_type = 'true_false' then
    if lower(btrim(coalesce(p_q ->> 'tf_answer', ''))) not in ('صح', 'خطأ') then
      raise exception 'جواب صح/خطأ يُكتب «صح» أو «خطأ»' using errcode = '23514';
    end if;
    v_options := jsonb_build_array(
      jsonb_build_object('text', 'صح', 'correct', btrim(p_q ->> 'tf_answer') = 'صح'),
      jsonb_build_object('text', 'خطأ', 'correct', btrim(p_q ->> 'tf_answer') = 'خطأ')
    );
  end if;

  if v_type <> 'open' then
    select count(*), count(*) filter (where coalesce((o ->> 'correct')::boolean, false))
      into v_count, v_correct
    from jsonb_array_elements(v_options) o
    where btrim(coalesce(o ->> 'text', '')) <> '';

    if v_count < 2 or v_count > 6 then
      raise exception 'للسؤال من خيارين إلى ستة' using errcode = '23514';
    end if;
    if v_type = 'single' and v_correct <> 1 then
      raise exception 'سؤال الاختيار المفرد له جوابٌ صحيح واحد' using errcode = '23514';
    end if;
    if v_type = 'multiple' and v_correct < 1 then
      raise exception 'حدّد جواباً صحيحاً واحداً على الأقل' using errcode = '23514';
    end if;
  end if;

  if p_question_id is null then
    insert into public.questions (program_id, track_id, content_unit_id, text, question_type, usage, score,
                                  correct_answer_text, pattern_id, parent_question_id)
    values (
      p_program_id, v_track, v_unit, btrim(p_q ->> 'text'), v_type, v_usage,
      coalesce(nullif(p_q ->> 'score', '')::numeric, 1), v_answer, v_pattern, v_parent
    )
    returning id into v_id;
  else
    update public.questions
       set track_id = v_track, content_unit_id = v_unit, text = btrim(p_q ->> 'text'),
           question_type = v_type, usage = v_usage, score = coalesce(nullif(p_q ->> 'score', '')::numeric, 1),
           correct_answer_text = v_answer,
           -- المفتاح الغائب يُبقي القيمة: واجهةٌ أقدم لا تعرف النمط والأصل لا تمحوهما بصمت (مراجعة م٦).
           pattern_id = case when p_q ? 'pattern_id' then v_pattern else pattern_id end,
           parent_question_id = case when p_q ? 'parent_question_id' then v_parent else parent_question_id end
     where id = p_question_id and program_id = p_program_id and deleted_at is null
    returning id into v_id;
    if v_id is null then
      raise exception 'السؤال غير موجود' using errcode = 'P0002';
    end if;
    update public.question_options set deleted_at = now()
     where question_id = v_id and deleted_at is null;
  end if;

  insert into public.question_options (question_id, text, is_correct, sort_order)
  select v_id, btrim(o ->> 'text'), coalesce((o ->> 'correct')::boolean, false), (n - 1)::int
  from jsonb_array_elements(v_options) with ordinality as t(o, n)
  where btrim(coalesce(o ->> 'text', '')) <> '';

  return v_id;
end;
$$;

-- الاستيراد: الأصول أولاً ثم توابعها بمعرّفاتها في الملف (ref · parent_ref). كله أو لا شيء، برقم السطر.
create or replace function public.fn_import_questions(p_program_id uuid, p_rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_row  jsonb;
  v_n    int;
  v_ref  text;
  v_par  text;
  v_id   uuid;
  v_refs jsonb := '{}';
  v_line jsonb := '{}';
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'الملف بلا أسئلة' using errcode = '23514';
  end if;
  if jsonb_array_length(p_rows) > 2000 then
    raise exception 'الملف أكبر من ٢٠٠٠ سؤال — قسّمه' using errcode = '23514';
  end if;

  for v_row, v_n in select r, n from jsonb_array_elements(p_rows) with ordinality as t(r, n)
                    where nullif(btrim(coalesce(r ->> 'parent_ref', '')), '') is null loop
    v_ref := nullif(btrim(coalesce(v_row ->> 'ref', '')), '');
    if v_ref is not null and v_refs ? v_ref then
      raise exception 'السطر %: المعرّف «%» مكرّر — سبق في السطر %.', v_n + 1, v_ref, v_line ->> v_ref
        using errcode = '23514';
    end if;
    begin
      v_id := public.fn_save_question(p_program_id, null, v_row - 'parent_question_id');
    exception when others then
      raise exception 'السطر %: %', v_n + 1, sqlerrm using errcode = '23514';
    end;
    if v_ref is not null then
      v_refs := v_refs || jsonb_build_object(v_ref, v_id);
      v_line := v_line || jsonb_build_object(v_ref, v_n + 1);
    end if;
  end loop;

  for v_row, v_n in select r, n from jsonb_array_elements(p_rows) with ordinality as t(r, n)
                    where nullif(btrim(coalesce(r ->> 'parent_ref', '')), '') is not null loop
    v_par := btrim(v_row ->> 'parent_ref');
    if not v_refs ? v_par then
      raise exception 'السطر %: الأصل «%» لا يطابق معرّفاً في الملف.', v_n + 1, v_par using errcode = '23514';
    end if;
    begin
      perform public.fn_save_question(p_program_id, null,
        v_row || jsonb_build_object('parent_question_id', v_refs ->> v_par));
    exception when others then
      raise exception 'السطر %: %', v_n + 1, sqlerrm using errcode = '23514';
    end;
  end loop;

  return jsonb_array_length(p_rows);
end;
$$;

-- حارس إعداد الاختبار: النسب الثلاث تدخل قائمتَي القفل والتسجيل (adr/0069)، والبدء من fn_exam_started.
create or replace function public.fn_guard_exam_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started boolean;
  v_override boolean := coalesce(current_setting('app.exam_override', true), '') = old.id::text;
  v_locked  text[] := '{}';
  v_before  jsonb := '{}';
  v_after   jsonb := '{}';
  k         text;
  v_label   jsonb := '{"pass_percentage": "نسبة الاجتياز", "question_count": "عدد الأسئلة",
                      "seconds_per_question": "زمن السؤال", "max_skips": "حدّ التخطّي", "track_id": "المسار",
                      "judge_count": "عدد المحكّمين", "award_percentage": "نسبة أهلية الجائزة",
                      "entry_percentage": "نسبة الدخول", "prerequisite_exam_id": "الاختبار الشرط",
                      "eligibility_at": "لحظة احتساب الإنجاز", "scope_from_pct": "بداية نطاق الأسئلة",
                      "scope_to_pct": "نهاية نطاق الأسئلة", "difficulty_easy_pct": "توزيع الصعوبة",
                      "difficulty_medium_pct": "توزيع الصعوبة", "difficulty_hard_pct": "توزيع الصعوبة"}';
begin
  if new.exam_type is distinct from old.exam_type or new.program_id is distinct from old.program_id then
    raise exception 'نوع الاختبار وبرنامجه لا يتغيّران' using errcode = '23514';
  end if;
  -- وقت الحسم يكتبه الحسم وحده — إفراغه يفتح ما أقفله.
  if new.sorted_at is distinct from old.sorted_at
     and coalesce(current_setting('app.exam_sorting', true), '') <> old.id::text then
    raise exception 'وقت حسم الفرز لا يُكتب إلا من الحسم' using errcode = '23514';
  end if;

  v_started := public.fn_exam_started(old.id);
  if v_started and old.exam_type = 'remote' then
    v_locked := array['pass_percentage', 'question_count', 'seconds_per_question', 'max_skips', 'track_id',
                      'scope_from_pct', 'scope_to_pct', 'entry_percentage',
                      'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct'];
  elsif v_started then
    v_locked := array['pass_percentage', 'question_count', 'judge_count', 'award_percentage',
                      'entry_percentage', 'prerequisite_exam_id', 'eligibility_at', 'track_id',
                      'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct'];
  end if;

  foreach k in array array['name', 'track_id', 'pass_percentage', 'question_count', 'entry_percentage',
                           'prerequisite_exam_id', 'seconds_per_question', 'max_skips', 'max_attempts',
                           'opens_at', 'closes_at', 'eligibility_at', 'judge_count', 'award_percentage', 'deleted_at',
                           'scope_from_pct', 'scope_to_pct',
                           'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct'] loop
    if (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
      if k = any(v_locked) and not v_override then
        raise exception 'بدأ الاختبار: تغيير «%» يغيّر نتائج قائمة — عدّله تعديلاً رجعياً بسبب', coalesce(v_label ->> k, k)
          using errcode = '23514';
      end if;
      v_before := v_before || jsonb_build_object(k, to_jsonb(old) -> k);
      v_after := v_after || jsonb_build_object(k, to_jsonb(new) -> k);
    end if;
  end loop;

  if old.exam_type = 'remote' and new.closes_at is distinct from old.closes_at then
    perform public.fn_seal_expired_attempts(old.id);
  end if;

  if v_after <> '{}'::jsonb and (select auth.uid()) is not null
     and exists (select 1 from public.fn_my_permissions()) then
    perform public.fn_write_audit('exam_settings_changed', 'exams', old.id, v_before,
      v_after || case when v_override
                      then jsonb_build_object('reason', current_setting('app.exam_override_reason', true))
                      else '{}'::jsonb end);
  end if;
  return new;
end;
$$;

create or replace function public.fn_override_exam_settings(p_exam_id uuid, p_changes jsonb, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := coalesce(p_changes, '{}'::jsonb);
begin
  if not public.fn_has_permission('exams.manage', (select program_id from public.exams where id = p_exam_id)) then
    raise exception 'لا تملك إدارة هذا الاختبار' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'اذكر سبب التعديل الرجعي' using errcode = '23514';
  end if;
  perform set_config('app.exam_override', p_exam_id::text, true);
  perform set_config('app.exam_override_reason', btrim(p_reason), true);

  update public.exams set
    pass_percentage       = case when c ? 'pass_percentage' then (c ->> 'pass_percentage')::numeric else pass_percentage end,
    question_count        = case when c ? 'question_count' then (c ->> 'question_count')::int else question_count end,
    seconds_per_question  = case when c ? 'seconds_per_question' then (c ->> 'seconds_per_question')::int else seconds_per_question end,
    max_skips             = case when c ? 'max_skips' then (c ->> 'max_skips')::int else max_skips end,
    judge_count           = case when c ? 'judge_count' then (c ->> 'judge_count')::int else judge_count end,
    award_percentage      = case when c ? 'award_percentage' then (c ->> 'award_percentage')::numeric else award_percentage end,
    entry_percentage      = case when c ? 'entry_percentage' then (c ->> 'entry_percentage')::numeric else entry_percentage end,
    prerequisite_exam_id  = case when c ? 'prerequisite_exam_id' then (c ->> 'prerequisite_exam_id')::uuid else prerequisite_exam_id end,
    eligibility_at        = case when c ? 'eligibility_at' then (c ->> 'eligibility_at')::timestamptz else eligibility_at end,
    track_id              = case when c ? 'track_id' then (c ->> 'track_id')::uuid else track_id end,
    scope_from_pct        = case when c ? 'scope_from_pct' then (c ->> 'scope_from_pct')::numeric else scope_from_pct end,
    scope_to_pct          = case when c ? 'scope_to_pct' then (c ->> 'scope_to_pct')::numeric else scope_to_pct end,
    difficulty_easy_pct   = case when c ? 'difficulty_easy_pct' then (c ->> 'difficulty_easy_pct')::smallint else difficulty_easy_pct end,
    difficulty_medium_pct = case when c ? 'difficulty_medium_pct' then (c ->> 'difficulty_medium_pct')::smallint else difficulty_medium_pct end,
    difficulty_hard_pct   = case when c ? 'difficulty_hard_pct' then (c ->> 'difficulty_hard_pct')::smallint else difficulty_hard_pct end
  where id = p_exam_id and deleted_at is null;
  if not found then
    raise exception 'الاختبار غير موجود' using errcode = 'P0002';
  end if;

  perform set_config('app.exam_override', '', true);
end;
$$;

-- تعديلٌ رجعي بسبب لصعوبة نمطٍ أو موضعه في صعوبته بعد القفل. changes: { difficulty?, position? (يبدأ من ١) }.
create or replace function public.fn_override_pattern(p_pattern_id uuid, p_changes jsonb, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pt     record;
  c      jsonb := coalesce(p_changes, '{}'::jsonb);
  v_diff public.question_difficulty;
  v_pos  int;
  v_ids  uuid[];
  i      int;
begin
  select * into pt from public.question_patterns where id = p_pattern_id and deleted_at is null;
  if pt.id is null then
    raise exception 'النمط غير موجود' using errcode = 'P0002';
  end if;
  if not public.fn_has_permission('exams.manage', pt.program_id) then
    raise exception 'لا تملك إدارة أنماط هذا البرنامج' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'اذكر سبب التعديل الرجعي' using errcode = '23514';
  end if;
  v_diff := coalesce(nullif(c ->> 'difficulty', ''), pt.difficulty::text)::public.question_difficulty;

  perform set_config('app.pattern_override', pt.program_id::text, true);
  perform set_config('app.pattern_override_reason', btrim(p_reason), true);

  select array_agg(id order by sort_order, created_at) into v_ids from public.question_patterns
  where program_id = pt.program_id and difficulty = v_diff and deleted_at is null and id <> pt.id;
  v_ids := coalesce(v_ids, '{}');
  v_pos := least(greatest(coalesce((c ->> 'position')::int, cardinality(v_ids) + 1), 1), cardinality(v_ids) + 1);
  v_ids := v_ids[1:v_pos - 1] || pt.id || v_ids[v_pos:];

  update public.question_patterns set difficulty = v_diff where id = pt.id and difficulty <> v_diff;
  for i in 1..cardinality(v_ids) loop
    update public.question_patterns set sort_order = i where id = v_ids[i] and sort_order <> i;
  end loop;
  -- الصعوبة التي غادرها تُرقَّم بلا ثغرة.
  if v_diff <> pt.difficulty then
    select array_agg(id order by sort_order, created_at) into v_ids from public.question_patterns
    where program_id = pt.program_id and difficulty = pt.difficulty and deleted_at is null;
    for i in 1..coalesce(cardinality(v_ids), 0) loop
      update public.question_patterns set sort_order = i where id = v_ids[i] and sort_order <> i;
    end loop;
  end if;

  perform set_config('app.pattern_override', '', true);
  perform set_config('app.pattern_override_reason', '', true);
end;
$$;

-- التغطية: المجموع كما كان (بلا التوابع التي لا تُسحب)، ولكل مستوى حصته في المحاولات (adr/0069).
drop function public.fn_bank_coverage(uuid);
create function public.fn_bank_coverage(p_program_id uuid)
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
             -- عن بعد: لكل المحاولات بلا تكرار (الهجرة ٠٩٨).
             (e.question_count + coalesce(e.max_skips, 0))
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

-- ورقة المحكّم: اسم النمط مع كل سؤال، ووصف كل معيار (adr/0069).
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
        'evaluated', ea.id is not null,
        'marked', coalesce((select jsonb_agg(d.criterion_id) from public.evaluation_deductions d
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

-- ══ السياسات ══
alter table public.question_patterns enable row level security;

create policy question_patterns_read on public.question_patterns for select to authenticated
  using ((select public.fn_has_permission('exams.manage', program_id))
         or (select public.fn_has_permission('exams.judge', program_id)));
create policy question_patterns_insert on public.question_patterns for insert to authenticated
  with check ((select public.fn_has_permission('exams.manage', program_id)));
create policy question_patterns_update on public.question_patterns for update to authenticated
  using ((select public.fn_has_permission('exams.manage', program_id)))
  with check ((select public.fn_has_permission('exams.manage', program_id)));

-- ══ المنح ══
revoke all on public.question_patterns from anon, authenticated, service_role;
grant select, insert, update on public.question_patterns to authenticated;

revoke all on function public.fn_exam_started(uuid) from public, anon, authenticated;
revoke all on function public.fn_draw_paper(uuid, uuid, int, uuid[], uuid, boolean) from public, anon, authenticated;
revoke all on function public.fn_guard_question_pattern() from public, anon, authenticated;
revoke all on function public.fn_audit_question_pattern() from public, anon, authenticated;
revoke all on function public.fn_guard_question_parent() from public, anon, authenticated;

revoke all on function public.fn_difficulty_quotas(int, int, int, int) from public, anon;
grant execute on function public.fn_difficulty_quotas(int, int, int, int) to authenticated;
revoke all on function public.fn_patterns_locked(uuid) from public, anon;
grant execute on function public.fn_patterns_locked(uuid) to authenticated;
revoke all on function public.fn_override_pattern(uuid, jsonb, text) from public, anon;
grant execute on function public.fn_override_pattern(uuid, jsonb, text) to authenticated;
revoke all on function public.fn_bank_coverage(uuid) from public, anon;
grant execute on function public.fn_bank_coverage(uuid) to authenticated;
