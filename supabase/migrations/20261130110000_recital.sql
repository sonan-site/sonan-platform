-- رصد التسميع بالواجبات (adr/0066) — الدفعة الثانية من حجز المواعيد.
--
-- ١ · إعداداتٌ في نوع الحجز تخدم التسميع اليوم والاختبارات الحضورية لاحقاً: طريقة الاستقبال
--     (بالترتيب: دورٌ ومنفّذ · بالأسبقية: بلا أرقام)، ورصد التسميع، ومهلة تعديله بعد الموعد.
--     والموعد بلا وقت يومٌ كامل: يبدأ منتصف ليل الرياض ومدته ١٤٤٠ دقيقة — بلا عمودٍ جديد.
-- ٢ · المسمّع حسابٌ بصلاحية `bookings.recite` على البرنامج، تعيّنه الإدارة في موعدٍ برقم منفّذ
--     (`booking_slot_executors`)، فيرى كل حاجزي موعده ويرصد لأيٍّ منهم.
-- ٣ · الرصد **بواجبات الخطة**: من واجبٍ إلى واجب، وكل رصدٍ سطرٌ مستقل بتاريخه وراصده (`booking_recitals`).
--     ولا يُرصد واجبٌ مرتين في خطةٍ واحدة. ويُحفظ مع الرصد عدد وحداته لحظتها وبصمة واجباته، فتثبت
--     المقارنة بالمخطط ولو تغيّرت الخطة بعده — ويُعلَّم الرصد الذي تغيّرت واجباته المرصودة.
-- ٤ · «لم يسمّع» **مشتقٌّ لا مخزَّن**: حجزٌ قائم في نوعٍ برصد، بلا رصدٍ حتى انقضاء المهلة.
-- ٥ · المسمّع يرصد ويتراجع من أول يوم الموعد حتى انقضاء المهلة. وبعدها الإدارة بسببٍ في سجل التدقيق.
-- ٦ · ما يحفظ الرصد قابلاً للتصحيح: لا يُؤرشف موعدٌ ولا نوعٌ برصدٍ فيه حاجزون، ولا يُطفأ الرصد في نوعٍ
--     رُصد فيه، والتعيين فوق عدد المنفّذين بعد إنقاصه يُخلى.
--
-- تراجع: نعم — SQL التراجع في adr/0066.

-- ══ الصلاحية لدور النظام ══ (والكتالوج في config/permissions.ts، والبذرة في seed.sql)
insert into public.role_permissions (role_id, permission_code)
select r.id, 'bookings.recite' from public.roles r
where r.is_system = true and r.deleted_at is null
on conflict do nothing;

-- ══ البنية ══
create type public.booking_reception as enum ('queued', 'first_come');

alter table public.booking_types
  add column reception          public.booking_reception not null default 'queued',
  add column recital_enabled    boolean not null default false,
  add column recital_edit_hours int not null default 24,
  add constraint chk_booking_types_recital_hours check (recital_edit_hours between 0 and 720);

comment on column public.booking_types.reception is
  'adr/0066 | queued: دورٌ بأسبقية الحجز وتوزيعٌ على المنفّذين · first_come: بلا أرقام، والمشرف الميداني ينظّم.';
comment on column public.booking_types.recital_enabled is
  'adr/0066 | يُرصد التسميع بالواجبات في مواعيد النوع. وبدونه لا رصد ولا «لم يسمّع».';
comment on column public.booking_types.recital_edit_hours is
  'adr/0066 | ساعات تعديل الرصد للمسمّع بعد انتهاء الموعد. وبعدها للإدارة بسبب.';

create table public.booking_slot_executors (
  id          uuid primary key default gen_random_uuid(),
  slot_id     uuid not null references public.booking_slots (id) on delete restrict,
  program_id  uuid not null references public.programs (id) on delete restrict,
  executor_no int not null,
  -- التعيين بلا حسابه لا معنى له: محو الحساب يمحو تعيينه، ورصده الماضي باقٍ بلا اسم.
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint chk_booking_slot_executors_no check (executor_no between 1 and 20)
);

comment on table public.booking_slot_executors is
  'adr/0066 | المسمّع المعيَّن في موعدٍ برقم منفّذ. يرى حاجزي الموعد كلهم ويرصد لهم.';

create unique index uq_booking_slot_executors_no on public.booking_slot_executors (slot_id, executor_no) where deleted_at is null;
create unique index uq_booking_slot_executors_user on public.booking_slot_executors (slot_id, user_id) where deleted_at is null;
create index idx_booking_slot_executors_user on public.booking_slot_executors (user_id) where deleted_at is null;
create trigger trg_booking_slot_executors_updated_at before update on public.booking_slot_executors
  for each row execute function public.fn_set_updated_at();
alter table public.booking_slot_executors enable row level security;

create table public.booking_recitals (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references public.bookings (id) on delete restrict,
  program_id     uuid not null references public.programs (id) on delete restrict,
  participant_id uuid not null references public.participants (id) on delete restrict,
  plan_id        uuid not null references public.plans (id) on delete restrict,
  from_day       int not null,
  to_day         int not null,
  units          int not null,
  -- بصمة رتب الواجبات المرصودة لحظة الرصد: تغيّرها يعني أن الخطة أُعيد توزيعها بعده.
  plan_signature text not null,
  recorded_by    uuid references auth.users (id) on delete set null,
  recorded_at    timestamptz not null default now(),
  deleted_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint chk_booking_recitals_days check (from_day > 0 and to_day >= from_day),
  constraint chk_booking_recitals_units check (units >= 0)
);

comment on table public.booking_recitals is
  'adr/0066 | رصد تسميعٍ في حجز: من واجبٍ إلى واجب من خطة المشارك، بعدد وحداته لحظة الرصد. التراجع حذفٌ ناعم.';
