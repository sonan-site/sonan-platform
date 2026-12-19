-- الدليل يقرأ عدد أسئلة كل مسار من الاختبار نفسه (adr/0078)
--
-- بطاقة «عدد الأسئلة» في دليل المشارك نصٌّ ثابت في الكود (QUESTIONS_BY_TRACK_ORDER، دَين `د-١٤`).
-- فتُرجع fn_public_exams أعداد الشفهي بالمسار، فيقرؤها الدليل حين تُضبط، ويكون المعلن ما يُسحب.
-- والنص الثابت يبقى إلى أن تُضبط الأعداد.
--
-- بنية: لا شيء · سياسات: لا شيء · منح: الدالة كما كانت (anon وauthenticated) بعد إعادة إنشائها.
-- تراجع: نعم — إعادة الدالة من 20261025120000_guide_reads.sql بلا العمود.

drop function public.fn_public_exams(uuid);

create function public.fn_public_exams(p_program_id uuid)
returns table (id uuid, name text, exam_type text, stage text, track_id uuid, entry_percentage numeric,
               pass_percentage numeric, max_attempts integer, question_count integer, seconds_per_question integer,
               prerequisite_name text, award_percentage numeric, track_question_counts jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.name, e.exam_type::text, e.stage::text, e.track_id,
         e.entry_percentage, e.pass_percentage,
         case when e.exam_type = 'remote' then e.max_attempts end,
         e.question_count,
         case when e.exam_type = 'remote' then e.seconds_per_question end,
         pre.name,
         case when e.exam_type = 'oral' then e.award_percentage end,
         case when e.exam_type = 'oral' then e.track_question_counts else '{}'::jsonb end
  from public.exams e
  join public.programs p on p.id = e.program_id
  -- اسم الشرط من اختبارٍ ظاهرٍ وحده — فلا يُكشف اسم اختبارٍ لم يُضبط موعده.
  left join public.exams pre on pre.id = e.prerequisite_exam_id and pre.deleted_at is null
   and case pre.exam_type when 'remote' then pre.opens_at is not null else pre.eligibility_at is not null end
  where e.program_id = p_program_id
    and e.deleted_at is null
    and p.deleted_at is null
    and (p.status = 'published' or public.fn_has_permission('programs.read', p.id))
    -- لا تُنشر إعداداتٌ مؤقتة: الاختبار يظهر بعد ضبط موعده.
    and case e.exam_type when 'remote' then e.opens_at is not null else e.eligibility_at is not null end
  order by e.stage, e.created_at;
$$;

revoke all on function public.fn_public_exams(uuid) from public;
grant execute on function public.fn_public_exams(uuid) to anon, authenticated;
