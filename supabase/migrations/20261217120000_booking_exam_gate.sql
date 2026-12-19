-- الحجز لمن تأهّل للاختبار (adr/0079، قرار الراعي ١٣ ديسمبر ٢٠٢٦ واعتماد الخطة ١٧ ديسمبر)
--
-- حجز موعد النهائي لمن أتم خطته كاملة فقط. والحجز ميزةٌ عامة (adr/0065) يستعملها التسميع الحضوري حياً،
-- فلا يُشترط التأهل على كل حجز: نوع الحجز يُربط **اختيارياً** باختبار شفهي، فإن رُبط لم يرَ مواعيده ولم
-- يحجزها ولم ينقل إليها ولم يُشعَر بفتحها إلا من تأهّل الآن بمعادلة التأهل الواحدة (fn_eligibility_eval:
-- نسبة الدخول والاختبار الشرط، والإنجاز حتى لحظة الاحتساب). والنوع غير المربوط كما كان.
--
-- بنية: عمود booking_types.exam_id وحارسه · سياسات: لا شيء (سياسات booking_types قائمة) ·
-- منح: fn_set_booking_type_exam لـauthenticated (تحرس نفسها بـprograms.write)، والداخليتان بلا منح.
--
-- تراجع: نعم — حذف العمود والدوال الثلاث، وإعادة fn_booking_place وfn_my_bookable وfn_notify_bookings_opened
--   من 20261130100000_bookings.sql و20261207100000_bookings_opened.sql (وتعديلات الرصد بعدهما). ولا خسارة.

-- ══ ١ · البنية ══
alter table public.booking_types
  add column exam_id uuid references public.exams (id) on delete restrict;

comment on column public.booking_types.exam_id is
  'adr/0079 | اختبارٌ شفهي يُشترط التأهل له لرؤية مواعيد النوع وحجزها. فارغ = بلا شرط.';

/** الاختبار المربوط شفهيٌّ من برنامج النوع، قائم. */
create or replace function public.fn_check_booking_type_exam()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.exam_id is null then
    return new;
  end if;
  if not exists (select 1 from public.exams e
                  where e.id = new.exam_id and e.program_id = new.program_id
                    and e.exam_type = 'oral' and e.deleted_at is null) then
    raise exception 'يُربط الحجز باختبارٍ شفهي من البرنامج نفسه' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_check_booking_type_exam() from public, anon, authenticated;

create trigger trg_booking_types_exam
  before insert or update of exam_id, program_id on public.booking_types
  for each row execute function public.fn_check_booking_type_exam();

-- ══ ٢ · الشرط: معادلة التأهل الواحدة، الآن (ولا بعد لحظة الاحتساب) ══
create or replace function public.fn_booking_eligible(p_exam_id uuid, p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_exam_id is null or coalesce((
    select ev.eligible
    from public.exams e
    cross join lateral public.fn_eligibility_eval(e.id, p_participant_id, least(now(), coalesce(e.eligibility_at, now()))) ev
    where e.id = p_exam_id and e.deleted_at is null), false);
$$;
comment on function public.fn_booking_eligible(uuid, uuid) is
  'adr/0079 | هل يحجز المشارك من نوعٍ مربوط بهذا الاختبار؟ الفارغ = نعم. داخلية بلا منح.';
revoke all on function public.fn_booking_eligible(uuid, uuid) from public, anon, authenticated;

-- ══ ٣ · الحجز والنقل والعرض والإشعار ══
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

-- الحجز والنقل يمرّان بها كلاهما.
select pg_temp.patch_n('public.fn_booking_place(uuid, uuid, integer, integer, uuid)'::regprocedure,
$o$t.cutoff_hours, t.track_ids, t.range_enabled, t.range_max_units, t.deleted_at as type_deleted, s.deleted_at$o$,
$n$t.cutoff_hours, t.track_ids, t.range_enabled, t.range_max_units, t.deleted_at as type_deleted, s.deleted_at,
         t.exam_id$n$);
select pg_temp.patch_n('public.fn_booking_place(uuid, uuid, integer, integer, uuid)'::regprocedure,
$o$    raise exception 'هذا الموعد ليس لمسارك' using errcode = '23514';
  end if;$o$,
$n$    raise exception 'هذا الموعد ليس لمسارك' using errcode = '23514';
  end if;
  if not public.fn_booking_eligible(v_slot.exam_id, p_participant_id) then
    raise exception 'هذه المواعيد لمن تأهّل للاختبار — أتمّ خطتك أولاً' using errcode = '23514';
  end if;$n$);

select pg_temp.patch_n('public.fn_my_bookable(uuid)'::regprocedure,
$o$    and (t.track_ids is null or v_pa.track_id = any (t.track_ids))$o$,
$n$    and (t.track_ids is null or v_pa.track_id = any (t.track_ids))
    and public.fn_booking_eligible(t.exam_id, v_pa.id)$n$);

select pg_temp.patch_n('public.fn_notify_bookings_opened()'::regprocedure,
$o$      and (new.track_ids is null or pa.track_id = any (new.track_ids))$o$,
$n$      and (new.track_ids is null or pa.track_id = any (new.track_ids))
      and public.fn_booking_eligible(new.exam_id, pa.id)$n$);

-- ══ ٤ · الربط من الإدارة، بتدقيق ══
create or replace function public.fn_set_booking_type_exam(p_type_id uuid, p_exam_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_program uuid;
begin
  select t.program_id, to_jsonb(t) into v_program, v_before
  from public.booking_types t where t.id = p_type_id and t.deleted_at is null
  for update;
  if v_program is null then
    raise exception 'نوع الحجز غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_program) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if (v_before ->> 'exam_id') is not distinct from p_exam_id::text then
    return;
  end if;
  update public.booking_types set exam_id = p_exam_id where id = p_type_id;
  perform public.fn_write_audit('booking_type_saved', 'booking_types', p_type_id, v_before,
    (select to_jsonb(t) from public.booking_types t where t.id = p_type_id));
end;
$$;
comment on function public.fn_set_booking_type_exam(uuid, uuid) is
  'adr/0079 | يربط نوع الحجز باختبارٍ يُشترط التأهل له (أو يفكّه بالفارغ)، بتدقيق.';
revoke all on function public.fn_set_booking_type_exam(uuid, uuid) from public, anon;
grant execute on function public.fn_set_booking_type_exam(uuid, uuid) to authenticated;
