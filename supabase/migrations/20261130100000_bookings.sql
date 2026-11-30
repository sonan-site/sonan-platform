-- حجز المواعيد (adr/0065) — الدفعة الأولى.
--
-- ميزةٌ عامة: تعرّف الإدارة لكل برنامج «نوع حجز» (جلسات التسميع أولها) ومواعيده، ويحجز المشارك
-- بنفسه في حدود رصيده وسعة الموعد ومهلة إغلاقه، ويختار مقداره من مادة مساره إن فُعّل الحقل.
--
-- ١ · الدور والمنفّذ **مشتقّان لا مخزّنان**: الدور ترتيب الحجز بين الحجوزات القائمة في الموعد،
--     والمنفّذ بالتناوب عليه. فالإلغاء يعيد الترقيم والتوزيع بلا كتابةٍ ولا سباق.
-- ٢ · «القائم» يُعرَّف مرة (`fn_slot_queue`): غير ملغى، وصاحبه مشاركٌ قائم يتبع خطته.
--     وعليه تقوم السعة والدور والكشف. والرصيد يحسب كل حجزٍ غير ملغى (والغائب منه).
-- ٣ · المقدار بالرقم المتصل في البرنامج (كـ`track_content_ranges`)، ويُتحقَّق برتبته في المسار،
--     وعدد وحداته = رتبة النهاية − رتبة البداية + ١ — فلا تُحسب فجوة مسارٍ غير متصل.
--     ويُلتقط مسار المشارك وعدد الوحدات عند الحجز، فلا يضيع المقدار إن نُقل إلى مسارٍ آخر.
-- ٤ · الكتابة كلها بدوال: المشارك (`fn_book_slot` · `fn_cancel_booking` · `fn_change_booking_range`
--     · `fn_move_booking`) والإدارة (`fn_save_booking_type` · `fn_save_booking_slot` · الأرشفة ·
--     `fn_admin_cancel_booking`). والجداول للقراءة بـ`programs.read` وحدها.
--
-- تراجع: نعم — SQL التراجع في adr/0065.

-- ══ البنية ══
create type public.booking_mode as enum ('in_person', 'remote');

create table public.booking_types (
  id              uuid primary key default gen_random_uuid(),
  program_id      uuid not null references public.programs (id) on delete restrict,
  name            text not null,
  description     text not null default '',
  visible         boolean not null default false,
  mode            public.booking_mode not null default 'in_person',
  quota           int,
  cutoff_hours    int not null default 24,
  track_ids       uuid[],
  range_enabled   boolean not null default false,
  range_max_units int,
  executors       int not null default 1,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  constraint uq_booking_types_program unique (id, program_id),
  constraint chk_booking_types_name check (char_length(btrim(name)) between 2 and 80),
  constraint chk_booking_types_description check (char_length(description) <= 500),
  constraint chk_booking_types_quota check (quota is null or quota between 1 and 100),
  constraint chk_booking_types_cutoff check (cutoff_hours between 0 and 720),
  constraint chk_booking_types_tracks check (track_ids is null or cardinality(track_ids) > 0),
  constraint chk_booking_types_range_max check (range_max_units is null or range_max_units > 0),
  constraint chk_booking_types_executors check (executors between 1 and 20)
);

comment on table public.booking_types is
  'adr/0065 | نوع حجز في برنامج (جلسات التسميع…): رصيده ومهلة إغلاقه ومن يحقّ له وحقل المقدار وعدد المنفّذين.';
comment on column public.booking_types.track_ids is
  'adr/0065 | المسارات المؤهّلة. فارغ = كل مسارات البرنامج.';

create index idx_booking_types_program on public.booking_types (program_id, sort_order) where deleted_at is null;
create trigger trg_booking_types_updated_at before update on public.booking_types
  for each row execute function public.fn_set_updated_at();
alter table public.booking_types enable row level security;

