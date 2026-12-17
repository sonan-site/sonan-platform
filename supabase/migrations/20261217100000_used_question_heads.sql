-- رأس الحديث في السؤال المستعمَل (adr/0077، قرار الراعي ١٧ ديسمبر ٢٠٢٦)
--
-- حارس الأسئلة المستعملة (`fn_guard_used_question`، 20261012120000) يمنع أي تعديلٍ على سؤالٍ دخل اختباراً،
-- لأن نصّه وجوابه ودرجته وصعوبته دخلت في محاولاتٍ ودرجات. و«كلمات الفتح» (`opening_words`) عرضٌ للمحكّم
-- والمختبِر وحده: رأس الحديث يُظلَّل في الجواب، ولا تدخل في درجة ولا في سحب. فيُستثنى تعديلها وحدها.
-- بنية: لا شيء · سياسات: لا شيء · منح: لا شيء (الكتابة على questions تبقى عبر الدوال كما كانت).

create or replace function public.fn_guard_used_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    return new;
  end if;
  -- كلمات الفتح وحدها: عرضٌ لا يمسّ ما حُسب (adr/0077). وأي عمودٍ آخر معها يُمنع كما كان.
  if (to_jsonb(new) - 'opening_words' - 'updated_at') = (to_jsonb(old) - 'opening_words' - 'updated_at') then
    return new;
  end if;
  if exists (select 1 from public.remote_attempts a where old.id = any(a.question_ids))
     or exists (select 1 from public.remote_answers r where r.question_id = old.id)
     or exists (select 1 from public.session_participants sp where old.id = any(sp.question_ids) and sp.deleted_at is null)
     or exists (select 1 from public.evaluation_answers ea where ea.question_id = old.id) then
    raise exception 'استُعمل هذا السؤال في اختبار — أرشفه وأضف بديله' using errcode = '23514';
  end if;
  return new;
end;
$$;
