-- ════════════════════════════════════════════════════════════════════════════
-- تذكير التجريبي لمن أتمّ عشرة أيام ولم يجرّب (adr/0082، قرار الراعي ٢٠ ديسمبر ٢٠٢٦)
--
-- قِيس على الحي ٢٠ ديسمبر: جرّب التجريبي ١٩ من ٦٩١، وكلهم أتمّ عشرة أيام فأكثر من خطته؛ ومن أتمّها
-- ١٢١، لم يجرّب منهم ١٠٢. فاختار الراعي تذكيراً موجَّهاً لهؤلاء بدل رفع شرط البدء إلى عشرة أيام
-- (كان يُسقط ٧٢ يقدرون الآن ولا يضيف أحداً). والإعلان الأول (fn_announce_trial) مرةٌ للاختبار لكل
-- من يحقّ له، فلا يصلح للتذكير: هذا نوعٌ مستقل، مرةً للاختبار لكل مشارك، ونصّه معتمد.
--
-- بنية: نوع إشعار trial_reminder · سياسات: لا شيء (notifications قائمة) ·
-- منح: fn_remind_trial لـauthenticated (تحرس نفسها بـexams.manage).
--
-- تراجع: نعم — حذف الدالة، وإعادة fn_my_notifications وfn_push_claim من 20261216100100_trial_exam.sql.
--   والإشعارات المرسلة تبقى سجلاً.
-- ════════════════════════════════════════════════════════════════════════════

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

-- ══ ١ · البنية ══

insert into public.notification_kinds (code, label) values
  ('trial_reminder', 'تذكير الاختبار التجريبي')
on conflict (code) do nothing;

/** أيام الخطة التي يُذكَّر بعدها من لم يجرّب التجريبي — نصّ التذكير المعتمد يذكرها. */
create or replace function public.fn_trial_reminder_days()
returns int
language sql
immutable
set search_path = ''
as $$ select 10 $$;

/**
 * تذكير التجريبي في الجرس وعلى الجهاز لمن يحقّ له وأتمّ عشرة أيام من خطته فأكثر، ولم يبدأ محاولةً فيه،
 * وتكتمل له ورقةٌ الآن (أقلها ٣ أسئلة، adr/0074) — مرةً للاختبار (مفتاح trial_reminder:<الاختبار>).
 * يُرفض خارج النافذة: التذكير يَعِد باختبارٍ متاح حتى إغلاقه. يُرجع عدد من وصلهم الآن.
 */
create or replace function public.fn_remind_trial(p_exam_id uuid)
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
    raise exception 'التذكير للاختبار التجريبي وحده' using errcode = '23514';
  end if;
  if (e.opens_at is not null and now() < e.opens_at) or (e.closes_at is not null and now() > e.closes_at) then
    raise exception 'نافذة الاختبار ليست مفتوحة الآن' using errcode = '23514';
  end if;

  insert into public.notifications (recipient_id, kind, payload, status, sent_at, ref_key)
  select pa.user_id, 'trial_reminder',
         jsonb_build_object('participant_id', pa.id, 'program_id', pa.program_id,
                            'exam_id', e.id, 'closes_at', e.closes_at),
         'sent', now(), 'trial_reminder:' || e.id
  from public.participants pa
  cross join lateral public.fn_progress_at_unchecked(pa.id, now()) pr
  where pa.program_id = e.program_id
    and pa.user_id is not null and pa.deleted_at is null
    and public.fn_follows_plan(pa.status)
    and (e.track_id is null or pa.track_id = e.track_id)
    and pr.done_days >= public.fn_trial_reminder_days()
    and not exists (
      select 1 from public.remote_attempts a
      where a.exam_id = e.id and a.participant_id = pa.id and a.deleted_at is null
    )
    and coalesce(cardinality(public.fn_draw_paper(e.id, pa.id, e.question_count, '{}', null, true)), 0)
        >= least(3, e.question_count)
  on conflict (recipient_id, ref_key) where deleted_at is null do nothing;
  get diagnostics v_n = row_count;

  perform public.fn_write_audit('trial_reminded', 'exams', e.id, null, jsonb_build_object('recipients', v_n));
  return v_n;
end;
$$;

-- نصّ الإشعار في الواجهة (lib/notifications): موعد الإغلاق في body.
select pg_temp.patch_n('public.fn_my_notifications(integer)'::regprocedure,
$o$              when n.kind = 'trial_opened' then n.payload ->> 'exam_name' end,$o$,
$n$              when n.kind = 'trial_opened' then n.payload ->> 'exam_name'
              when n.kind = 'trial_reminder' then n.payload ->> 'closes_at' end,$n$);
select pg_temp.patch_n('public.fn_push_claim(integer)'::regprocedure,
$o$              when c.kind = 'trial_opened' then c.payload ->> 'exam_name' end,$o$,
$n$              when c.kind = 'trial_opened' then c.payload ->> 'exam_name'
              when c.kind = 'trial_reminder' then c.payload ->> 'closes_at' end,$n$);

-- ══ ٢ · السياسات ══ لا شيء: notifications وسياساتها قائمة.

-- ══ ٣ · المنح ══
revoke all on function public.fn_trial_reminder_days() from public, anon, authenticated;
revoke all on function public.fn_remind_trial(uuid) from public, anon;
grant execute on function public.fn_remind_trial(uuid) to authenticated;