comment on column public.booking_recitals.plan_signature is
  'adr/0066 | md5 لرتب واجبات المدى في المسار لحظة الرصد (fn_recital_signature). يختلف إن أُعيد توزيع الخطة.';

create index idx_booking_recitals_booking on public.booking_recitals (booking_id) where deleted_at is null;
create index idx_booking_recitals_participant on public.booking_recitals (participant_id, plan_id) where deleted_at is null;
create trigger trg_booking_recitals_updated_at before update on public.booking_recitals
  for each row execute function public.fn_set_updated_at();
alter table public.booking_recitals enable row level security;

-- ══ السياسات ══
-- الإدارة تقرأ بصلاحية البرنامج (والرصد مع قراءة المشاركين)، والمسمّع تعييناته. والكتابة بالدوال.
create policy booking_slot_executors_read on public.booking_slot_executors
  for select to authenticated
  using ((select public.fn_has_permission('programs.read', program_id)) or user_id = (select auth.uid()));
create policy booking_recitals_read on public.booking_recitals
  for select to authenticated
  using ((select public.fn_has_permission('programs.read', program_id))
         and (select public.fn_has_permission('participants.read', program_id)));

-- ══ المنح ══
revoke all on public.booking_slot_executors, public.booking_recitals from anon, authenticated, service_role;
grant select on public.booking_slot_executors, public.booking_recitals to authenticated;

-- ══ ١ · النافذة والمسمّع والواجبات (داخلية) ══

