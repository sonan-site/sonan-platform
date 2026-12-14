-- رابط مجموعة البرنامج (adr/0071 · قرارات الراعي ١٤ ديسمبر ٢٠٢٦)
--
-- لكل برنامج رابط دعوة واتساب واسمٌ وصورةٌ اختيارية. يُعرض للمشارك بطاقةً عائمة عند فتحه المنصة، وتُرصد
-- ضغطته، ويُسأل «هل دخلت؟»: «نعم» تُخفيها نهائياً، و«لا» أو «إخفاء» تعيدها بعد ٣ أيام. وقائمة فرزٍ للإدارة
-- بحال كل مشارك وجواله وآخر فتحه.
--
-- **الرابط في جدولٍ لا في `programs`:** `programs` ممنوحة للزائر كاملةً في البرنامج المنشور.
-- **الترتيب الثلاثي (CLAUDE.md §٤٫٥):** البنية · السياسات · المنح.
--
-- تصنيف الدوالّ (platform.md §٧):
--   fn_set_group_link — لـ authenticated، تحرس نفسها بـ programs.write.
--   fn_group_nudge · fn_group_click · fn_group_answer — لـ authenticated، بملكية المشاركة.
--   fn_group_roster — لـ authenticated، تحرس نفسها بـ participants.read (والجوال بقرار adr/0071 §١٠).
--   private.program_media_upload_ok — للسياسة وحدها.
--
-- تراجع: نعم — انظر adr/0071 «الإيقاف والتراجع».

-- ═════════════════════════════ ١. البنية ═════════════════════════════

