-- شرط حجز النهائي بعد الفرز هو قرار الفرز نفسه (adr/0081، يدقّق adr/0079)
--
-- قبل الفرز: معادلة التأهل (fn_eligibility_eval) كما في 0079. وبعده: المتأهل بقرار الفرز
-- (participants.status = 'qualified') — الشرط نفسه الذي يُسنَد به إلى الجلسة (fn_move_participant).
-- فلا يحجز من استبعده الفرز ثم يُرفض في الاستقبال، ولا يُحرم من أُدخل باستثناء.
-- ومعه إصلاحان: fn_my_bookable يحسب التأهل مرةً لكل نوع لا لكل موعد، وحارس عدد الأسئلة بالمسار
-- لا يُعيد فحص قيمةٍ لم تتغيّر (فلا يُفشل تعديلاً رجعياً لغيرها إن حُذف مسارٌ بعدها).
--
-- بنية: لا شيء · سياسات: لا شيء · منح: لا جديد (الدوال تُستبدل بمنحها القائم، والسحب يُعاد للتأكيد).
--
-- تراجع: نعم — إعادة الدوال الثلاث من 20261217120000_booking_exam_gate.sql و20261217110000_oral_track_counts.sql.

create or replace function public.fn_booking_eligible(p_exam_id uuid, p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_exam_id is null or coalesce((
    select case
             when e.sorted_at is not null then exists (
               select 1 from public.participants pa
               where pa.id = p_participant_id and pa.status = 'qualified' and pa.deleted_at is null)
             else (
               select ev.eligible
               from public.fn_eligibility_eval(e.id, p_participant_id, least(now(), coalesce(e.eligibility_at, now()))) ev)
           end
    from public.exams e
    where e.id = p_exam_id and e.deleted_at is null), false);
$$;
comment on function public.fn_booking_eligible(uuid, uuid) is
  'adr/0079 · adr/0081 | هل يحجز المشارك من نوعٍ مربوط بهذا الاختبار؟ الفارغ = نعم. قبل الفرز بالمعادلة، وبعده بقراره. داخلية بلا منح.';
revoke all on function public.fn_booking_eligible(uuid, uuid) from public, anon, authenticated;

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

-- التأهل مرةً لكل نوعٍ مربوط، لا لكل موعدٍ فيه (الحساب يقرأ الإنجاز كله).
select pg_temp.patch_n('public.fn_my_bookable(uuid)'::regprocedure,
$o$  v_pa  record;
begin$o$,
$n$  v_pa  record;
  v_ok  uuid[];
begin$n$);
select pg_temp.patch_n('public.fn_my_bookable(uuid)'::regprocedure,
$o$    and public.fn_booking_eligible(t.exam_id, v_pa.id)$o$,
$n$    and (t.exam_id is null or t.exam_id = any (v_ok))$n$);
select pg_temp.patch_n('public.fn_my_bookable(uuid)'::regprocedure,
$o$  return query
  select t.id, t.name$o$,
$n$  select coalesce(array_agg(t.exam_id), '{}') into v_ok
  from public.booking_types t
  where t.program_id = v_pa.program_id and t.deleted_at is null and t.visible and t.exam_id is not null
    and public.fn_booking_eligible(t.exam_id, v_pa.id);

  return query
  select t.id, t.name$n$);

-- القيمة التي لم تتغيّر لا يُعاد فحصها (التعديل الرجعي يكتب العمود دائماً).
select pg_temp.patch_n('public.fn_check_track_question_counts()'::regprocedure,
$o$  if new.track_question_counts = '{}'::jsonb then
    return new;
  end if;$o$,
$n$  if new.track_question_counts = '{}'::jsonb then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.track_question_counts is not distinct from old.track_question_counts
     and new.exam_type is not distinct from old.exam_type and new.program_id is not distinct from old.program_id then
    return new;
  end if;$n$);