create table public.booking_slots (
  id               uuid primary key default gen_random_uuid(),
  type_id          uuid not null,
  program_id       uuid not null,
  starts_at        timestamptz not null,
  duration_minutes int not null default 120,
  place            text not null,
  capacity         int not null,
  executors        int,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint fk_booking_slots_type foreign key (type_id, program_id)
    references public.booking_types (id, program_id) on delete restrict,
  constraint uq_booking_slots_type unique (id, type_id, program_id),
  constraint chk_booking_slots_duration check (duration_minutes between 5 and 1440),
  constraint chk_booking_slots_place check (char_length(btrim(place)) between 2 and 300),
  constraint chk_booking_slots_capacity check (capacity between 1 and 1000),
  constraint chk_booking_slots_executors check (executors is null or executors between 1 and 20)
);

comment on table public.booking_slots is
  'adr/0065 | موعدٌ في نوع حجز: وقته ومدته ومكانه أو رابطه وسعته. والمنفّذون فارغاً يرثون النوع.';

create index idx_booking_slots_type on public.booking_slots (type_id, starts_at) where deleted_at is null;
create trigger trg_booking_slots_updated_at before update on public.booking_slots
  for each row execute function public.fn_set_updated_at();
alter table public.booking_slots enable row level security;

create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  slot_id        uuid not null,
  type_id        uuid not null,
  program_id     uuid not null,
  participant_id uuid not null references public.participants (id) on delete restrict,
  track_id       uuid references public.tracks (id) on delete restrict,
  from_sequence  int,
  to_sequence    int,
  unit_count     int,
  booked_at      timestamptz not null default now(),
  cancelled_at   timestamptz,
  cancelled_by   uuid references auth.users (id) on delete set null,
  cancel_reason  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint fk_bookings_slot foreign key (slot_id, type_id, program_id)
    references public.booking_slots (id, type_id, program_id) on delete restrict,
  constraint chk_bookings_range check (
    (from_sequence is null and to_sequence is null and unit_count is null)
    or (from_sequence > 0 and to_sequence > 0 and unit_count > 0)
  ),
  constraint chk_bookings_reason check (cancel_reason is null or char_length(cancel_reason) <= 300)
);

comment on table public.bookings is
  'adr/0065 | حجز مشاركٍ في موعد. الإلغاء حالةٌ لا حذف. الدور والمنفّذ مشتقّان (fn_slot_queue).';
comment on column public.bookings.track_id is
  'adr/0065 | مسار المشارك لحظة الحجز أو آخر تعديلٍ لمقداره — يعلّم الكشف من تغيّر مساره بعدها.';

-- لا يحجز المشارك الموعد نفسه مرتين.
create unique index uq_bookings_slot_participant on public.bookings (slot_id, participant_id)
  where cancelled_at is null and deleted_at is null;
create index idx_bookings_slot on public.bookings (slot_id, booked_at) where cancelled_at is null and deleted_at is null;
create index idx_bookings_participant on public.bookings (participant_id, type_id) where deleted_at is null;
create trigger trg_bookings_updated_at before update on public.bookings
  for each row execute function public.fn_set_updated_at();
alter table public.bookings enable row level security;

-- ══ السياسات ══
-- القراءة للإدارة بصلاحية البرنامج. والمشارك يقرأ بدواله، والكتابة كلها بالدوال.
create policy booking_types_read on public.booking_types
  for select to authenticated
  using ((select public.fn_has_permission('programs.read', program_id)));
create policy booking_slots_read on public.booking_slots
  for select to authenticated
  using ((select public.fn_has_permission('programs.read', program_id)));
-- الحجز يحمل مشاركاً ومقداره: يلزمه قراءة المشاركين كالكشف.
create policy bookings_read on public.bookings
  for select to authenticated
  using ((select public.fn_has_permission('programs.read', program_id))
         and (select public.fn_has_permission('participants.read', program_id)));

-- ══ المنح ══
revoke all on public.booking_types, public.booking_slots, public.bookings from anon, authenticated, service_role;
grant select on public.booking_types, public.booking_slots, public.bookings to authenticated;

-- ══ ١ · القائم والدور ══