create table public.program_group_links (
  id         uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete restrict,
  link       text not null,
  name       text not null,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- رمز الدعوة حروفٌ وأرقام؛ ولا معامِلات ولا مسار آخر — فلا يُحوَّل المشارك إلى غير المجموعة.
  constraint chk_group_link_link check (link ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  constraint chk_group_link_name check (char_length(btrim(name)) between 1 and 60),
  constraint chk_group_link_image check (
    image_path is null
    or image_path ~ ('^' || program_id::text || '/group/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  )
);
comment on table public.program_group_links is
  'رابط مجموعة البرنامج (adr/0071) — سطرٌ حيّ واحد لكل برنامج. يكتبه fn_set_group_link وحده، والتفريغ حذفٌ ليّن.';
comment on column public.program_group_links.image_path is
  'تصميم الدعوة في حاوية program-media العامة: <program>/group/<uuid>.jpg — اختياري.';

create unique index idx_program_group_links_live on public.program_group_links (program_id) where deleted_at is null;
create trigger trg_program_group_links_updated_at before update on public.program_group_links
  for each row execute function public.fn_set_updated_at();

create table public.group_link_responses (
  id               uuid primary key default gen_random_uuid(),
  participant_id   uuid not null references public.participants (id) on delete cascade,
  first_seen_at    timestamptz not null default now(),
  first_clicked_at timestamptz,
  last_clicked_at  timestamptz,
  click_count      integer not null default 0,
  answer           text,
  answered_at      timestamptz,
  remind_after     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint chk_group_response_answer check (answer is null or answer in ('yes', 'no')),
  constraint chk_group_response_answered check ((answer is null) = (answered_at is null)),
  constraint chk_group_response_clicks check (
    click_count >= 0 and (click_count = 0) = (first_clicked_at is null) and (first_clicked_at is null) = (last_clicked_at is null)
  )
);
comment on table public.group_link_responses is
  'حال المشارك مع بطاقة المجموعة (adr/0071): ظهورها وضغطه وجوابه «هل دخلت؟». بلا منفذٍ مباشر — كل شيء بدوالّ.';
comment on column public.group_link_responses.answer is
  'yes = قال دخلت (إقرارٌ لا تحقّق) · no = قال لا · فارغ = لم يُجب.';
comment on column public.group_link_responses.remind_after is
  'لا تُعرض البطاقة قبله — يُضبط بـ«لا» و«إخفاء» إلى ٣ أيام بعدهما.';

create unique index idx_group_link_responses_participant on public.group_link_responses (participant_id)
  where deleted_at is null;
create trigger trg_group_link_responses_updated_at before update on public.group_link_responses
  for each row execute function public.fn_set_updated_at();

alter table public.program_group_links enable row level security;
alter table public.group_link_responses enable row level security;

-- ══ حاوية الصورة ══ — عامة (التصميم منشورٌ للعامة أصلاً) · ٥ ميغابايت · JPEG يُعاد ترميزه في المتصفح.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('program-media', 'program-media', true, 5242880, array['image/jpeg'])
on conflict (id) do update
set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

-- الرفع: مسارٌ صارم `<program>/group/<uuid>.jpg`، وحامل programs.write في نطاق برنامجه. والمشوَّه false.
create or replace function private.program_media_upload_ok(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select public.fn_is_active()
       and exists (select 1 from public.programs p where p.id = m[1]::uuid and p.deleted_at is null)
       and public.fn_has_permission('programs.write', m[1]::uuid)
    from regexp_match(
      p_name,
      '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/group/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    ) m
  ), false);
$$;
revoke all on function private.program_media_upload_ok(text) from public, anon;
grant execute on function private.program_media_upload_ok(text) to authenticated;

-- ═════════════════════════════ ٢. السياسات ═════════════════════════════

-- الرابط: يقرؤه فريق البرنامج. والكتابة بالدالة وحدها.
create policy program_group_links_read on public.program_group_links
  for select to authenticated
  using (deleted_at is null and public.fn_has_permission('programs.read', program_id));

-- الإجابات: لا قراءة مباشرة — سياسةٌ لا تُرجع صفّاً، فلا جدول بلا سياسة ولا سياسة بلا منحة (`grants.db-test`).
create policy group_link_responses_functions_only on public.group_link_responses
  for select to authenticated using (false);

-- الصورة: رفعٌ وحده. القراءة من الرابط العام للحاوية العامة؛ ولا تعديل ولا حذف (upsert يفشل عمداً).
create policy program_media_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'program-media' and private.program_media_upload_ok(name));

-- ═════════════════════════════ ٣. المنح ═════════════════════════════

revoke all on public.program_group_links, public.group_link_responses from anon, authenticated, service_role;
grant select on public.program_group_links to authenticated;
grant select on public.group_link_responses to authenticated;

-- ═════════════════════════════ ٤. الدوالّ ═════════════════════════════

-- ══ الإدارة: ضبط الرابط أو تفريغه ══
-- الرابط الفارغ يفرّغ (حذفٌ ليّن للحيّ) فتختفي البطاقة. والصورة إن حُملت يجب أن تكون في الحاوية فعلاً.
create function public.fn_set_group_link(p_program_id uuid, p_link text, p_name text, p_image_path text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
  v_link   text := nullif(btrim(coalesce(p_link, '')), '');
  v_image  text := nullif(btrim(coalesce(p_image_path, '')), '');
begin
  if not public.fn_has_permission('programs.write', p_program_id) then
    raise exception 'لا صلاحية لك على هذا البرنامج' using errcode = '42501';
  end if;
  if not exists (select 1 from public.programs p where p.id = p_program_id and p.deleted_at is null) then
    raise exception 'البرنامج غير موجود' using errcode = 'P0002';
  end if;

  select jsonb_build_object('link', g.link, 'name', g.name, 'image_path', g.image_path) into v_before
  from public.program_group_links g
  where g.program_id = p_program_id and g.deleted_at is null
  for update;

  if v_link is null then
    update public.program_group_links set deleted_at = now()
    where program_id = p_program_id and deleted_at is null;
  else
    if v_image is not null and not exists (
      select 1 from storage.objects o where o.bucket_id = 'program-media' and o.name = v_image
    ) then
      raise exception 'لم تصل الصورة' using errcode = 'P0002';
    end if;
    -- القيود تردّ الرابط والاسم والمسار المخالفة (23514).
    if v_before is null then
      insert into public.program_group_links (program_id, link, name, image_path)
      values (p_program_id, v_link, btrim(coalesce(p_name, '')), v_image);
    else
      update public.program_group_links
      set link = v_link, name = btrim(coalesce(p_name, '')), image_path = v_image
      where program_id = p_program_id and deleted_at is null;
    end if;
  end if;

  perform public.fn_write_audit(
    case when v_link is null then 'group_link_cleared' else 'group_link_saved' end,
    'programs', p_program_id, v_before,
    case when v_link is null then null
         else jsonb_build_object('link', v_link, 'name', btrim(coalesce(p_name, '')), 'image_path', v_image) end
  );
end;
$$;
comment on function public.fn_set_group_link(uuid, text, text, text) is
  'يضبط رابط مجموعة البرنامج أو يفرّغه — لحامل programs.write، وسطرٌ في التدقيق (adr/0071).';
revoke all on function public.fn_set_group_link(uuid, text, text, text) from public, anon;
grant execute on function public.fn_set_group_link(uuid, text, text, text) to authenticated;

-- ══ المشارك: ما تعرضه البطاقة الآن ══
-- سطرٌ واحد أو لا شيء: مشاركةٌ حيّة لصاحبها، ولبرنامجها رابط، ولم يقل «نعم»، وانقضى موعد تذكيره.
-- وأول سؤالٍ يسجّل «ظهرت له» — فهي متغيّرة لا ثابتة.
create function public.fn_group_nudge(p_participant_id uuid)
returns table (program_id uuid, name text, image_path text, clicked boolean)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_pa  record;
  v_g   record;
  v_r   public.group_link_responses;
begin
  select pa.id, pa.program_id into v_pa
  from public.participants pa
  where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null;
  if v_pa.id is null then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;

  select g.name, g.image_path into v_g
  from public.program_group_links g
  where g.program_id = v_pa.program_id and g.deleted_at is null;
  if not found then
    return;
  end if;

  select * into v_r from public.group_link_responses r
  where r.participant_id = v_pa.id and r.deleted_at is null;
  if v_r.id is null then
    insert into public.group_link_responses (participant_id) values (v_pa.id)
    on conflict (participant_id) where deleted_at is null do nothing;
  elsif v_r.answer = 'yes' or (v_r.remind_after is not null and v_r.remind_after > now()) then
    return;
  end if;

  return query select v_pa.program_id, v_g.name, v_g.image_path, coalesce(v_r.click_count, 0) > 0;
end;
$$;
comment on function public.fn_group_nudge(uuid) is
  'بطاقة المجموعة لمشاركةٍ يملكها السائل — وأول سؤالٍ يسجّل ظهورها (adr/0071).';
revoke all on function public.fn_group_nudge(uuid) from public, anon;
grant execute on function public.fn_group_nudge(uuid) to authenticated;

-- ══ المشارك: الضغطة ══ — تُرصد ثم يُعاد الرابط للتحويل. ولا رابط = لا شيء (أُفرغ بعد ظهور البطاقة).
create function public.fn_group_click(p_participant_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_pa   record;
  v_link text;
begin
  select pa.id, pa.program_id into v_pa
  from public.participants pa
  where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null;
  if v_pa.id is null then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;

  select g.link into v_link from public.program_group_links g
  where g.program_id = v_pa.program_id and g.deleted_at is null;
  if v_link is null then
    return null;
  end if;

  insert into public.group_link_responses (participant_id, first_clicked_at, last_clicked_at, click_count)
  values (v_pa.id, now(), now(), 1)
  on conflict (participant_id) where deleted_at is null do update
  set first_clicked_at = coalesce(public.group_link_responses.first_clicked_at, now()),
      last_clicked_at = now(),
      click_count = public.group_link_responses.click_count + 1;
  return v_link;
end;
$$;
comment on function public.fn_group_click(uuid) is
  'يرصد ضغطة «ادخل المجموعة» ويُعيد الرابط — لصاحب المشاركة (adr/0071).';
revoke all on function public.fn_group_click(uuid) from public, anon;
grant execute on function public.fn_group_click(uuid) to authenticated;

-- ══ المشارك: الجواب ══
--   yes   — دخلت: تُخفى نهائياً.
--   no    — لا، بعدين: تعود بعد ٣ أيام. ولا يُقبل قبل الضغط (لا سؤال قبله).
--   later — إخفاء: تعود بعد ٣ أيام، والجواب كما هو.
create function public.fn_group_answer(p_participant_id uuid, p_answer text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pa  uuid;
  v_r   public.group_link_responses;
begin
  if p_answer is null or p_answer not in ('yes', 'no', 'later') then
    raise exception 'جوابٌ غير معروف' using errcode = '22023';
  end if;
  select pa.id into v_pa
  from public.participants pa
  where pa.id = p_participant_id and pa.user_id = v_uid and pa.deleted_at is null;
  if v_pa is null then
    raise exception 'لا مشاركة لك بهذا المعرّف' using errcode = '23514';
  end if;

  select * into v_r from public.group_link_responses r
  where r.participant_id = v_pa and r.deleted_at is null
  for update;
  if v_r.id is null then
    raise exception 'لم تظهر لك البطاقة' using errcode = 'P0002';
  end if;
  if p_answer in ('yes', 'no') and v_r.click_count = 0 then
    raise exception 'ادخل المجموعة من الزرّ أولاً' using errcode = '23514';
  end if;

  update public.group_link_responses
  set answer = case when p_answer = 'later' then answer else p_answer end,
      answered_at = case when p_answer = 'later' then answered_at else now() end,
      remind_after = case when p_answer = 'yes' then null else now() + interval '3 days' end
  where id = v_r.id;
end;
$$;
comment on function public.fn_group_answer(uuid, text) is
  'جواب «هل دخلت؟» أو «إخفاء» — لصاحب المشاركة. لا وبعدين يعيدانها بعد ٣ أيام (adr/0071).';
revoke all on function public.fn_group_answer(uuid, text) from public, anon;
grant execute on function public.fn_group_answer(uuid, text) to authenticated;

-- ══ الإدارة: قائمة الفرز ══
-- سطرٌ لكل مشاركةٍ حيّة لها صاحب، وحالٌ واحد من خمسة:
--   joined (قال نعم) · declined (قال لا) · clicked (ضغط ولم يُجب) · seen (ظهرت ولم يضغط) · unseen (لم تظهر).
-- وآخر فتحٍ من activity_hours (٦٠ يوماً)، و«أيام أتمّها» من day_completions الحيّة.
-- الجوال لحامل participants.read في البرنامج (adr/0071 §١٠ — توسيع adr/0053).
create function public.fn_group_roster(p_program_id uuid)
returns table (
  id              uuid,
  full_name       text,
  phone           text,
  registration_no int,
  track_id        uuid,
  track_name      text,
  state           text,
  first_clicked_at timestamptz,
  answered_at     timestamptz,
  remind_after    timestamptz,
  last_active_at  timestamptz,
  done_days       int
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.fn_has_permission('participants.read', p_program_id) then
    raise exception 'لا صلاحية لك على مشاركي هذا البرنامج' using errcode = '42501';
  end if;

  return query
  select p.id, pr.full_name, pr.phone, p.registration_no, p.track_id, t.name,
         case
           when r.answer = 'yes' then 'joined'
           when r.answer = 'no' then 'declined'
           when r.click_count > 0 then 'clicked'
           when r.id is not null then 'seen'
           else 'unseen'
         end,
         r.first_clicked_at, r.answered_at, r.remind_after,
         (select max(a.hour) from public.activity_hours a where a.user_id = p.user_id and a.deleted_at is null),
         (select count(*)::int from public.day_completions c
          where c.participant_id = p.id and c.deleted_at is null and c.undone_at is null)
  from public.participants p
  left join public.tracks t on t.id = p.track_id
  left join public.profiles pr on pr.user_id = p.user_id
  left join public.group_link_responses r on r.participant_id = p.id and r.deleted_at is null
  where p.program_id = p_program_id and p.deleted_at is null and p.user_id is not null
  order by pr.full_name nulls last, p.registration_no;
end;
$$;
comment on function public.fn_group_roster(uuid) is
  'قائمة فرز المجموعة: كل مشاركة حيّة بحالها وجوالها وآخر فتحها — لحامل participants.read (adr/0071).';
revoke all on function public.fn_group_roster(uuid) from public, anon;
grant execute on function public.fn_group_roster(uuid) to authenticated;
