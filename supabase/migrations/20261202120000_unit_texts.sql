-- نص الوحدة الكامل ونسبتها، وإعداد عرضها للمشارك (adr/0067).
--
-- ١ · عمودان اختياريان على الوحدة: النص الكامل (حتى 10000 حرف) والنسبة (حتى 200).
--     تعديلهما مفتوح مع قفل المادة لأنه لا يُزيح رقماً: الحرّاس الثلاثة على الوحدات
--     مقصورة على section_id وsequence وdeleted_at، فلا يُعاد تعريف أيٍّ منها.
-- ٢ · «إعداد العرض» على كل حقل مرتبط بالمادة: ظاهر · عند الطلب · مخفي. وافتراضه «مخفي»،
--     فلا يتغيّر ما يراه أحد حتى يغيّره المشرف.
-- ٣ · مدخلٌ واحد للكتابة `fn_set_unit_texts`: كلها أو لا شيء، على وحدات قائمة لا تُنشئها،
--     والخانة الفارغة تُفرغ حقلها. وأول الكلمات (label) لا يُمسّ إلا إذا حمل الملف عموده
--     (p_set_label)، وحدّه فيها 500 حرف. وكل كتابة سطرٌ في سجل التدقيق.
-- ٤ · لا سياسة جديدة: سياسات content_units على الصف كله، فالمشارك يقرأ نصوص مادة برنامجه،
--     والمشرف بـprograms.read، والزائر لا شيء. ولا منحة جدول جديدة.
--
-- تراجع: نعم، وفيه فقد النصوص المُدخلة (يُؤخذ db:backup قبل الدفع الحي):
--   drop function public.fn_set_unit_texts(uuid, jsonb, boolean);
--   alter table public.task_fields drop constraint chk_task_fields_text_display, drop column text_display;
--   drop type public.unit_text_display;
--   alter table public.content_units drop column full_text, drop column attribution;

-- ══ البنية ══
alter table public.content_units
  add column full_text text,
  add column attribution text;

alter table public.content_units
  add constraint chk_content_units_full_text
    check (full_text is null or char_length(btrim(full_text)) between 1 and 10000),
  add constraint chk_content_units_attribution
    check (attribution is null or char_length(btrim(attribution)) between 1 and 200);

comment on column public.content_units.full_text is
  'adr/0067 | نص الوحدة كما في مصدرها. ما بين ﴿ ﴾ يُعرض بخط المصحف. وإن خلا أول الكلمات عُرض أول ست كلمات منه ولا يُخزَّن.';
comment on column public.content_units.attribution is
  'adr/0067 | من تُنسب إليه الوحدة: الراوي أو القائل أو المصدر.';

create type public.unit_text_display as enum ('shown', 'on_demand', 'hidden');

alter table public.task_fields
  add column text_display public.unit_text_display not null default 'hidden';

alter table public.task_fields
  add constraint chk_task_fields_text_display
    check (is_material_linked or text_display = 'hidden');

comment on column public.task_fields.text_display is
  'adr/0067 | عرض نصوص الوحدات للمشارك في هذا الحقل: ظاهر · عند الطلب · مخفي. غير المرتبط بالمادة مخفيٌّ دائماً.';

-- ══ الكتابة ══
create function public.fn_set_unit_texts(p_program_id uuid, p_rows jsonb, p_set_label boolean default false)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bad    int;
  v_count  int;
  v_single boolean;
  v_before jsonb;
  v_after  jsonb;