/** الحجوزات القائمة في موعدٍ بدورها ومنفّذها: الدور بأسبقية الحجز، والمنفّذ بالتناوب عليه (`BR-BOOK-01`). */
create function public.fn_slot_queue(p_slot_id uuid)
returns table (booking_id uuid, participant_id uuid, queue int, executor int)
language sql stable security definer set search_path = ''
as $$
  with slot as (
    select s.id, coalesce(s.executors, t.executors) as executors
    from public.booking_slots s
    join public.booking_types t on t.id = s.type_id
    where s.id = p_slot_id
  ),
  live as (
    select b.id, b.participant_id,
           (row_number() over (order by b.booked_at, b.id))::int as queue
    from public.bookings b
    join public.participants pa on pa.id = b.participant_id
    where b.slot_id = p_slot_id
      and b.cancelled_at is null and b.deleted_at is null
      and pa.deleted_at is null and public.fn_follows_plan(pa.status)
  )
  select l.id, l.participant_id, l.queue, ((l.queue - 1) % s.executors) + 1
  from live l cross join slot s
  order by l.queue;
$$;

revoke all on function public.fn_slot_queue(uuid) from public, anon, authenticated;

-- ══ ٢ · الحجز (داخلية) ══

/**
 * يتحقق من حجزٍ ويُدرجه (`BR-BOOK-02`) — تستدعيها دوال المشارك بعد التحقق من الملكية، تحت قفل (المشارك، النوع)
 * ثم قفل الموعد. `p_exclude` حجزٌ يُنقل: لا يُحسب في الرصيد ولا التكرار.
 */
create function public.fn_booking_place(
  p_participant_id uuid,
  p_slot_id        uuid,
  p_from           int,
  p_to             int,
  p_exclude        uuid default null
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_pa      record;
  v_slot    record;
  v_count   int;
  v_ord_from int;
  v_ord_to   int;
  v_units   int;
  v_id      uuid;
begin
  select pa.id, pa.program_id, pa.track_id, pa.status into v_pa
  from public.participants pa
  where pa.id = p_participant_id and pa.deleted_at is null;
  if v_pa.id is null or not public.fn_follows_plan(v_pa.status) then
    raise exception 'مشاركتك لا تسمح بالحجز الآن' using errcode = '23514';
  end if;

  select s.id, s.type_id, s.program_id, s.starts_at, s.capacity, t.name as type_name, t.visible, t.quota,
         t.cutoff_hours, t.track_ids, t.range_enabled, t.range_max_units, t.deleted_at as type_deleted, s.deleted_at
    into v_slot
  from public.booking_slots s
  join public.booking_types t on t.id = s.type_id
  where s.id = p_slot_id;

  if v_slot.id is null or v_slot.deleted_at is not null or v_slot.type_deleted is not null
     or not v_slot.visible or v_slot.program_id <> v_pa.program_id then
    raise exception 'هذا الموعد غير متاح' using errcode = '23514';
  end if;
  if v_slot.track_ids is not null and (v_pa.track_id is null or not (v_pa.track_id = any (v_slot.track_ids))) then
    raise exception 'هذا الموعد ليس لمسارك' using errcode = '23514';
  end if;
  if now() >= v_slot.starts_at - make_interval(hours => v_slot.cutoff_hours) then
    raise exception 'أُغلق الحجز في هذا الموعد' using errcode = '23514';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.slot_id = p_slot_id and b.participant_id = p_participant_id
      and b.cancelled_at is null and b.deleted_at is null
      and b.id is distinct from p_exclude
  ) then
    raise exception 'حجزتَ هذا الموعد من قبل' using errcode = '23514';
  end if;

  select count(*)::int into v_count from public.fn_slot_queue(p_slot_id) q where q.booking_id is distinct from p_exclude;
  if v_count >= v_slot.capacity then
    raise exception 'اكتمل هذا الموعد' using errcode = '23514';
  end if;

  if v_slot.quota is not null then
    select count(*)::int into v_count
    from public.bookings b
    where b.participant_id = p_participant_id and b.type_id = v_slot.type_id
      and b.cancelled_at is null and b.deleted_at is null
      and b.id is distinct from p_exclude;
    if v_count >= v_slot.quota then
      raise exception 'استنفدتَ رصيدك في «%» (% مواعيد)', v_slot.type_name, v_slot.quota using errcode = '23514';
    end if;
  end if;

  if v_slot.range_enabled then
    if p_from is null or p_to is null then
      raise exception 'حدّد المقدار: من وحدةٍ إلى وحدة' using errcode = '23514';
    end if;
    if v_pa.track_id is null then
      raise exception 'لا مسار لك تُختار منه وحدات' using errcode = '23514';
    end if;
    v_ord_from := public.fn_track_ordinal_of(v_pa.track_id, p_from);
    v_ord_to := public.fn_track_ordinal_of(v_pa.track_id, p_to);
    if v_ord_from is null or v_ord_to is null then
      raise exception 'المقدار خارج مادة مسارك' using errcode = '23514';
    end if;
    if v_ord_from > v_ord_to then
      raise exception 'بداية المقدار بعد نهايته' using errcode = '23514';
    end if;
    v_units := v_ord_to - v_ord_from + 1;
    if v_slot.range_max_units is not null and v_units > v_slot.range_max_units then
      raise exception 'المقدار أكبر من الحدّ: % وحدة على الأكثر', v_slot.range_max_units using errcode = '23514';
    end if;
  end if;

  insert into public.bookings (slot_id, type_id, program_id, participant_id, track_id, from_sequence, to_sequence, unit_count)
  values (
    p_slot_id, v_slot.type_id, v_slot.program_id, p_participant_id, v_pa.track_id,
    case when v_slot.range_enabled then p_from end,
    case when v_slot.range_enabled then p_to end,
    v_units
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.fn_booking_place(uuid, uuid, int, int, uuid) from public, anon, authenticated;

/** قفل (المشارك، النوع) ثم قفل الموعد — بهذا الترتيب دائماً. */
create function public.fn_booking_lock(p_participant_id uuid, p_type_id uuid, p_slot_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('booking_quota:' || p_participant_id::text || ':' || p_type_id::text, 0));
  if p_slot_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('booking_slot:' || p_slot_id::text, 0));
  end if;
