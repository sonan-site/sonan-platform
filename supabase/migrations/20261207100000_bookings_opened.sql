-- إشعار «مواعيد مفتوحة للحجز» (adr/0068 · قرار الراعي ٦ ديسمبر).
--
-- حين يُظهَر نوع حجزٍ للمشاركين — وفيه موعدٌ لم يُغلق حجزه — يصل كلَّ مشاركٍ مؤهَّلٍ له إشعارٌ واحد
-- في الجرس و«تنبيهاتي»، ويُرسَل إلى جهازه بطابور الإشعارات القائم (adr/0064). ووجهته صفحة المواعيد.
--
-- - **مرةً واحدة للنوع:** مفتاح الحدث `bookings_opened:<النوع>` — فإخفاؤه ثم إظهاره لا يعيده.
-- - **المؤهَّل** كما في `fn_my_bookable`: مشاركةٌ حيّة لها صاحب، تتبع الخطة، ومسارها في مسارات النوع.
-- - **ثانويٌّ لا يوقف الحفظ:** خللٌ في الإدراج يُنذَر به ولا يُفشل إظهار النوع (كنشر النتائج).
-- - **اسم النوع في الحمولة** لحظة الإظهار، فيُصاغ النص منه في الموضعين (الجرس والجهاز).

insert into public.notification_kinds (code, label) values
  ('bookings_opened', 'مواعيد مفتوحة للحجز')
on conflict (code) do nothing;

create or replace function public.fn_notify_bookings_opened()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.visible or new.deleted_at is not null then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.visible and old.deleted_at is null then
    return null;
  end if;
  -- نوعٌ بلا موعدٍ مفتوح لا يُعلَن: الإشعار يَعِد بحجزٍ متاح.
  if not exists (
    select 1 from public.booking_slots s
    where s.type_id = new.id and s.deleted_at is null
      and s.starts_at - make_interval(hours => new.cutoff_hours) > now()
  ) then
    return null;
  end if;

  begin
    insert into public.notifications (recipient_id, kind, payload, status, sent_at, ref_key)
    select pa.user_id, 'bookings_opened',
           jsonb_build_object('participant_id', pa.id, 'program_id', pa.program_id,
                              'type_id', new.id, 'type_name', new.name),
           'sent', now(), 'bookings_opened:' || new.id
    from public.participants pa
    where pa.program_id = new.program_id
      and pa.user_id is not null and pa.deleted_at is null
      and public.fn_follows_plan(pa.status)
      and (new.track_ids is null or pa.track_id = any (new.track_ids))
    on conflict (recipient_id, ref_key) where deleted_at is null do nothing;
  exception when others then
    raise warning 'إشعارات فتح المواعيد لم تُكتب (%): %', new.id, sqlerrm;
  end;
  return null;
end;
$$;

create trigger trg_booking_types_opened
  after insert or update of visible, deleted_at on public.booking_types
  for each row execute function public.fn_notify_bookings_opened();

revoke all on function public.fn_notify_bookings_opened() from public, anon, authenticated;

-- النص في الموضعين من حقل `body`: اسم النوع لهذا الإشعار — رقعةٌ على التعريف الحيّ.
create or replace function pg_temp.patch(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $$
declare
  v_def text := replace(pg_get_functiondef(p_fn), chr(13) || chr(10), chr(10));
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '%: موضع التبديل غير فريد أو مفقود', p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

select pg_temp.patch('public.fn_my_notifications(integer)'::regprocedure,
$o$              then (select string_agg(f, ',') from jsonb_array_elements_text(n.payload -> 'names') f) end,$o$,
$n$              then (select string_agg(f, ',') from jsonb_array_elements_text(n.payload -> 'names') f)
              when n.kind = 'bookings_opened' then n.payload ->> 'type_name' end,$n$);

select pg_temp.patch('public.fn_push_claim(integer)'::regprocedure,
$o$              then (select string_agg(f, ',') from jsonb_array_elements_text(c.payload -> 'names') f) end,$o$,
$n$              then (select string_agg(f, ',') from jsonb_array_elements_text(c.payload -> 'names') f)
              when c.kind = 'bookings_opened' then c.payload ->> 'type_name' end,$n$);
