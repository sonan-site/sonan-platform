import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * نص الوحدة الكامل ونسبتها وإعداد عرضها — الهجرة `20261202120000` (`adr/0067`).
 *
 * يقرؤهما المشارك في برنامجه والمشرف بصلاحيته وحدهما. ويكتبهما مدخلٌ واحد: كلها
 * أو لا شيء، على وحدات قائمة، وسطرٌ في التدقيق. وتعديلهما مفتوح مع قفل المادة،
 * والقفل على الترقيم باقٍ كما كان.
 */

let db: Client;
let sectionId: string;
let programId: string;
let otherProgramId: string;
let trackId: string;
let otherTrackId: string;
let writerRole: string;
let readerRole: string;

const WRITER = "00000000-0000-4000-8000-000000000671";
const READER = "00000000-0000-4000-8000-000000000672";
const STUDENT = "00000000-0000-4000-8000-000000000673";
const STRANGER = "00000000-0000-4000-8000-000000000674";
const OUTSIDER = "00000000-0000-4000-8000-000000000675";
const USERS = [WRITER, READER, STUDENT, STRANGER, OUTSIDER];

async function asRole<T>(role: "authenticated" | "anon", uid: string | null, work: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query(`set local role ${role}`);
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(uid ? { sub: uid, role } : { role }),
    ]);
    const result = await work();
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}
const asUser = <T>(uid: string, work: () => Promise<T>) => asRole("authenticated", uid, work);

type Row = { sequence: number; id?: string; full_text?: string | null; attribution?: string | null; label?: string | null };

const setTexts = (rows: Row[], { uid = WRITER, setLabel = false, program = programId } = {}) =>
  asUser(uid, () =>
    db.query<{ n: number }>(`select public.fn_set_unit_texts($1, $2::jsonb, $3) as n`, [
      program,
      JSON.stringify(rows),
      setLabel,
    ]),
  );

type Unit = { sequence: number; label: string | null; full_text: string | null; attribution: string | null };

async function unit(sequence: number, program = programId): Promise<Unit> {
  const { rows } = await db.query<Unit>(
    `select sequence, label, full_text, attribution from public.content_units
     where program_id = $1 and sequence = $2 and deleted_at is null`,
    [program, sequence],
  );
  return rows[0]!;
}

const readAs = (uid: string, program = programId) =>
  asUser(uid, () =>
    db.query<{ full_text: string | null; attribution: string | null }>(
      `select full_text, attribution from public.content_units where program_id = $1 and sequence = 1`,
      [program],
    ),
  );