end;
$$;

revoke all on function public.fn_booking_lock(uuid, uuid, uuid) from public, anon, authenticated;

/** الحجز القائم الذي يملكه المستدعي، مقفولاً — مع موعده ونوعه ومهلة إغلاقه. يرفض غيره والملغى. */
create function public.fn_my_booking_row(p_booking_id uuid)
returns table (id uuid, participant_id uuid, slot_id uuid, type_id uuid, closes_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'سجّل الدخول أولاً' using errcode = '42501';
  end if;
  return query
  select b.id, b.participant_id, b.slot_id, b.type_id, s.starts_at - make_interval(hours => t.cutoff_hours)
  from public.bookings b
  join public.participants pa on pa.id = b.participant_id
  join public.booking_slots s on s.id = b.slot_id
  join public.booking_types t on t.id = b.type_id
  where b.id = p_booking_id and pa.user_id = v_uid and pa.deleted_at is null
    and b.cancelled_at is null and b.deleted_at is null
  -- قفل الصف: إلغاءٌ ونقلٌ متزامنان على الحجز نفسه لا يمرّان معاً — الثاني يجده ملغى فيُرفض.
  for update of b;
  if not found then
    raise exception 'لا حجز لك بهذا المعرّف' using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.fn_my_booking_row(uuid) from public, anon, authenticated;

-- ══ ٣ · دوال المشارك ══

create function public.fn_book_slot(p_participant_id uuid, p_slot_id uuid, p_from int default null, p_to int default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_type uuid;
begin
  if v_uid is null then
    raise exception 'سجّل الدخول أولاً' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.participants pa where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null
  ) then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;
  select s.type_id into v_type from public.booking_slots s where s.id = p_slot_id;
  if v_type is null then
    raise exception 'هذا الموعد غير متاح' using errcode = '23514';
  end if;
  perform public.fn_booking_lock(p_participant_id, v_type, p_slot_id);
  return public.fn_booking_place(p_participant_id, p_slot_id, p_from, p_to, null);
end;
$$;

create function public.fn_cancel_booking(p_booking_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_row record;
begin
  select * into v_row from public.fn_my_booking_row(p_booking_id);
  if now() >= v_row.closes_at then
    raise exception 'انتهى وقت الإلغاء — راجع الإدارة' using errcode = '23514';
  end if;
  update public.bookings
  set cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = p_booking_id and cancelled_at is null;
  if not found then
    raise exception 'الحجز أُلغي من قبل' using errcode = '23514';
  end if;
end;
$$;

create function public.fn_change_booking_range(p_booking_id uuid, p_from int, p_to int)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_row      record;
  v_track    uuid;
  v_enabled  boolean;
  v_max      int;
  v_ord_from int;
  v_ord_to   int;
  v_units    int;
begin
  select * into v_row from public.fn_my_booking_row(p_booking_id);
  if now() >= v_row.closes_at then
    raise exception 'انتهى وقت التعديل — راجع الإدارة' using errcode = '23514';
  end if;
  perform public.fn_booking_lock(v_row.participant_id, v_row.type_id, null);

  select t.range_enabled, t.range_max_units into v_enabled, v_max from public.booking_types t where t.id = v_row.type_id;
  if not v_enabled then
    raise exception 'لا مقدار في هذا النوع' using errcode = '23514';
  end if;
  select pa.track_id into v_track from public.participants pa where pa.id = v_row.participant_id;
  if p_from is null or p_to is null or v_track is null then
    raise exception 'حدّد المقدار: من وحدةٍ إلى وحدة' using errcode = '23514';
  end if;
  v_ord_from := public.fn_track_ordinal_of(v_track, p_from);
  v_ord_to := public.fn_track_ordinal_of(v_track, p_to);
  if v_ord_from is null or v_ord_to is null then
    raise exception 'المقدار خارج مادة مسارك' using errcode = '23514';
  end if;
  if v_ord_from > v_ord_to then
    raise exception 'بداية المقدار بعد نهايته' using errcode = '23514';
  end if;
  v_units := v_ord_to - v_ord_from + 1;
  if v_max is not null and v_units > v_max then
    raise exception 'المقدار أكبر من الحدّ: % وحدة على الأكثر', v_max using errcode = '23514';
  end if;

  update public.bookings
  set from_sequence = p_from, to_sequence = p_to, unit_count = v_units, track_id = v_track
  where id = p_booking_id;
end;
$$;

/** نقل الحجز إلى موعدٍ آخر من نوعه — ذرّياً: إن رُفض الجديد بقي القديم. ويأخذ آخر دورٍ في الجديد. */
create function public.fn_move_booking(p_booking_id uuid, p_slot_id uuid, p_from int default null, p_to int default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_row  record;
  v_type uuid;
  v_id   uuid;
begin
  select * into v_row from public.fn_my_booking_row(p_booking_id);
  if v_row.slot_id = p_slot_id then
    raise exception 'هذا موعدك نفسه' using errcode = '23514';
  end if;
  if now() >= v_row.closes_at then
    raise exception 'انتهى وقت التعديل — راجع الإدارة' using errcode = '23514';
  end if;
  select s.type_id into v_type from public.booking_slots s where s.id = p_slot_id;
  if v_type is distinct from v_row.type_id then
    raise exception 'يُنقل الحجز إلى موعدٍ من نوعه فقط' using errcode = '23514';
  end if;

  perform public.fn_booking_lock(v_row.participant_id, v_row.type_id, p_slot_id);
  v_id := public.fn_booking_place(v_row.participant_id, p_slot_id, p_from, p_to, p_booking_id);
  update public.bookings
  set cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = p_booking_id and cancelled_at is null;
  if not found then
    raise exception 'الحجز أُلغي من قبل' using errcode = '23514';
  end if;
  return v_id;
end;
$$;

/** ما يقدر المشارك على حجزه: موعدٌ في كل صف (القادمة من الأنواع الظاهرة المؤهّل لها). */
create function public.fn_my_bookable(p_participant_id uuid)
returns table (
  type_id uuid, type_name text, description text, mode public.booking_mode, quota int, used int,
  cutoff_hours int, range_enabled boolean, range_max_units int,
  slot_id uuid, starts_at timestamptz, duration_minutes int, place text, capacity int, booked int,
  closes_at timestamptz, mine boolean
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pa  record;
begin
  select pa.id, pa.program_id, pa.track_id, pa.status into v_pa
  from public.participants pa
  where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null;
  if v_pa.id is null then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;
  if not public.fn_follows_plan(v_pa.status) then
    return;
  end if;

  return query
  select t.id, t.name, t.description, t.mode, t.quota,
         (select count(*)::int from public.bookings b
          where b.participant_id = v_pa.id and b.type_id = t.id and b.cancelled_at is null and b.deleted_at is null),
         t.cutoff_hours, t.range_enabled, t.range_max_units,
         s.id, s.starts_at, s.duration_minutes, s.place, s.capacity,
         (select count(*)::int from public.fn_slot_queue(s.id)),
         s.starts_at - make_interval(hours => t.cutoff_hours),
         exists (select 1 from public.bookings b
                 where b.slot_id = s.id and b.participant_id = v_pa.id and b.cancelled_at is null and b.deleted_at is null)
  from public.booking_types t
  join public.booking_slots s on s.type_id = t.id and s.deleted_at is null and s.starts_at > now()
  where t.program_id = v_pa.program_id and t.deleted_at is null and t.visible
    and (t.track_ids is null or v_pa.track_id = any (t.track_ids))
  order by t.sort_order, t.created_at, s.starts_at;
end;
$$;

/** حجوزات المشارك القائمة بدورها — القادمة والماضية. */
create function public.fn_my_bookings(p_participant_id uuid)
returns table (
  booking_id uuid, type_id uuid, type_name text, mode public.booking_mode, range_enabled boolean,
  slot_id uuid, starts_at timestamptz, duration_minutes int, place text,
  from_sequence int, to_sequence int, unit_count int, queue int, closes_at timestamptz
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
         s.starts_at - make_interval(hours => t.cutoff_hours)
  from public.bookings b
  join public.booking_slots s on s.id = b.slot_id
  join public.booking_types t on t.id = b.type_id
  -- والموعد المؤرشف يبقى: الحجز فيه محسوبٌ من رصيده، فيراه.
  where b.participant_id = p_participant_id and b.cancelled_at is null and b.deleted_at is null
  order by s.starts_at;
end;
$$;

revoke all on function public.fn_book_slot(uuid, uuid, int, int) from public, anon;
revoke all on function public.fn_cancel_booking(uuid) from public, anon;
revoke all on function public.fn_change_booking_range(uuid, int, int) from public, anon;
revoke all on function public.fn_move_booking(uuid, uuid, int, int) from public, anon;
revoke all on function public.fn_my_bookable(uuid) from public, anon;
revoke all on function public.fn_my_bookings(uuid) from public, anon;
grant execute on function
  public.fn_book_slot(uuid, uuid, int, int),
  public.fn_cancel_booking(uuid),
  public.fn_change_booking_range(uuid, int, int),
  public.fn_move_booking(uuid, uuid, int, int),
  public.fn_my_bookable(uuid),
  public.fn_my_bookings(uuid)
to authenticated;

-- ══ ٤ · دوال الإدارة ══

create function public.fn_save_booking_type(
  p_program_id      uuid,
  p_id              uuid,
  p_name            text,
  p_description     text,
  p_visible         boolean,
  p_mode            public.booking_mode,
  p_quota           int,
  p_cutoff_hours    int,
  p_track_ids       uuid[],
  p_range_enabled   boolean,
  p_range_max_units int,
  p_executors       int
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
                                      range_enabled, range_max_units, executors, sort_order)
    values (p_program_id, btrim(p_name), coalesce(btrim(p_description), ''), p_visible, p_mode, p_quota, p_cutoff_hours,
            v_tracks, p_range_enabled, case when p_range_enabled then p_range_max_units end, p_executors,
            coalesce((select max(sort_order) + 1 from public.booking_types where program_id = p_program_id), 0))
    returning id into v_id;
  else
    select to_jsonb(t) into v_before from public.booking_types t
    where t.id = v_id and t.program_id = p_program_id and t.deleted_at is null
    for update;
    if v_before is null then
      raise exception 'نوع الحجز غير موجود' using errcode = '23514';
    end if;
    update public.booking_types
    set name = btrim(p_name), description = coalesce(btrim(p_description), ''), visible = p_visible, mode = p_mode,
        quota = p_quota, cutoff_hours = p_cutoff_hours, track_ids = v_tracks, range_enabled = p_range_enabled,
        range_max_units = case when p_range_enabled then p_range_max_units end, executors = p_executors
    where id = v_id;
  end if;

  perform public.fn_write_audit('booking_type_saved', 'booking_types', v_id, v_before,
    (select to_jsonb(t) from public.booking_types t where t.id = v_id));
  return v_id;
end;
$$;

create function public.fn_save_booking_slot(
  p_type_id          uuid,
  p_id               uuid,
  p_starts_at        timestamptz,
  p_duration_minutes int,
  p_place            text,
  p_capacity         int,
  p_executors        int
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_program uuid;
  v_before  jsonb;
  v_live    int;
  v_id      uuid := p_id;
begin
  select t.program_id into v_program from public.booking_types t where t.id = p_type_id and t.deleted_at is null;
  if v_program is null then
    raise exception 'نوع الحجز غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_program) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.booking_slots (type_id, program_id, starts_at, duration_minutes, place, capacity, executors)
    values (p_type_id, v_program, p_starts_at, p_duration_minutes, btrim(p_place), p_capacity, p_executors)
    returning id into v_id;
  else
    perform pg_advisory_xact_lock(hashtextextended('booking_slot:' || v_id::text, 0));
    select to_jsonb(s) into v_before from public.booking_slots s
    where s.id = v_id and s.type_id = p_type_id and s.deleted_at is null;
    if v_before is null then
      raise exception 'الموعد غير موجود' using errcode = '23514';
    end if;
    select count(*)::int into v_live from public.fn_slot_queue(v_id);
    if p_capacity < v_live then
      raise exception 'السعة أقل من عدد الحاجزين (%)', v_live using errcode = '23514';
    end if;
    update public.booking_slots
    set starts_at = p_starts_at, duration_minutes = p_duration_minutes, place = btrim(p_place),
        capacity = p_capacity, executors = p_executors
    where id = v_id;
  end if;

  perform public.fn_write_audit('booking_slot_saved', 'booking_slots', v_id, v_before,
    (select to_jsonb(s) from public.booking_slots s where s.id = v_id));
  return v_id;
end;
$$;

/** أرشفة موعد: تُرفض إن بقي فيه حاجزون قبل بدئه — يُلغَون أولاً. */
create function public.fn_archive_booking_slot(p_slot_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slot record;
begin
  select s.id, s.program_id, s.starts_at into v_slot from public.booking_slots s where s.id = p_slot_id and s.deleted_at is null;
  if v_slot.id is null then
    raise exception 'الموعد غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_slot.program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booking_slot:' || p_slot_id::text, 0));
  if v_slot.starts_at > now() and exists (select 1 from public.fn_slot_queue(p_slot_id)) then
    raise exception 'في الموعد حاجزون — ألغِ حجوزاتهم أولاً' using errcode = '23514';
  end if;
  update public.booking_slots set deleted_at = now() where id = p_slot_id;
  perform public.fn_write_audit('booking_slot_archived', 'booking_slots', p_slot_id, null, null);
end;
$$;

/** أرشفة نوع: تُرفض إن بقي له موعدٌ قائم لم يبدأ — تُؤرشف مواعيده أولاً. */
create function public.fn_archive_booking_type(p_type_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_program uuid;
begin
  select t.program_id into v_program from public.booking_types t where t.id = p_type_id and t.deleted_at is null;
  if v_program is null then
    raise exception 'نوع الحجز غير موجود' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_program) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.booking_slots s
    where s.type_id = p_type_id and s.deleted_at is null and s.starts_at > now()
      and exists (select 1 from public.fn_slot_queue(s.id))
  ) then
    raise exception 'للنوع مواعيد قادمة فيها حاجزون — ألغِ حجوزاتها أولاً' using errcode = '23514';
  end if;
  update public.booking_types set deleted_at = now() where id = p_type_id;
  perform public.fn_write_audit('booking_type_archived', 'booking_types', p_type_id, null, null);
end;
$$;

/** إلغاء الإدارة لحجزٍ ولو بعد الإغلاق — بسببٍ إلزامي في سجل التدقيق (`BR-BOOK-03`). يعود الرصيد ويُعاد الترقيم. */
create function public.fn_admin_cancel_booking(p_booking_id uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_program uuid;
  v_row     record;
  v_queue   int;
  v_reason  text := btrim(coalesce(p_reason, ''));
begin
  select b.program_id into v_program from public.bookings b
  where b.id = p_booking_id and b.cancelled_at is null and b.deleted_at is null
  for update;
  if v_program is null then
    raise exception 'الحجز غير موجود أو أُلغي' using errcode = '23514';
  end if;
  if not public.fn_has_permission('programs.write', v_program) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'اكتب سبب الإلغاء' using errcode = '23514';
  end if;
  select b.participant_id, b.slot_id into v_row from public.bookings b where b.id = p_booking_id;
  select q.queue into v_queue from public.fn_slot_queue(v_row.slot_id) q where q.booking_id = p_booking_id;
  update public.bookings
  set cancelled_at = now(), cancelled_by = (select auth.uid()), cancel_reason = left(v_reason, 300)
  where id = p_booking_id and cancelled_at is null;
  perform public.fn_write_audit('booking_cancelled_by_admin', 'bookings', p_booking_id,
    jsonb_build_object('participant_id', v_row.participant_id, 'slot_id', v_row.slot_id, 'queue', v_queue),
    jsonb_build_object('reason', left(v_reason, 300)));
end;
$$;

/** كشف الموعد للإدارة: الدور والمنفّذ والمشارك، ومساره ومقداره **كما حجز**، وعلامة من تغيّر مساره بعدها. */
create function public.fn_slot_roster(p_slot_id uuid)
returns table (
  booking_id uuid, queue int, executor int, participant_id uuid, registration_no int, full_name text,
  track_name text, track_changed boolean, booked_track_id uuid, from_sequence int, to_sequence int, unit_count int,
  booked_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_program uuid;
begin
  select s.program_id into v_program from public.booking_slots s where s.id = p_slot_id;
  -- الكشف أسماء مشاركين: يلزمه قراءة المشاركين فوق قراءة البرنامج.
  if v_program is null or not public.fn_has_permission('programs.read', v_program)
     or not public.fn_has_permission('participants.read', v_program) then
    raise exception 'لا صلاحية لك على هذا الموعد' using errcode = '42501';
  end if;

  return query
  select b.id, q.queue, q.executor, pa.id, pa.registration_no, coalesce(pr.full_name, '—'),
         coalesce(tr.name, '—'), b.track_id is distinct from pa.track_id, b.track_id,
         b.from_sequence, b.to_sequence, b.unit_count, b.booked_at
  from public.fn_slot_queue(p_slot_id) q
  join public.bookings b on b.id = q.booking_id
  join public.participants pa on pa.id = b.participant_id
  left join public.profiles pr on pr.user_id = pa.user_id and pr.deleted_at is null
  left join public.tracks tr on tr.id = b.track_id
  order by q.queue;
end;
$$;

/** عدد الحاجزين القائمين في كل موعدٍ من مواعيد البرنامج — لقائمة المواعيد. */
create function public.fn_booking_slot_counts(p_program_id uuid)
returns table (slot_id uuid, booked int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.fn_has_permission('programs.read', p_program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  return query
  select s.id, (select count(*)::int from public.fn_slot_queue(s.id))
  from public.booking_slots s
  where s.program_id = p_program_id and s.deleted_at is null;
end;
$$;

revoke all on function public.fn_save_booking_type(uuid, uuid, text, text, boolean, public.booking_mode, int, int, uuid[], boolean, int, int) from public, anon;
revoke all on function public.fn_save_booking_slot(uuid, uuid, timestamptz, int, text, int, int) from public, anon;
revoke all on function public.fn_archive_booking_slot(uuid) from public, anon;
revoke all on function public.fn_archive_booking_type(uuid) from public, anon;
revoke all on function public.fn_admin_cancel_booking(uuid, text) from public, anon;
revoke all on function public.fn_slot_roster(uuid) from public, anon;
revoke all on function public.fn_booking_slot_counts(uuid) from public, anon;
grant execute on function
  public.fn_save_booking_type(uuid, uuid, text, text, boolean, public.booking_mode, int, int, uuid[], boolean, int, int),
  public.fn_save_booking_slot(uuid, uuid, timestamptz, int, text, int, int),
  public.fn_archive_booking_slot(uuid),
  public.fn_archive_booking_type(uuid),
  public.fn_admin_cancel_booking(uuid, text),
  public.fn_slot_roster(uuid),
  public.fn_booking_slot_counts(uuid)
to authenticated;
