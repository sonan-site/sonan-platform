-- عدد أسئلة الشفهي بمسار المشارك (adr/0078، قرار الراعي ١٧ ديسمبر ٢٠٢٦)
--
-- النهائي اختبارٌ واحد لكل المسارات، ولجانه لا تُخصَّص لمسار. والمعلن للمشارك أن عدد أسئلته بمساره:
-- ١٠ · ١٥ · ٢٠ · ٢٥ · ٣٠ (lib/exams/judging-criteria.ts). فيُحفظ لكل مسارٍ عدده في الاختبار نفسه،
-- وتقرؤه دالة سحب الشفهي. والمسار الذي لا عدد له يأخذ عدد الاختبار كما كان، فلا يتغير غير النهائي.
-- والدرجة تُحسب من أسئلة المشارك نفسه (fn_final_scores: مجموع درجات question_ids)، فلا يمسّ النتائج.
--
-- بنية: عمود exams.track_question_counts وحارسه · سياسات: لا شيء (سياسات exams قائمة) ·
-- منح: لا شيء (update على exams ممنوحة لـauthenticated تحت سياستها، 20260902170000).
--
-- تراجع: نعم — حذف العمود والحارس، وإعادة fn_draw_oral من 20261208100000_question_patterns.sql،
--   وإعادة fn_guard_exam_settings وfn_override_exam_settings بإزالة المفتاح. ولا خسارة إلا الأعداد نفسها.

-- ══ ١ · البنية ══
alter table public.exams
  add column track_question_counts jsonb not null default '{}'::jsonb,
  add constraint chk_exams_track_counts_object check (jsonb_typeof(track_question_counts) = 'object');

comment on column public.exams.track_question_counts is
  'adr/0078 | عدد أسئلة الشفهي لكل مسار: {"<track_id>": عدد}. الفارغ أو المسار الغائب = question_count.';

/** الأعداد للشفهي وحده، ومفاتيحها مساراتُ برنامج الاختبار، وقيمها أعداد صحيحة من ١ إلى ١٠٠. */
create or replace function public.fn_check_track_question_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  v jsonb;
begin
  if jsonb_typeof(new.track_question_counts) <> 'object' then
    raise exception 'عدد الأسئلة بالمسار: {معرّف المسار: العدد}' using errcode = '23514';
  end if;
  if new.track_question_counts = '{}'::jsonb then
    return new;
  end if;
  if new.exam_type <> 'oral' then
    raise exception 'عدد الأسئلة بالمسار للاختبار الشفهي وحده' using errcode = '23514';
  end if;
  for k, v in select * from jsonb_each(new.track_question_counts) loop
    if k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or not exists (select 1 from public.tracks t
                       where t.id = k::uuid and t.program_id = new.program_id and t.deleted_at is null) then
      raise exception 'عدد الأسئلة لمسارٍ ليس في برنامج الاختبار' using errcode = '23514';
    end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric)
       or (v #>> '{}')::numeric not between 1 and 100 then
      raise exception 'عدد أسئلة المسار عددٌ صحيح من ١ إلى ١٠٠' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.fn_check_track_question_counts() from public, anon, authenticated;

create trigger trg_exams_track_question_counts
  before insert or update of track_question_counts, exam_type on public.exams
  for each row execute function public.fn_check_track_question_counts();

-- ══ ٢ · القفل: يُقفل مع عدد الأسئلة عند أول إسناد، ويُدقَّق تغييره ══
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

select pg_temp.patch_n('public.fn_guard_exam_settings()'::regprocedure,
$o$"difficulty_hard_pct": "توزيع الصعوبة"}';$o$,
$n$"difficulty_hard_pct": "توزيع الصعوبة",
                      "track_question_counts": "عدد الأسئلة بالمسار"}';$n$);
select pg_temp.patch_n('public.fn_guard_exam_settings()'::regprocedure,
$o$    v_locked := array['pass_percentage', 'question_count', 'judge_count', 'award_percentage',$o$,
$n$    v_locked := array['pass_percentage', 'question_count', 'track_question_counts', 'judge_count', 'award_percentage',$n$);
select pg_temp.patch_n('public.fn_guard_exam_settings()'::regprocedure,
$o$                           'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct'] loop$o$,
$n$                           'difficulty_easy_pct', 'difficulty_medium_pct', 'difficulty_hard_pct',
                           'track_question_counts'] loop$n$);

-- التعديل الرجعي بسبب يشمل الأعداد.
select pg_temp.patch_n('public.fn_override_exam_settings(uuid, jsonb, text)'::regprocedure,
$o$    question_count        = case when c ? 'question_count' then (c ->> 'question_count')::int else question_count end,$o$,
$n$    question_count        = case when c ? 'question_count' then (c ->> 'question_count')::int else question_count end,
    track_question_counts = case when c ? 'track_question_counts' then c -> 'track_question_counts' else track_question_counts end,$n$);

-- ══ ٣ · السحب: عدد مسار المشارك (لقطة الفرز، وإلا مساره الآن)، وإلا عدد الاختبار ══
create or replace function public.fn_oral_question_count(p_exam_id uuid, p_participant_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (e.track_question_counts ->> coalesce(
        (select el.track_id from public.exam_eligibility el
          where el.exam_id = e.id and el.participant_id = p_participant_id and el.deleted_at is null),
        (select pa.track_id from public.participants pa where pa.id = p_participant_id))::text)::int,
    e.question_count)
  from public.exams e where e.id = p_exam_id;
$$;
comment on function public.fn_oral_question_count(uuid, uuid) is
  'adr/0078 | عدد أسئلة ورقة الشفهي للمشارك: عدد مساره في الاختبار، وإلا question_count. داخلية بلا منح.';
revoke all on function public.fn_oral_question_count(uuid, uuid) from public, anon, authenticated;

select pg_temp.patch_n('public.fn_draw_oral(uuid, uuid)'::regprocedure,
$o$  v_n   int := (select question_count from public.exams where id = p_exam_id);$o$,
$n$  v_n   int := public.fn_oral_question_count(p_exam_id, p_participant_id);$n$);

-- ══ ٤ · ما يقرأ العدد: تغطية البنك بعدد كل مسار، وقفل النتائج المعتمدة يشمله ══
select pg_temp.patch_n('public.fn_bank_coverage(uuid)'::regprocedure,
$o$e.question_count$o$,
$n$coalesce((e.track_question_counts ->> t.id::text)::int, e.question_count)$n$, 2);

select pg_temp.patch_n('public.fn_guard_exam_results_settings()'::regprocedure,
$o$      or new.question_count is distinct from old.question_count$o$,
$n$      or new.question_count is distinct from old.question_count
      or new.track_question_counts is distinct from old.track_question_counts$n$);