/** نافذة رصد المسمّع: من أول يوم الموعد (بتوقيت الرياض) إلى انتهائه ومهلة النوع بعده. */
create function public.fn_recital_window(p_slot_id uuid, out opens_at timestamptz, out closes_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select ((s.starts_at at time zone 'Asia/Riyadh')::date)::timestamp at time zone 'Asia/Riyadh',
         s.starts_at + make_interval(mins => s.duration_minutes) + make_interval(hours => t.recital_edit_hours)
  from public.booking_slots s
  join public.booking_types t on t.id = s.type_id
  where s.id = p_slot_id;
$$;

/** رقم المستدعي منفّذاً في الموعد إن كان مسمّعاً معيَّناً فيه بصلاحيته، والنوع برصد (`BR-BOOK-04`) — وإلا فارغ. */
create function public.fn_slot_reciter_no(p_slot_id uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select e.executor_no
  from public.booking_slot_executors e
  join public.booking_slots s on s.id = e.slot_id and s.deleted_at is null
  join public.booking_types t on t.id = s.type_id and t.deleted_at is null and t.recital_enabled
  where e.slot_id = p_slot_id and e.user_id = (select auth.uid()) and e.deleted_at is null
    -- رقمٌ فوق عدد منفّذي الموعد تعيينٌ بائد بعد إنقاصه: لا يمنح شيئاً.
    and e.executor_no <= coalesce(s.executors, t.executors)
    and public.fn_has_permission('bookings.recite', s.program_id);
$$;

/**
 * واجبات خطة المشارك الحالية: لكل يومٍ رتبتا مادته في مساره وعدد وحداته — من الحقل الأساس إن كان
 * في الخطة، وإلا حقل المادة الأول في القالب (كـ`fn_my_plan`). واليوم بلا مادة صفر وحدات.
 * وخطة المسار من `fn_track_plan` مباشرةً لا من المحرّك، فهي تُستدعى لكل رصدٍ في الكشف.
 */
create function public.fn_participant_duties(p_participant_id uuid)
returns table (plan_id uuid, track_id uuid, day_number int, ord_from int, ord_to int, units int)
language plpgsql stable security definer set search_path = ''
as $$
declare
  e record;
begin
  select pa.track_id, public.fn_track_plan(pa.track_id) as plan_id into e
  from public.participants pa
  where pa.id = p_participant_id and pa.deleted_at is null and pa.track_id is not null;
  if e.plan_id is null then
    return;
  end if;
  select e.track_id, e.plan_id, p.day_count into e from public.plans p where p.id = e.plan_id;
  if coalesce(e.day_count, 0) = 0 then
    return;
  end if;
  return query
  with segs as (
    select r.from_sequence, r.to_sequence,
           coalesce(sum(r.to_sequence - r.from_sequence + 1) over (
             order by r.sort_order, r.from_sequence rows between unbounded preceding and 1 preceding
           ), 0) as preceding_units
    from public.track_content_ranges r
    where r.track_id = e.track_id and r.deleted_at is null
  ),
  field as (
    select f.id, f.kind from public.task_fields f
    where f.is_material_linked and f.deleted_at is null
      and exists (select 1 from public.plan_values v where v.plan_id = e.plan_id and v.task_field_id = f.id and v.deleted_at is null)
    order by f.is_base desc, f.sort_order, f.label
    limit 1
  ),
  vals as (
    select v.day_number, v.amount, v.from_sequence, v.to_sequence, fd.kind,
           sum(v.amount) over (order by v.day_number rows between unbounded preceding and current row) as cum
    from public.plan_values v
    join field fd on fd.id = v.task_field_id
    where v.plan_id = e.plan_id and v.deleted_at is null
  ),
  ords as (
    select vals.day_number,
           case when vals.kind::text = 'ranged' then (vals.cum - vals.amount + 1)::int
                else (select (sg.preceding_units + (vals.from_sequence - sg.from_sequence + 1))::int
                      from segs sg where vals.from_sequence between sg.from_sequence and sg.to_sequence limit 1)
           end as o_from,
           case when vals.kind::text = 'ranged' then vals.cum::int
                else (select (sg.preceding_units + (vals.to_sequence - sg.from_sequence + 1))::int
                      from segs sg where vals.to_sequence between sg.from_sequence and sg.to_sequence limit 1)
           end as o_to
    from vals
  )
  select e.plan_id, e.track_id, g.n::int, o.o_from, o.o_to,
         case when o.o_from is null or o.o_to is null or o.o_to < o.o_from then 0 else o.o_to - o.o_from + 1 end
  from generate_series(1, e.day_count) g(n)
  left join ords o on o.day_number = g.n
  order by g.n;
end;
$$;

/** بصمة رتب الواجبات من يومٍ إلى يوم في خطةٍ للمشارك — فارغةٌ إن لم تعد خطته. */
create function public.fn_recital_signature(p_participant_id uuid, p_plan_id uuid, p_from_day int, p_to_day int)
returns text
language sql stable security definer set search_path = ''
as $$
  select md5(string_agg(d.day_number::text || ':' || coalesce(d.ord_from::text, '') || '-' || coalesce(d.ord_to::text, ''),
                        ',' order by d.day_number))
  from public.fn_participant_duties(p_participant_id) d
  where d.plan_id = p_plan_id and d.day_number between p_from_day and p_to_day;
$$;

/** هل يقرأ المستدعي رصد الموعد: مسمّعٌ فيه، أو إدارةٌ تقرأ البرنامج ومشاركيه. */
create function public.fn_can_read_recitals(p_slot_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.fn_slot_reciter_no(p_slot_id) is not null
      or exists (
        select 1 from public.booking_slots s
        where s.id = p_slot_id
          and public.fn_has_permission('programs.read', s.program_id)
          and public.fn_has_permission('participants.read', s.program_id)
      );
$$;

/**
 * يكتب رصداً على حجزٍ مقفول (`BR-BOOK-05`): المدى داخل واجبات خطة صاحبه، ولا يتقاطع مع رصدٍ قائم
 * له في الخطة نفسها — تحت قفل المشارك، فلا يرصد مسمّعان الواجب نفسه معاً.
 */
create function public.fn_recital_insert(p_booking_id uuid, p_from_day int, p_to_day int)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_b     record;
  v_plan  uuid;
  v_count int;
  v_units int;
  v_id    uuid;
begin
  select b.participant_id, b.program_id into v_b from public.bookings b where b.id = p_booking_id;
  perform pg_advisory_xact_lock(hashtextextended('booking_recital:' || v_b.participant_id::text, 0));

  select max(d.plan_id::text)::uuid, count(*)::int into v_plan, v_count from public.fn_participant_duties(v_b.participant_id) d;
  if v_plan is null then
    raise exception 'لا خطة لهذا المشارك' using errcode = '23514';
  end if;
  if p_from_day is null or p_to_day is null or p_from_day < 1 or p_to_day < p_from_day or p_to_day > v_count then
    raise exception 'المدى خارج واجبات خطته (١ – %)', v_count using errcode = '23514';
  end if;
  if exists (
    select 1 from public.booking_recitals r
    where r.participant_id = v_b.participant_id and r.plan_id = v_plan and r.deleted_at is null
      and r.from_day <= p_to_day and r.to_day >= p_from_day
  ) then
    raise exception 'في المدى واجبٌ رُصد من قبل' using errcode = '23514';
  end if;

  select coalesce(sum(d.units), 0)::int into v_units
  from public.fn_participant_duties(v_b.participant_id) d where d.day_number between p_from_day and p_to_day;
  insert into public.booking_recitals (booking_id, program_id, participant_id, plan_id, from_day, to_day, units,
                                       plan_signature, recorded_by)
  values (p_booking_id, v_b.program_id, v_b.participant_id, v_plan, p_from_day, p_to_day, v_units,
          public.fn_recital_signature(v_b.participant_id, v_plan, p_from_day, p_to_day), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.fn_recital_window(uuid) from public, anon, authenticated;
revoke all on function public.fn_slot_reciter_no(uuid) from public, anon, authenticated;
revoke all on function public.fn_participant_duties(uuid) from public, anon, authenticated;
revoke all on function public.fn_recital_signature(uuid, uuid, int, int) from public, anon, authenticated;
revoke all on function public.fn_can_read_recitals(uuid) from public, anon, authenticated;
revoke all on function public.fn_recital_insert(uuid, int, int) from public, anon, authenticated;

-- ══ ٢ · القراءة: المسمّع والإدارة ══

/** مواعيد المستدعي مسمّعاً: رقمه فيها، وعدد حاجزيها ومن رُصد له، ونافذة الرصد. القادم أولاً. */
create function public.fn_reciter_slots()
returns table (
  slot_id uuid, type_name text, starts_at timestamptz, duration_minutes int, place text, reception public.booking_reception,
  executor_no int, booked int, recited int, opens_at timestamptz, closes_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, t.name, s.starts_at, s.duration_minutes, s.place, t.reception, e.executor_no,
         (select count(*)::int from public.fn_slot_queue(s.id)),
         -- من الحاجزين القائمين وحدهم، كالعدد قبله: فلا يُعدّ من انسحب بعد رصده («٤ من ٣»).
         (select count(distinct r.booking_id)::int from public.booking_recitals r
           where r.deleted_at is null and r.booking_id in (select q.booking_id from public.fn_slot_queue(s.id) q)),
         w.opens_at, w.closes_at
  from public.booking_slot_executors e
  join public.booking_slots s on s.id = e.slot_id and s.deleted_at is null
  join public.booking_types t on t.id = s.type_id and t.deleted_at is null and t.recital_enabled
  cross join lateral public.fn_recital_window(s.id) w
  where e.user_id = (select auth.uid()) and e.deleted_at is null
    and e.executor_no <= coalesce(s.executors, t.executors)
    and public.fn_has_permission('bookings.recite', s.program_id)
  -- ما لم تنقضِ مهلته أولاً بأقربه، ثم ما مضى بأحدثه.
  order by (w.closes_at < now()),
           case when w.closes_at < now() then -extract(epoch from s.starts_at) else extract(epoch from s.starts_at) end;
$$;

/** حاجزو موعد المسمّع كلهم بمقاديرهم المخطّطة — ومن في دوره أولاً إن كان النوع بالترتيب. */
create function public.fn_reciter_roster(p_slot_id uuid)
returns table (
  booking_id uuid, queue int, executor int, mine boolean, full_name text, registration_no int,
  track_name text, booked_track_id uuid, from_sequence int, to_sequence int, unit_count int
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_no     int := public.fn_slot_reciter_no(p_slot_id);
  v_queued boolean;
begin
  if v_no is null then
    raise exception 'لست مسمّعاً في هذا الموعد' using errcode = '42501';
  end if;
  select t.reception = 'queued' into v_queued
  from public.booking_slots s join public.booking_types t on t.id = s.type_id where s.id = p_slot_id;
  return query
  select b.id, q.queue, q.executor, v_queued and q.executor = v_no, coalesce(pr.full_name, '—'), pa.registration_no,
         coalesce(tr.name, '—'), b.track_id, b.from_sequence, b.to_sequence, b.unit_count
  from public.fn_slot_queue(p_slot_id) q
  join public.bookings b on b.id = q.booking_id
  join public.participants pa on pa.id = b.participant_id
  left join public.profiles pr on pr.user_id = pa.user_id and pr.deleted_at is null
  left join public.tracks tr on tr.id = b.track_id
  order by (v_queued and q.executor = v_no) desc, q.queue;
end;
$$;

/** سطور الرصد في الموعد كلها — للمسمّع والإدارة. ويُعلَّم ما تغيّرت واجباته المرصودة في خطة صاحبه بعده. */
create function public.fn_slot_recitals(p_slot_id uuid)
returns table (
  recital_id uuid, booking_id uuid, from_day int, to_day int, units int, recorded_by uuid, recorder_name text,
  recorded_at timestamptz, plan_changed boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.fn_can_read_recitals(p_slot_id) then
    raise exception 'لا صلاحية لك على هذا الموعد' using errcode = '42501';
  end if;
  return query
  select r.id, r.booking_id, r.from_day, r.to_day, r.units, r.recorded_by, rp.full_name, r.recorded_at,
         r.plan_signature is distinct from public.fn_recital_signature(r.participant_id, r.plan_id, r.from_day, r.to_day)
  from public.booking_recitals r
  join public.bookings b on b.id = r.booking_id and b.slot_id = p_slot_id and b.cancelled_at is null and b.deleted_at is null
  left join public.profiles rp on rp.user_id = r.recorded_by and rp.deleted_at is null
  where r.deleted_at is null
  order by r.recorded_at;
end;
$$;

/**
 * واجبات صاحب الحجز من خطته الحالية، ولكلٍّ ما رُصد عليه في أي موعد — للمسمّع والإدارة.
 * `recital_id` الرصد الذي يغطّيه، و`this_booking` أهو من هذا الحجز.
 */
create function public.fn_booking_duties(p_booking_id uuid)
returns table (
  day_number int, ord_from int, ord_to int, units int, recital_id uuid, this_booking boolean, track_id uuid
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_b record;
begin
  select b.slot_id, b.participant_id into v_b from public.bookings b
  where b.id = p_booking_id and b.cancelled_at is null and b.deleted_at is null;
  if v_b.slot_id is null or not public.fn_can_read_recitals(v_b.slot_id) then
    raise exception 'لا صلاحية لك على هذا الحجز' using errcode = '42501';
  end if;
  return query
  select d.day_number, d.ord_from, d.ord_to, d.units, r.id, r.booking_id = p_booking_id, d.track_id
  from public.fn_participant_duties(v_b.participant_id) d
  left join public.booking_recitals r
    on r.participant_id = v_b.participant_id and r.plan_id = d.plan_id and r.deleted_at is null
   and d.day_number between r.from_day and r.to_day
  order by d.day_number;
end;
$$;

/**
 * مادة البرنامج لعرض مقادير الموعد وواجباته: صيغ الوحدة وأقسامها، ونطاقات المسارات المحجوز بها
 * ومسارات الحاجزين الحالية. للمسمّع المعيَّن أو لمن يقرأ البرنامج — فالمسمّع لا يقرأ جداول المادة.
 */
create function public.fn_recital_material(p_slot_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_program uuid;
begin
  select s.program_id into v_program from public.booking_slots s where s.id = p_slot_id and s.deleted_at is null;
  if v_program is null
     or (public.fn_slot_reciter_no(p_slot_id) is null and not public.fn_has_permission('programs.read', v_program)) then
    raise exception 'لا صلاحية لك على هذا الموعد' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'forms', (select jsonb_build_object(
                'section_label', p.section_label, 'unit_singular', p.unit_singular, 'unit_one', p.unit_one,
                'unit_two', p.unit_two, 'unit_few', p.unit_few, 'unit_many', p.unit_many,
                'registration_prefix', p.registration_prefix)
              from public.programs p where p.id = v_program),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'unit_count', m.unit_count)
                                           order by m.sort_order, m.created_at)
                          from public.material_sections m where m.program_id = v_program and m.deleted_at is null), '[]'::jsonb),
    'ranges', coalesce((select jsonb_agg(jsonb_build_object('track_id', r.track_id, 'from', r.from_sequence,
                                                            'to', r.to_sequence, 'sort_order', r.sort_order))
                        from public.track_content_ranges r
                        where r.deleted_at is null
                          and r.track_id in (
                            select b.track_id from public.bookings b
                            where b.slot_id = p_slot_id and b.cancelled_at is null and b.deleted_at is null
                            union
                            select pa.track_id from public.bookings b join public.participants pa on pa.id = b.participant_id
                            where b.slot_id = p_slot_id and b.cancelled_at is null and b.deleted_at is null
                          )),
                       '[]'::jsonb)
  );
end;
$$;

revoke all on function public.fn_reciter_slots() from public, anon;
revoke all on function public.fn_reciter_roster(uuid) from public, anon;
revoke all on function public.fn_slot_recitals(uuid) from public, anon;
revoke all on function public.fn_booking_duties(uuid) from public, anon;
revoke all on function public.fn_recital_material(uuid) from public, anon;
grant execute on function
  public.fn_reciter_slots(),
  public.fn_reciter_roster(uuid),
  public.fn_slot_recitals(uuid),
  public.fn_booking_duties(uuid),
  public.fn_recital_material(uuid)
to authenticated;

-- ══ ٣ · الكتابة: المسمّع ══

/** رصد المسمّع لمدى واجبات: لأي حاجزٍ قائم في موعده، من أول يومه حتى انقضاء المهلة (`BR-BOOK-05`). */
create function public.fn_record_recital(p_booking_id uuid, p_from_day int, p_to_day int)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slot uuid;
  v_win  record;
  v_id   uuid;
begin
  select b.slot_id into v_slot from public.bookings b
  where b.id = p_booking_id and b.cancelled_at is null and b.deleted_at is null
  for update;
  if v_slot is null or not exists (select 1 from public.fn_slot_queue(v_slot) q where q.booking_id = p_booking_id) then
    raise exception 'الحجز غير موجود أو أُلغي' using errcode = '23514';
  end if;
  if public.fn_slot_reciter_no(v_slot) is null then
    raise exception 'لست مسمّعاً في هذا الموعد' using errcode = '42501';
  end if;
  select * into v_win from public.fn_recital_window(v_slot);
  if now() < v_win.opens_at then
    raise exception 'يُفتح الرصد يوم الموعد' using errcode = '23514';
  end if;
  if now() >= v_win.closes_at then
    raise exception 'انقضت مهلة الرصد — التصحيح للإدارة' using errcode = '23514';
  end if;
  v_id := public.fn_recital_insert(p_booking_id, p_from_day, p_to_day);
  perform public.fn_write_audit('recital_recorded', 'booking_recitals', v_id, null,
    (select to_jsonb(r) from public.booking_recitals r where r.id = v_id));
  return v_id;
end;
$$;

/** تراجع المسمّع عن رصدٍ في موعده — في المهلة نفسها. */
create function public.fn_undo_recital(p_recital_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slot   uuid;
  v_win    record;
  v_before jsonb;
begin
  select b.slot_id into v_slot
  from public.booking_recitals r join public.bookings b on b.id = r.booking_id
  where r.id = p_recital_id and r.deleted_at is null
  for update of r;
  if v_slot is null then
    raise exception 'الرصد غير موجود' using errcode = '23514';
  end if;
  if public.fn_slot_reciter_no(v_slot) is null then
    raise exception 'لست مسمّعاً في هذا الموعد' using errcode = '42501';
  end if;
  select * into v_win from public.fn_recital_window(v_slot);
  if now() >= v_win.closes_at then
    raise exception 'انقضت مهلة الرصد — التصحيح للإدارة' using errcode = '23514';
  end if;
  select to_jsonb(r) into v_before from public.booking_recitals r where r.id = p_recital_id;
  update public.booking_recitals set deleted_at = now(), deleted_by = (select auth.uid()) where id = p_recital_id;
  perform public.fn_write_audit('recital_undone', 'booking_recitals', p_recital_id, v_before, null);
end;
$$;

revoke all on function public.fn_record_recital(uuid, int, int) from public, anon;
revoke all on function public.fn_undo_recital(uuid) from public, anon;
grant execute on function public.fn_record_recital(uuid, int, int), public.fn_undo_recital(uuid) to authenticated;

-- ══ ٤ · دوال الإدارة ══

/** من يحمل `bookings.recite` على البرنامج — مرشّحو التعيين. */
create function public.fn_booking_reciter_candidates(p_program_id uuid)
returns table (user_id uuid, full_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.fn_has_permission('programs.write', p_program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  return query
    select distinct ur.user_id, pr.full_name
    from public.user_roles ur
    join public.roles ro on ro.id = ur.role_id and ro.deleted_at is null
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.deleted_at is null
    join public.profiles pr on pr.user_id = ur.user_id and pr.deleted_at is null
    where ur.deleted_at is null and rp.permission_code = 'bookings.recite'
      and (ur.scope_program_id is null or ur.scope_program_id = p_program_id)
    order by pr.full_name;
end;
$$;

/** المسمّعون المعيَّنون في مواعيد البرنامج بأسمائهم — للكشف. */
create function public.fn_booking_slot_reciters(p_program_id uuid)
returns table (slot_id uuid, executor_no int, user_id uuid, full_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.fn_has_permission('programs.read', p_program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  return query
    select e.slot_id, e.executor_no, e.user_id, coalesce(pr.full_name, '—')
    from public.booking_slot_executors e
    left join public.profiles pr on pr.user_id = e.user_id and pr.deleted_at is null
    where e.program_id = p_program_id and e.deleted_at is null
    order by e.slot_id, e.executor_no;
end;
$$;

/**
 * تعيين مسمّعٍ برقم منفّذ في موعد، أو إخلاء الرقم بفارغ. والحساب قائمٌ يحمل `bookings.recite` على البرنامج،
 * ومن كان معيَّناً برقمٍ آخر في الموعد نفسه يُنقل إليه.
 */
create function public.fn_set_slot_reciter(p_slot_id uuid, p_executor_no int, p_user_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slot   record;
  v_before jsonb;
begin
  select s.id, s.program_id, coalesce(s.executors, t.executors) as executors into v_slot
  from public.booking_slots s join public.booking_types t on t.id = s.type_id
  where s.id = p_slot_id and s.deleted_at is null;
  if v_slot.id is null then
    raise exception 'الموعد غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_slot.program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if p_executor_no is null or p_executor_no < 1 or p_executor_no > v_slot.executors then
    raise exception 'رقم المنفّذ خارج عدد منفّذي الموعد (%)', v_slot.executors using errcode = '23514';
  end if;
  if p_user_id is not null and not exists (
    select 1 from public.user_roles ur
    join public.roles ro on ro.id = ur.role_id and ro.deleted_at is null
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.deleted_at is null
    join public.profiles pr on pr.user_id = ur.user_id and pr.deleted_at is null
    where ur.user_id = p_user_id and ur.deleted_at is null and rp.permission_code = 'bookings.recite'
      and (ur.scope_program_id is null or ur.scope_program_id = v_slot.program_id)
  ) then
    raise exception 'هذا الحساب لا يحمل صلاحية التسميع — امنحه دوراً بها أولاً' using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('booking_slot:' || p_slot_id::text, 0));
  select coalesce(jsonb_agg(jsonb_build_object('executor_no', e.executor_no, 'user_id', e.user_id)), '[]'::jsonb)
    into v_before from public.booking_slot_executors e where e.slot_id = p_slot_id and e.deleted_at is null;

  update public.booking_slot_executors set deleted_at = now()
  where slot_id = p_slot_id and deleted_at is null
    and (executor_no = p_executor_no or user_id = p_user_id);
  if p_user_id is not null then
    insert into public.booking_slot_executors (slot_id, program_id, executor_no, user_id)
    values (p_slot_id, v_slot.program_id, p_executor_no, p_user_id);
  end if;

  perform public.fn_write_audit('booking_reciter_set', 'booking_slots', p_slot_id, v_before,
    jsonb_build_object('executor_no', p_executor_no, 'user_id', p_user_id));
end;
$$;

/** حارس الإدارة على رصد حجز: صلاحيتها، ونوعٌ برصد، ويوم الموعد قد بدأ، وسببٌ مكتوب. يعيد السبب منقّحاً. */
create function public.fn_admin_recital_guard(p_booking_id uuid, p_reason text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_b      record;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select b.slot_id, b.program_id, t.recital_enabled into v_b
  from public.bookings b join public.booking_types t on t.id = b.type_id
  where b.id = p_booking_id and b.cancelled_at is null and b.deleted_at is null
  for update of b;
  if v_b.slot_id is null then
    raise exception 'الحجز غير موجود أو أُلغي' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_b.program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if not v_b.recital_enabled then
    raise exception 'نوع الحجز بلا رصد تسميع' using errcode = '23514';
  end if;
  if now() < (select w.opens_at from public.fn_recital_window(v_b.slot_id) w) then
    raise exception 'يُفتح الرصد يوم الموعد' using errcode = '23514';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'اكتب سبب التصحيح' using errcode = '23514';
  end if;
  return left(v_reason, 300);
end;
$$;
revoke all on function public.fn_admin_recital_guard(uuid, text) from public, anon, authenticated;

/** رصد الإدارة لمدى واجبات في أي وقتٍ من يوم الموعد فما بعده — بسببٍ في سجل التدقيق (`BR-BOOK-05`). */
create function public.fn_admin_record_recital(p_booking_id uuid, p_from_day int, p_to_day int, p_reason text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := public.fn_admin_recital_guard(p_booking_id, p_reason);
  v_id     uuid;
begin
  v_id := public.fn_recital_insert(p_booking_id, p_from_day, p_to_day);
  perform public.fn_write_audit('recital_corrected', 'booking_recitals', v_id, null,
    (select to_jsonb(r) from public.booking_recitals r where r.id = v_id) || jsonb_build_object('reason', v_reason));
  return v_id;
end;
$$;

/** حذف الإدارة لرصدٍ — بسببٍ في سجل التدقيق. */
create function public.fn_admin_undo_recital(p_recital_id uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_booking uuid;
  v_reason  text;
  v_before  jsonb;
begin
  select r.booking_id into v_booking from public.booking_recitals r where r.id = p_recital_id and r.deleted_at is null;
  if v_booking is null then
    raise exception 'الرصد غير موجود' using errcode = '23514';
  end if;
  v_reason := public.fn_admin_recital_guard(v_booking, p_reason);
  select to_jsonb(r) into v_before from public.booking_recitals r where r.id = p_recital_id;
  update public.booking_recitals set deleted_at = now(), deleted_by = (select auth.uid())
  where id = p_recital_id and deleted_at is null;
  perform public.fn_write_audit('recital_corrected', 'booking_recitals', p_recital_id, v_before,
    jsonb_build_object('reason', v_reason, 'undone', true));
end;
$$;

revoke all on function public.fn_booking_reciter_candidates(uuid) from public, anon;
revoke all on function public.fn_booking_slot_reciters(uuid) from public, anon;
revoke all on function public.fn_set_slot_reciter(uuid, int, uuid) from public, anon;
revoke all on function public.fn_admin_record_recital(uuid, int, int, text) from public, anon;
revoke all on function public.fn_admin_undo_recital(uuid, text) from public, anon;
grant execute on function
  public.fn_booking_reciter_candidates(uuid),
  public.fn_booking_slot_reciters(uuid),
  public.fn_set_slot_reciter(uuid, int, uuid),
  public.fn_admin_record_recital(uuid, int, int, text),
  public.fn_admin_undo_recital(uuid, text)
to authenticated;

-- ══ ٥ · حفظ النوع بإعداداته الجديدة ══
-- يتغيّر توقيعها، فتُستبدل. والمعاملات الجديدة اختيارية: فارغها يُبقي القائم (أو الافتراض في نوعٍ جديد)،
-- فيعمل الكود السابق بين تطبيق الهجرة ورفع الكود الجديد دون أن يمسّ الإعدادات الجديدة.

drop function if exists public.fn_save_booking_type(uuid, uuid, text, text, boolean, public.booking_mode, int, int, uuid[], boolean, int, int);
create function public.fn_save_booking_type(
  p_program_id         uuid,
  p_id                 uuid,
  p_name               text,
  p_description        text,
  p_visible            boolean,
  p_mode               public.booking_mode,
  p_quota              int,
  p_cutoff_hours       int,
  p_track_ids          uuid[],
  p_range_enabled      boolean,
  p_range_max_units    int,
  p_executors          int,
  p_reception          public.booking_reception default null,
  p_recital_enabled    boolean default null,
  p_recital_edit_hours int default null
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
  v_id     uuid := p_id;
  v_tracks uuid[] := case when cardinality(coalesce(p_track_ids, '{}')) = 0 then null else p_track_ids end;
begin
  if not public.fn_has_permission('programs.write', p_program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if v_tracks is not null and exists (
    select 1 from unnest(v_tracks) as x(track_id)
    where not exists (
      select 1 from public.tracks tr where tr.id = x.track_id and tr.program_id = p_program_id and tr.deleted_at is null
    )
  ) then
    raise exception 'مسارٌ مختار ليس من مسارات البرنامج' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.booking_types (program_id, name, description, visible, mode, quota, cutoff_hours, track_ids,
                                      range_enabled, range_max_units, executors, sort_order,
                                      reception, recital_enabled, recital_edit_hours)
    values (p_program_id, btrim(p_name), coalesce(btrim(p_description), ''), p_visible, p_mode, p_quota, p_cutoff_hours,
            v_tracks, p_range_enabled, case when p_range_enabled then p_range_max_units end, p_executors,
            coalesce((select max(sort_order) + 1 from public.booking_types where program_id = p_program_id), 0),
            coalesce(p_reception, 'queued'), coalesce(p_recital_enabled, false), coalesce(p_recital_edit_hours, 24))
    returning id into v_id;
  else
    select to_jsonb(t) into v_before from public.booking_types t
    where t.id = v_id and t.program_id = p_program_id and t.deleted_at is null
    for update;
    if v_before is null then
      raise exception 'نوع الحجز غير موجود' using errcode = '23514';
    end if;
    -- إطفاء الرصد يحبس الحجوزات المرصودة: لا تُلغى ولا يصحّحها أحد. فالإيقاف بسحب صلاحية المسمّعين.
    if (v_before ->> 'recital_enabled')::boolean and p_recital_enabled is false and exists (
      select 1 from public.booking_recitals r join public.bookings b on b.id = r.booking_id
      where b.type_id = v_id and r.deleted_at is null
    ) then
      raise exception 'في النوع رصدٌ قائم فلا يُطفأ رصد التسميع — للإيقاف اسحب صلاحية التسميع من المسمّعين' using errcode = '23514';
    end if;
    update public.booking_types
    set name = btrim(p_name), description = coalesce(btrim(p_description), ''), visible = p_visible, mode = p_mode,
        quota = p_quota, cutoff_hours = p_cutoff_hours, track_ids = v_tracks, range_enabled = p_range_enabled,
        range_max_units = case when p_range_enabled then p_range_max_units end, executors = p_executors,
        reception = coalesce(p_reception, reception), recital_enabled = coalesce(p_recital_enabled, recital_enabled),
        recital_edit_hours = coalesce(p_recital_edit_hours, recital_edit_hours)
    where id = v_id;
  end if;

  perform public.fn_write_audit('booking_type_saved', 'booking_types', v_id, v_before,
    (select to_jsonb(t) from public.booking_types t where t.id = v_id));
  return v_id;
end;
$$;

revoke all on function public.fn_save_booking_type(uuid, uuid, text, text, boolean, public.booking_mode, int, int, uuid[], boolean, int, int, public.booking_reception, boolean, int) from public, anon;
grant execute on function public.fn_save_booking_type(uuid, uuid, text, text, boolean, public.booking_mode, int, int, uuid[], boolean, int, int, public.booking_reception, boolean, int) to authenticated;

-- ══ ٦ · الأرشفة: لا يُحجب رصدٌ عن مسمّعيه ولا عن تصحيح الإدارة ══
-- كان الموعد يُمنع قبل بدئه وحده، فيُؤرشف موعدٌ جارٍ ويُحجب رصده (المراجعة المستقلة ٧). والموعد المؤرشف
-- بعد مهلته يُخفي كشفه فلا يُصحَّح رصده (المراجعة الثانية ٣):
-- · موعدٌ فيه حاجزون: لا يُؤرشف في نوعٍ برصد أبداً، ولا في غيره قبل انقضاء مهلته.
-- · والنوع كذلك على مواعيده (المراجعة الثانية ٤).

create or replace function public.fn_archive_booking_slot(p_slot_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slot record;
begin
  select s.id, s.program_id, t.recital_enabled into v_slot
  from public.booking_slots s join public.booking_types t on t.id = s.type_id
  where s.id = p_slot_id and s.deleted_at is null;
  if v_slot.id is null then
    raise exception 'الموعد غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_slot.program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booking_slot:' || p_slot_id::text, 0));
  if exists (select 1 from public.fn_slot_queue(p_slot_id)) then
    if v_slot.recital_enabled then
      raise exception 'في الموعد حاجزون ونوعه برصد التسميع، فيبقى كشفه للتصحيح — ألغِ حجوزاتهم أولاً إن لزم' using errcode = '23514';
    end if;
    if now() < (select w.closes_at from public.fn_recital_window(p_slot_id) w) then
      raise exception 'في الموعد حاجزون ولم تنقضِ مهلته — ألغِ حجوزاتهم أولاً' using errcode = '23514';
    end if;
  end if;
  update public.booking_slots set deleted_at = now() where id = p_slot_id;
  perform public.fn_write_audit('booking_slot_archived', 'booking_slots', p_slot_id, null, null);
end;
$$;

revoke all on function public.fn_archive_booking_slot(uuid) from public, anon;
grant execute on function public.fn_archive_booking_slot(uuid) to authenticated;

create or replace function public.fn_archive_booking_type(p_type_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_type record;
begin
  select t.id, t.program_id, t.recital_enabled into v_type
  from public.booking_types t where t.id = p_type_id and t.deleted_at is null
  for update;
  if v_type.id is null then
    raise exception 'نوع الحجز غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_type.program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.booking_slots s
    where s.type_id = p_type_id and s.deleted_at is null
      and (v_type.recital_enabled or now() < (select w.closes_at from public.fn_recital_window(s.id) w))
      and exists (select 1 from public.fn_slot_queue(s.id))
  ) then
    raise exception 'للنوع مواعيد فيها حاجزون لم ينقضِ أمرها — ألغِ حجوزاتها أولاً' using errcode = '23514';
  end if;
  update public.booking_types set deleted_at = now() where id = p_type_id;
  perform public.fn_write_audit('booking_type_archived', 'booking_types', p_type_id, null, null);
end;
$$;

revoke all on function public.fn_archive_booking_type(uuid) from public, anon;
grant execute on function public.fn_archive_booking_type(uuid) to authenticated;

-- ══ ٧ · حجوزات المشارك: الاستقبال ورصده معها ══
-- يتغيّر شكل ما تعيده، فتُستبدل.

drop function if exists public.fn_my_bookings(uuid);
create function public.fn_my_bookings(p_participant_id uuid)
returns table (
  booking_id uuid, type_id uuid, type_name text, mode public.booking_mode, range_enabled boolean,
  slot_id uuid, starts_at timestamptz, duration_minutes int, place text,
  from_sequence int, to_sequence int, unit_count int, queue int, closes_at timestamptz,
  reception public.booking_reception, recital_enabled boolean, recital_closes_at timestamptz, recitals jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.participants pa where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null
  ) then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;

  return query
  select b.id, t.id, t.name, t.mode, t.range_enabled, s.id, s.starts_at, s.duration_minutes, s.place,
         b.from_sequence, b.to_sequence, b.unit_count,
         (select q.queue from public.fn_slot_queue(s.id) q where q.booking_id = b.id),
         s.starts_at - make_interval(hours => t.cutoff_hours),
         t.reception, t.recital_enabled, w.closes_at,
         coalesce((select jsonb_agg(jsonb_build_object('from_day', r.from_day, 'to_day', r.to_day, 'units', r.units)
                                    order by r.from_day)
                   from public.booking_recitals r where r.booking_id = b.id and r.deleted_at is null), '[]'::jsonb)
  from public.bookings b
  join public.booking_slots s on s.id = b.slot_id
  join public.booking_types t on t.id = b.type_id
  cross join lateral public.fn_recital_window(s.id) w
  -- والموعد المؤرشف يبقى: الحجز فيه محسوبٌ من رصيده، فيراه.
  where b.participant_id = p_participant_id and b.cancelled_at is null and b.deleted_at is null
  order by s.starts_at;
end;
$$;

revoke all on function public.fn_my_bookings(uuid) from public, anon;
grant execute on function public.fn_my_bookings(uuid) to authenticated;

-- ══ ٨ · الحجز المرصود لا يُلغى ولا يُعدَّل ولا يُنقل حتى يُحذف رصده ══
-- يحرس كل الطرق معاً: إلغاء المشارك والإدارة، وتعديل المقدار، والنقل (المراجعة المستقلة ٤).

create function public.fn_guard_recited_booking()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.cancelled_at is distinct from old.cancelled_at
      or new.slot_id is distinct from old.slot_id
      or new.from_sequence is distinct from old.from_sequence
      or new.to_sequence is distinct from old.to_sequence
      or new.deleted_at is distinct from old.deleted_at)
     and exists (select 1 from public.booking_recitals r where r.booking_id = old.id and r.deleted_at is null) then
    raise exception 'رُصد تسميعٌ في هذا الحجز — يُحذف رصده أولاً' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_guard_recited_booking() from public, anon, authenticated;

create trigger trg_bookings_recited before update on public.bookings
  for each row execute function public.fn_guard_recited_booking();

-- ══ ٩ · إنقاص عدد المنفّذين يُخلي تعيين ما فوقه ══
-- الرقم فوق العدد لا يمنح شيئاً (`fn_slot_reciter_no`)، لكنه يعود صامتاً إن رُفع العدد بعدُ. فيُخلى عند الإنقاص.

create function public.fn_clear_stale_reciters()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'booking_types' then
    update public.booking_slot_executors e set deleted_at = now()
    from public.booking_slots s
    where s.id = e.slot_id and s.type_id = new.id and s.executors is null
      and e.deleted_at is null and e.executor_no > new.executors;
  else
    update public.booking_slot_executors e set deleted_at = now()
    where e.slot_id = new.id and e.deleted_at is null
      and e.executor_no > coalesce(new.executors, (select t.executors from public.booking_types t where t.id = new.type_id));
  end if;
  return null;
end;
$$;
revoke all on function public.fn_clear_stale_reciters() from public, anon, authenticated;

create trigger trg_booking_types_stale_reciters after update of executors on public.booking_types
  for each row when (new.executors < old.executors) execute function public.fn_clear_stale_reciters();
create trigger trg_booking_slots_stale_reciters after update of executors on public.booking_slots
  for each row when (new.executors is distinct from old.executors) execute function public.fn_clear_stale_reciters();
