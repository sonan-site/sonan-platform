-- تصحيح الضبط في السؤال المستعمَل (adr/0084، قرار الراعي ٢٢ ديسمبر ٢٠٢٦)
--
-- حارس الأسئلة المستعملة يجيز في السؤال الذي دخل اختباراً كلمات الفتح وحدها (adr/0077).
-- ويُجاز الآن معها تصحيح الضبط والترقيم في النص والجواب: يتطابقان قبل وبعد إذا حُذفت الحركات
-- (U+064B–U+0652) وعلامات الترقيم وحدها. لا حرف ولا مسافة ولا عمود آخر.
-- بنية: الدالة fn_strip_marks · سياسات: لا شيء · منح: الدالة للحارس وحده (سحب من الأدوار التطبيقية).

create or replace function public.fn_strip_marks(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_text, '[\u064B-\u0652:،؛.,;!؟?]', '', 'g');
$$;
comment on function public.fn_strip_marks(text) is
  'adr/0084 | النص بلا حركات (U+064B–U+0652) ولا علامات ترقيم — ما يبقى بعد تصحيح الضبط يجب أن يتطابق.';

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
  -- كلمات الفتح، وتصحيح الضبط والترقيم في النص والجواب: عرضٌ لا يمسّ ما حُسب (adr/0077 · adr/0084).
  -- وأي عمودٍ آخر معها، أو حرفٌ يتغيّر، يُمنع كما كان.
  if (to_jsonb(new) - 'opening_words' - 'updated_at' - 'text' - 'correct_answer_text')
       = (to_jsonb(old) - 'opening_words' - 'updated_at' - 'text' - 'correct_answer_text')
     and public.fn_strip_marks(new.text) is not distinct from public.fn_strip_marks(old.text)
     and public.fn_strip_marks(new.correct_answer_text) is not distinct from public.fn_strip_marks(old.correct_answer_text) then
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

revoke all on function public.fn_strip_marks(text) from public, anon, authenticated;
