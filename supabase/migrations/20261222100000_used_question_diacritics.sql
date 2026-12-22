-- ضبط الحديث في السؤال المستعمَل (adr/0084، قرار الراعي ٢٢ ديسمبر ٢٠٢٦)
--
-- صُحّح ضبط أحاديث في الحي («عَنْ عُمَرَ بْنِ» · «عَنْ عِتْبَانَ بْنِ» · «جَرِيرِ بْنِ» · «عَنْ أَبِي»)، فمنع حارس
-- الأسئلة المستعملة ٢٠ سؤالاً شفهياً من ٤٥ لأنها دخلت محاولات التجريبي. والضبط في السؤال الشفهي عرضٌ يقرؤه
-- المحكّم والمختبِر: لا خياراتٍ تُصحَّح آلياً ولا درجةً تُحسب من نصّه. فيُستثنى — كما استُثنيت كلمات الفتح
-- (adr/0077) — تعديلُ نصّ السؤال وجوابه **إذا لم يتغيّر فيهما غيرُ الحركات وعلامات الوقف** (: ، ؛).
-- والحروف نفسها، وكل عمودٍ آخر، يُمنع كما كان. والسؤال عن بعد (بخياراته) لا يدخل في الاستثناء.
--
-- بنية: لا شيء · سياسات: لا شيء · منح: لا شيء (الدالّة نفسها تُستبدل، ومشغّلها كما هو).

create or replace function public.fn_guard_used_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- الحركات والتنوين والشدّة والسكون (U+064B–U+065F)، والألف الخنجرية (U+0670)، وعلامات المصحف
  -- (U+06D6–U+06ED)، وعلامات الوقف الثلاث. ما بقي بعد حذفها هو حروف النص.
  v_marks constant text := '[' || chr(1611) || '-' || chr(1631) || chr(1648) || chr(1750) || '-' || chr(1773) || ':،؛]';
begin
  if new.deleted_at is not null and old.deleted_at is null then
    return new;
  end if;
  -- كلمات الفتح وحدها: عرضٌ لا يمسّ ما حُسب (adr/0077). وأي عمودٍ آخر معها يُمنع كما كان.
  if (to_jsonb(new) - 'opening_words' - 'updated_at') = (to_jsonb(old) - 'opening_words' - 'updated_at') then
    return new;
  end if;
  -- ضبط السؤال الشفهي وجوابه: حركاتٌ وعلامات وقف لا حروف (adr/0084). ومعها كلمات الفتح كما في 0077.
  if old.usage = 'oral'
     and (to_jsonb(new) - 'opening_words' - 'updated_at' - 'text' - 'correct_answer_text')
       = (to_jsonb(old) - 'opening_words' - 'updated_at' - 'text' - 'correct_answer_text')
     and regexp_replace(new.text, v_marks, '', 'g') = regexp_replace(old.text, v_marks, '', 'g')
     and regexp_replace(new.correct_answer_text, v_marks, '', 'g')
       = regexp_replace(old.correct_answer_text, v_marks, '', 'g') then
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