begin
  if not public.fn_has_permission('programs.write', p_program_id) then
    raise exception 'لا صلاحية لك على مادة هذا البرنامج' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'لم يُكتب شيء: لا أسطر' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 10000 then
    raise exception 'لم يُكتب شيء: الأسطر أكثر من 10000' using errcode = '22023';
  end if;

  -- على قفل إعادة ترقيم المادة نفسه، فلا تتبدّل الأرقام بين الفحص والكتابة.
  perform pg_advisory_xact_lock(hashtextextended('material:' || p_program_id::text, 0));

  -- كل سطرٍ كائنٌ برقمٍ متّصل صحيح، وحقوله نصوص أو فارغة.
  select min(e.i) into v_bad
  from jsonb_array_elements(p_rows) with ordinality as e(x, i)
  where jsonb_typeof(e.x) <> 'object'
     or coalesce(e.x->>'sequence', '') !~ '^[1-9][0-9]{0,8}$'
     or coalesce(jsonb_typeof(e.x->'full_text'), 'null') not in ('string', 'null')
     or coalesce(jsonb_typeof(e.x->'attribution'), 'null') not in ('string', 'null')
     or coalesce(jsonb_typeof(e.x->'label'), 'null') not in ('string', 'null')
     or coalesce(e.x->>'id', '00000000-0000-0000-0000-000000000000')
          !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: السطر % بلا رقم وحدة صحيح', v_bad using errcode = '22023';
  end if;

  select s into v_bad
  from (select (x->>'sequence')::int as s from jsonb_array_elements(p_rows) x) r
  group by s having count(*) > 1
  order by s limit 1;
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: الوحدة % مكرّرة في الأسطر', v_bad using errcode = '22023';
  end if;

  select min((x->>'sequence')::int) into v_bad
  from jsonb_array_elements(p_rows) x
  where not exists (
    select 1 from public.content_units u
    where u.program_id = p_program_id and u.deleted_at is null
      and u.sequence = (x->>'sequence')::int
  );
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: الوحدة % غير موجودة في المادة', v_bad using errcode = '22023';
  end if;

  -- السطر الذي يحمل معرّف وحدته (التعديل الفردي) يُكتب عليها وحدها: إن تغيّر رقمها
  -- بين فتح الشاشة والحفظ رُفض، فلا يقع النص على وحدةٍ أخرى.
  select min((x->>'sequence')::int) into v_bad
  from jsonb_array_elements(p_rows) x
  where x->>'id' is not null
    and not exists (
      select 1 from public.content_units u
      where u.id = (x->>'id')::uuid and u.program_id = p_program_id and u.deleted_at is null
        and u.sequence = (x->>'sequence')::int
    );
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: تغيّر رقم الوحدة % منذ فتحت الصفحة — أعد فتحها', v_bad using errcode = '22023';
  end if;

  -- الحدود برسالةٍ تحمل رقم الوحدة. والقيود على الجدول باقيةٌ حارساً أخيراً.
  select min((x->>'sequence')::int) into v_bad
  from jsonb_array_elements(p_rows) x
  where char_length(btrim(x->>'full_text')) > 10000;
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: النص الكامل للوحدة % أطول من 10000 حرف', v_bad using errcode = '22023';
  end if;

  select min((x->>'sequence')::int) into v_bad
  from jsonb_array_elements(p_rows) x
  where char_length(btrim(x->>'attribution')) > 200;
  if v_bad is not null then
    raise exception 'لم يُكتب شيء: نسبة الوحدة % أطول من 200 حرف', v_bad using errcode = '22023';
  end if;

  if p_set_label then
    select min((x->>'sequence')::int) into v_bad
    from jsonb_array_elements(p_rows) x
    where char_length(btrim(x->>'label')) > 500;
    if v_bad is not null then
      raise exception 'لم يُكتب شيء: أول كلمات الوحدة % أطول من 500 حرف', v_bad using errcode = '22023';
    end if;
  end if;

  -- التعديل الفردي يُسجَّل بما قبله وما بعده، والاستيراد بعدده وأرقامه.
  v_single := jsonb_array_length(p_rows) = 1;
  if v_single then
    select jsonb_build_object('sequence', u.sequence, 'full_text', u.full_text,
                              'attribution', u.attribution, 'label', u.label)
      into v_before
    from public.content_units u
    where u.program_id = p_program_id and u.deleted_at is null
      and u.sequence = (p_rows->0->>'sequence')::int;
  end if;

  update public.content_units u
  set full_text   = nullif(btrim(r.full_text), ''),
      attribution = nullif(btrim(r.attribution), ''),
      label       = case when p_set_label then nullif(btrim(r.label), '') else u.label end
  from jsonb_to_recordset(p_rows) as r(sequence int, id uuid, full_text text, attribution text, label text)
  where u.program_id = p_program_id
    and u.deleted_at is null
    and u.sequence = r.sequence
    and (r.id is null or u.id = r.id);
  get diagnostics v_count = row_count;
  -- كلها أو لا شيء حقاً: وحدةٌ حُذفت بين الفحص والكتابة تُلغي الكتابة كلها.
  if v_count <> jsonb_array_length(p_rows) then
    raise exception 'لم يُكتب شيء: تغيّرت وحدات المادة أثناء الكتابة — أعد المحاولة' using errcode = '40001';
  end if;

  if v_single then
    select jsonb_build_object('sequence', u.sequence, 'full_text', u.full_text,
                              'attribution', u.attribution, 'label', u.label)
      into v_after
    from public.content_units u
    where u.program_id = p_program_id and u.deleted_at is null
      and u.sequence = (p_rows->0->>'sequence')::int;
  else
    v_after := jsonb_build_object(
      'count', v_count,
      'labels_set', p_set_label,
      'sequences', (select jsonb_agg((x->>'sequence')::int order by (x->>'sequence')::int)
                    from jsonb_array_elements(p_rows) x));
  end if;

  perform public.fn_write_audit('unit_texts_set', 'programs', p_program_id, v_before, v_after);
  return v_count;
end;
$$;

comment on function public.fn_set_unit_texts(uuid, jsonb, boolean) is
  'adr/0067 | يكتب النص الكامل والنسبة، وأول الكلمات مع p_set_label، على وحدات قائمة: كلها أو لا شيء، وسطرٌ في التدقيق. لا يُنشئ وحدات.';

-- ══ المنح ══
revoke all on function public.fn_set_unit_texts(uuid, jsonb, boolean) from public, anon;
grant execute on function public.fn_set_unit_texts(uuid, jsonb, boolean) to authenticated;