const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();

  for (const [i, uid] of USERS.entries()) {
    await db.query(
      `insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`,
      [uid, `unit-texts-${i}@test.local`],
    );
    await db.query(`insert into public.profiles (user_id, full_name, phone) values ($1, 'حساب نص الوحدة', $2)`, [
      uid,
      `+96650006710${i}`,
    ]);
  }

  sectionId = await id(`insert into public.sections (name) values ('قسم نص الوحدة') returning id`);
  programId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج النصوص', 'unit-texts-test') returning id`,
    [sectionId],
  );
  otherProgramId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج آخر', 'unit-texts-other') returning id`,
    [sectionId],
  );
  trackId = await id(`insert into public.tracks (program_id, name) values ($1, 'م') returning id`, [programId]);
  otherTrackId = await id(`insert into public.tracks (program_id, name) values ($1, 'م') returning id`, [otherProgramId]);

  writerRole = await id(`insert into public.roles (name) values ('دور كاتب النصوص') returning id`);
  for (const code of ["programs.read", "programs.write"]) {
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [writerRole, code]);
  }
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [WRITER, writerRole]);
  readerRole = await id(`insert into public.roles (name) values ('دور قارئ النصوص') returning id`);
  await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, 'programs.read')`, [
    readerRole,
  ]);
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [READER, readerRole]);

  for (const program of [programId, otherProgramId]) {
    await asUser(WRITER, () =>
      db.query(`select public.fn_set_material_sections($1, $2::jsonb)`, [
        program,
        JSON.stringify([
          { name: "الإيمان", count: 5 },
          { name: "الطهارة", count: 5 },
        ]),
      ]),
    );
  }
  await db.query(
    `insert into public.participants (user_id, program_id, track_id, status, joined_at, judge_from)
     values ($1, $2, $3, 'registered', now(), now()), ($4, $5, $6, 'registered', now(), now())`,
    [STUDENT, programId, trackId, STRANGER, otherProgramId, otherTrackId],
  );
});

afterAll(async () => {
  if (sectionId) {
    const programs = [programId, otherProgramId].filter(Boolean);
    await db.query(`delete from public.audit_log where entity_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.participants where program_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.track_content_ranges where track_id = any($1::uuid[])`, [
      [trackId, otherTrackId].filter(Boolean),
    ]);
    await db.query(`delete from public.task_fields where program_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.content_units where program_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.material_sections where program_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.tracks where program_id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.programs where id = any($1::uuid[])`, [programs]);
    await db.query(`delete from public.sections where id = $1`, [sectionId]);
  }
  for (const role of [writerRole, readerRole].filter(Boolean)) {
    await db.query(`delete from public.user_roles where role_id = $1`, [role]);
    await db.query(`delete from public.role_permissions where role_id = $1`, [role]);
    await db.query(`delete from public.roles where id = $1`, [role]);
  }
  await db.query(`delete from public.profiles where user_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from auth.users where id = any($1::uuid[])`, [USERS]);
  await db?.end();
});

describe("الكتابة", () => {
  it("تكتب على الوحدات القائمة مشذّبةً، وتُرجع عددها", async () => {
    const { rows } = await setTexts([
      { sequence: 1, full_text: "  عن عمر ﵁ قال: سمعت ﴿إنما﴾  ", attribution: " عمر بن الخطاب " },
      { sequence: 2, full_text: "نص الثاني", attribution: null },
      { sequence: 6, full_text: "أول الطهارة", attribution: "أبو هريرة" },
    ]);
    expect(rows[0]!.n).toBe(3);
    expect(await unit(1)).toMatchObject({ full_text: "عن عمر ﵁ قال: سمعت ﴿إنما﴾", attribution: "عمر بن الخطاب" });
    expect(await unit(6)).toMatchObject({ full_text: "أول الطهارة", attribution: "أبو هريرة" });
  });

  it("**الخانة الفارغة تُفرغ حقلها**، والوحدة التي ليست في الأسطر لا تُمسّ", async () => {
    await setTexts([{ sequence: 6, full_text: "  ", attribution: "" }]);
    expect(await unit(6)).toMatchObject({ full_text: null, attribution: null });
    expect((await unit(1)).full_text).toBe("عن عمر ﵁ قال: سمعت ﴿إنما﴾");
  });

  it("لا تُنشئ وحدة: العدد قبل وبعد واحد", async () => {
    const count = async () =>
      (
        await db.query<{ n: number }>(
          `select count(*)::int as n from public.content_units where program_id = $1 and deleted_at is null`,
          [programId],
        )
      ).rows[0]!.n;
    const before = await count();
    await setTexts([{ sequence: 10, full_text: "آخر وحدة" }]);
    expect(await count()).toBe(before);
  });

  it("سطرٌ في التدقيق: الاستيراد بعدده وأرقامه، والفردي بما قبله وما بعده", async () => {
    await setTexts([
      { sequence: 3, full_text: "ث" },
      { sequence: 4, full_text: "ر" },
    ]);
    const { rows } = await db.query<{ actor_id: string; before: unknown; after: Record<string, unknown> }>(
      `select actor_id, before, after from public.audit_log
       where action = 'unit_texts_set' and entity_id = $1 order by created_at desc, id desc limit 2`,
      [programId],
    );
    expect(rows[0]).toMatchObject({ actor_id: WRITER, before: null, after: { count: 2, sequences: [3, 4], labels_set: false } });
    expect(rows[1]).toMatchObject({
      before: { sequence: 10, full_text: null },
      after: { sequence: 10, full_text: "آخر وحدة" },
    });
  });
});

describe("كلها أو لا شيء", () => {
  it("رقمٌ لا وحدة له يرفض الأسطر كلها", async () => {
    await expect(
      setTexts([
        { sequence: 2, full_text: "تغيير" },
        { sequence: 99, full_text: "لا وحدة" },
        { sequence: 3, full_text: "تغيير" },
      ]),
    ).rejects.toThrow(/الوحدة 99 غير موجودة/);
    expect((await unit(2)).full_text).toBe("نص الثاني");
    expect((await unit(3)).full_text).toBe("ث");
  });

  it("نصٌّ أطول من 10000 في سطرٍ من عشرة يرفض العشرة", async () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ sequence: i + 1, full_text: i === 7 ? "ح".repeat(10001) : "قصير" }));
    await expect(setTexts(rows)).rejects.toThrow(/للوحدة 8 أطول من 10000/);
    expect((await unit(1)).full_text).toBe("عن عمر ﵁ قال: سمعت ﴿إنما﴾");
  });

  it("ونسبةٌ أطول من 200، ورقمٌ مكرر، ورقمٌ غير صحيح", async () => {
    await expect(setTexts([{ sequence: 1, attribution: "ن".repeat(201) }])).rejects.toThrow(/أطول من 200/);
    await expect(setTexts([{ sequence: 1 }, { sequence: 1 }])).rejects.toThrow(/الوحدة 1 مكرّرة/);
    await expect(
      asUser(WRITER, () =>
        db.query(`select public.fn_set_unit_texts($1, $2::jsonb)`, [programId, JSON.stringify([{ sequence: "أ" }])]),
      ),
    ).rejects.toThrow(/السطر 1 بلا رقم وحدة صحيح/);
    await expect(setTexts([])).rejects.toThrow(/لا أسطر/);
  });

  it("**السطر بمعرّف وحدته يُكتب عليها وحدها:** معرّفٌ لا يطابق رقمه يُرفض", async () => {
    const { rows } = await db.query<{ id: string }>(
      `select id from public.content_units where program_id = $1 and sequence in (2, 3) order by sequence`,
      [programId],
    );
    const [second, third] = rows.map((r) => r.id);
    await expect(setTexts([{ sequence: 2, id: third!, full_text: "على غيرها" }])).rejects.toThrow(
      /تغيّر رقم الوحدة 2 منذ فتحت الصفحة/,
    );
    expect((await unit(2)).full_text).not.toBe("على غيرها");
    await expect(setTexts([{ sequence: 2, id: "ليس-معرّفاً" }])).rejects.toThrow(/السطر 1 بلا رقم وحدة صحيح/);
    const before = (await unit(2)).full_text;
    expect((await setTexts([{ sequence: 2, id: second!, full_text: before }])).rows[0]!.n).toBe(1);
  });

  it("والقيد على الجدول يمنع الطول الزائد ولو كُتب مباشرة", async () => {
    await expect(
      asUser(WRITER, () =>
        db.query(`update public.content_units set full_text = $2 where program_id = $1 and sequence = 1`, [
          programId,
          "ح".repeat(10001),
        ]),
      ),
    ).rejects.toThrow(/chk_content_units_full_text/);
  });
});

describe("أول الكلمات مع النصوص", () => {
  it("بلا عموده لا يُمسّ المكتوب", async () => {
    await db.query(`update public.content_units set label = 'مكتوب يدوياً' where program_id = $1 and sequence = 5`, [
      programId,
    ]);
    await setTexts([{ sequence: 5, full_text: "خامس", label: "لا يُكتب" }]);
    expect(await unit(5)).toMatchObject({ label: "مكتوب يدوياً", full_text: "خامس" });
  });

  it("**وبعموده:** المعبّأ يستبدل المكتوب، والفارغ يُفرغ، وما ليس في الأسطر لا يتغيّر", async () => {
    await db.query(`update public.content_units set label = 'يبقى' where program_id = $1 and sequence = 9`, [programId]);
    await setTexts(
      [
        { sequence: 5, full_text: "خامس", label: " إنما الأعمال " },
        { sequence: 4, full_text: "ر", label: "" },
      ],
      { setLabel: true },
    );
    expect((await unit(5)).label).toBe("إنما الأعمال");
    expect((await unit(4)).label).toBeNull();
    expect((await unit(9)).label).toBe("يبقى");
  });

  it("وحدّه 500 حرف", async () => {
    await expect(setTexts([{ sequence: 5, label: "ك".repeat(501) }], { setLabel: true })).rejects.toThrow(/أطول من 500/);
    expect((await unit(5)).label).toBe("إنما الأعمال");
  });
});

describe("القراءة", () => {
  it("المشارك في البرنامج يقرأ النص والنسبة", async () => {
    const { rows } = await readAs(STUDENT);
    expect(rows[0]).toMatchObject({ full_text: "عن عمر ﵁ قال: سمعت ﴿إنما﴾", attribution: "عمر بن الخطاب" });
  });

  it("**والمشارك في برنامجٍ آخر لا يقرأ شيئاً**", async () => {
    expect((await readAs(STRANGER)).rows).toHaveLength(0);
    expect((await readAs(STRANGER, otherProgramId)).rows).toHaveLength(1);
  });

  it("المشرف بـprograms.read يقرأ، وبلا صلاحية لا يقرأ", async () => {
    expect((await readAs(READER)).rows).toHaveLength(1);
    expect((await readAs(OUTSIDER)).rows).toHaveLength(0);
  });

  it("الزائر يُرفض على الجدول", async () => {
    await expect(
      asRole("anon", null, () => db.query(`select full_text from public.content_units limit 1`)),
    ).rejects.toThrow(/permission denied/);
  });

  it("الكتابة بـprograms.write وحدها", async () => {
    await expect(setTexts([{ sequence: 1, full_text: "س" }], { uid: READER })).rejects.toThrow(/لا صلاحية/);
    await expect(setTexts([{ sequence: 1, full_text: "س" }], { uid: STUDENT })).rejects.toThrow(/لا صلاحية/);
  });
});

describe("قفل المادة كما هو", () => {
  beforeAll(async () => {
    await db.query(`insert into public.track_content_ranges (track_id, from_sequence, to_sequence) values ($1, 1, 10)`, [
      trackId,
    ]);
  });

  it("**تحت نصيب مسار** يُكتب النص والنسبة", async () => {
    const { rows } = await setTexts([{ sequence: 7, full_text: "تحت القفل", attribution: "عائشة" }]);
    expect(rows[0]!.n).toBe(1);
  });

  it("وحذف وحدة وتغيير حجم قسم يُرفضان برسالة القفل نفسها", async () => {
    await expect(
      asUser(WRITER, () =>
        db.query(`update public.content_units set deleted_at = now() where program_id = $1 and sequence = 10`, [
          programId,
        ]),
      ),
    ).rejects.toThrow(/داخل نصيب مسار/);
    const { rows } = await db.query<{ id: string; name: string }>(
      `select id, name from public.material_sections where program_id = $1 and deleted_at is null order by sort_order`,
      [programId],
    );
    await expect(
      asUser(WRITER, () =>
        db.query(`select public.fn_set_material_sections($1, $2::jsonb)`, [
          programId,
          JSON.stringify([
            { id: rows[0]!.id, name: rows[0]!.name, count: 4 },
            { id: rows[1]!.id, name: rows[1]!.name, count: 5 },
          ]),
        ]),
      ),
    ).rejects.toThrow(/داخل نصيب مسار/);
  });
});

describe("إعداد العرض على الحقل", () => {
  it("الحقل الجديد «مخفي» افتراضاً، والمرتبط بالمادة يقبل «ظاهر»", async () => {
    const fieldId = await id(
      `insert into public.task_fields (program_id, label, kind, is_base) values ($1, 'حفظ', 'ranged', true) returning id`,
      [programId],
    );
    expect(
      (await db.query(`select text_display from public.task_fields where id = $1`, [fieldId])).rows[0].text_display,
    ).toBe("hidden");
    const { rowCount } = await asUser(WRITER, () =>
      db.query(`update public.task_fields set text_display = 'shown' where id = $1`, [fieldId]),
    );
    expect(rowCount).toBe(1);
  });

  it("**والعددي لا يكون إلا «مخفياً»**", async () => {
    await expect(
      db.query(
        `insert into public.task_fields (program_id, label, kind, is_material_linked, is_required, count_unit, text_display)
         values ($1, 'تلاوة', 'counted', false, false, 'صفحة', 'shown')`,
        [programId],
      ),
    ).rejects.toThrow(/chk_task_fields_text_display/);
  });
});
