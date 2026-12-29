import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * الاختبار التجريبي (`adr/0073`): محاولاتٌ بلا وقتٍ ولا درجة، يعلّم فيها المختبِر على جوال المشارك
 * بأسماء معايير الخصم وما فُتح من الأحاديث، ونتيجته عدد السليم والأخطاء بأنواعها. ومعه قاعدتا السحب:
 * لا يجتمع سؤالان تتداخل أحاديثهما، والورقة موزّعة على الكتب بنسبة أحاديثها.
 *
 * **الاختبار كلّه في معاملة واحدة تُتراجع في آخره**، ونسبة الإنجاز من نظيرٍ يضبطه الاختبار كما في
 * `remote-engine.db-test.ts`.
 */

let db: Client;
let n = 0;

const ADMIN = "00000000-0000-4000-8000-000000000f11"; // exams.manage
const PLAYER = "00000000-0000-4000-8000-000000000f12";
const OTHER = "00000000-0000-4000-8000-000000000f13";

let programId: string;
let trackId: string;
let examId: string;
let participantId: string;
let bookA: string;
let bookB: string;
let hesitate: string;
let swap: string;
let narrator: string; // نمط التسميع: الفتح بخصم
let after: string; // نمط «ما بعده»: الفتح بلا خصم

async function as<T extends Record<string, unknown>>(
  uid: string,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; error: string | null }> {
  const sp = `sp${++n}`;
  await db.query(`savepoint ${sp}`);
  try {
    await db.query("set local role authenticated");
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: uid, role: "authenticated" }),
    ]);
    const { rows } = await db.query<T>(sql, params);
    await db.query("reset role");
    await db.query(`release savepoint ${sp}`);
    return { rows, error: null };
  } catch (error) {
    await db.query(`rollback to savepoint ${sp}`);
    await db.query("reset role");
    return { rows: [], error: (error as Error).message };
  }
}

async function scenario(fn: () => Promise<void>) {
  const sp = `sc${++n}`;
  await db.query(`savepoint ${sp}`);
  try {
    await fn();
  } finally {
    await db.query(`rollback to savepoint ${sp}`);
  }
}

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];

async function save(q: Record<string, unknown>): Promise<{ id: string | null; error: string | null }> {
  const { rows, error } = await as<{ id: string }>(ADMIN, `select public.fn_save_question($1, null, $2::jsonb) id`, [
    programId,
    JSON.stringify({ usage: "oral", score: 10, ...q }),
  ]);
  return { id: rows[0]?.id ?? null, error };
}

type TrialQ = { id: string; pattern: string | null; answer: string; opening_words: string | null; marked: boolean; opening_is_error?: boolean };
type TrialState = {
  status: string;
  total?: number;
  max_attempts?: number;
  criteria?: { id: string; label: string; value?: number }[];
  questions?: TrialQ[];
  result?: {
    total: number;
    marked: number;
    clean: number;
    unmarked: number;
    opened: number;
    score: number;
    max_score: number;
    percent: number | null;
    errors: { label: string; count: number }[];
  };
};

const start = (uid = PLAYER) => as<{ id: string }>(uid, `select public.fn_start_attempt($1) id`, [examId]);
const stateOf = async (attempt: string, uid = PLAYER) =>
  as<{ s: TrialState }>(uid, `select public.fn_trial_state($1) s`, [attempt]);
const mark = (attempt: string, q: string, criteria: string[] | null, opened: number[] = [], uid = PLAYER) =>
  as<{ s: { ok: boolean; late: boolean } }>(uid, `select public.fn_trial_mark($1, $2, $3::uuid[], $4::int[]) s`, [
    attempt,
    q,
    criteria,
    opened,
  ]);
const finish = (attempt: string) => as<{ s: TrialState }>(PLAYER, `select public.fn_trial_finish($1) s`, [attempt]);

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();
  await db.query("begin");

  await db.query(`create table public.zz_progress (units int not null, days int not null default 0)`);
  await db.query(`insert into public.zz_progress values (12)`);
  await db.query(`
    create or replace function public.fn_progress_at_unchecked(p_participant_id uuid, p_at timestamptz)
    returns table (done_days int, day_count int, units int, share_size int, percent numeric, reach_sequence int)
    language sql stable security definer set search_path = ''
    as $f$ select z.days, 40, z.units, 12, 50::numeric, null::int from public.zz_progress z $f$`);

  for (const [i, uid] of [ADMIN, PLAYER, OTHER].entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `trial-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name) values ($1, 'حساب التجريبي')`, [uid]);
  }
  const role = (await one(`insert into public.roles (name) values ('دور التجريبي') returning id`)).id;
  await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, 'exams.manage')`, [role]);
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [ADMIN, role]);

  const section = (await one(`insert into public.sections (name) values ('قسم التجريبي') returning id`)).id;
  programId = (
    await one(`insert into public.programs (section_id, name, slug) values ($1, 'برنامج التجريبي', 'trial-test') returning id`, [
      section,
    ])
  ).id;
  // كتابان: الأول ٨ أحاديث (١–٨)، والثاني ٤ (٩–١٢).
  await db.query(`select set_config('app.material_layout', 'on', true)`);
  bookA = (
    await one(`insert into public.material_sections (program_id, name, sort_order, unit_count) values ($1, 'الإيمان', 1, 8) returning id`, [
      programId,
    ])
  ).id;
  bookB = (
    await one(`insert into public.material_sections (program_id, name, sort_order, unit_count) values ($1, 'الطهارة', 2, 4) returning id`, [
      programId,
    ])
  ).id;
  await db.query(
    `insert into public.content_units (program_id, sequence, label, section_id)
     select $1, g, 'حديث ' || g, case when g <= 8 then $2::uuid else $3::uuid end from generate_series(1, 12) g`,
    [programId, bookA, bookB],
  );
  await db.query(`select set_config('app.material_layout', '', true)`);
  trackId = (await one(`insert into public.tracks (program_id, name) values ($1, 'الأول') returning id`, [programId])).id;
  await db.query(`insert into public.track_content_ranges (track_id, from_sequence, to_sequence) values ($1, 1, 12)`, [trackId]);
  participantId = (
    await one(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'memorizing') returning id`,
      [PLAYER, programId, trackId],
    )
  ).id;

  narrator = (
    await one(
      `insert into public.question_patterns (program_id, name, difficulty, opening_deduction) values ($1, 'التسميع', 'medium', 1) returning id`,
      [programId],
    )
  ).id;
  after = (
    await one(`insert into public.question_patterns (program_id, name, difficulty) values ($1, 'ما بعده', 'hard') returning id`, [programId])
  ).id;
  hesitate = (
    await one(`insert into public.deduction_criteria (program_id, label, deduction_value) values ($1, 'التردد', 0.5) returning id`, [programId])
  ).id;
  swap = (
    await one(`insert into public.deduction_criteria (program_id, label, deduction_value) values ($1, 'الإبدال بمرادف', 0.25) returning id`, [
      programId,
    ])
  ).id;

  // سؤالٌ لكل حديث: الأحاديث ١–١٢ ستة «ما بعده» بحديثين (١-٢، ٣-٤ …) بمفاتيحهما، فلا تداخل بينها.
  for (let u = 2; u <= 12; u += 2) {
    const r = await save({
      unit_sequence: u,
      text: `اقرأ الحديث ${u - 1} ثم أكمل التالي`,
      answer: `نص الحديث ${u - 1}\n\nنص الحديث ${u}`,
      opening_words: `مفتاح ${u - 1}\nمفتاح ${u}`,
      unit_sequences: [u - 1, u],
      pattern_id: after,
    });
    if (r.error) throw new Error(r.error);
  }

  examId = (
    await one(
      `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, max_attempts,
                                 opens_at, closes_at)
       values ($1, 'التجريبي', 'trial', 'interim', 0, 3, 3, now() - interval '1 day', now() + interval '30 days') returning id`,
      [programId],
    )
  ).id;
});

afterAll(async () => {
  await db?.query("rollback");
  await db?.end();
});

describe("الإعداد", () => {
  it("**التجريبي بلا وقتٍ ولا محكّمين ولا شرطٍ ولا نسبة دخول**، وفي المرحلة الأولى", async () => {
    for (const [col, val] of [
      ["seconds_per_question", 60],
      ["judge_count", 2],
      ["entry_percentage", 50],
      ["max_attempts", null],
    ] as const) {
      await scenario(async () => {
        const err = await db.query(`update public.exams set ${col} = $2 where id = $1`, [examId, val]).catch((e: Error) => e);
        expect((err as Error).message).toMatch(/chk_exams_settings_by_type/);
      });
    }
    await scenario(async () => {
      const err = await db
        .query(
          `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, max_attempts)
           values ($1, 'تجريبي نهائي', 'trial', 'final', 0, 3, 3)`,
          [programId],
        )
        .catch((e: Error) => e);
      expect((err as Error).message).toMatch(/chk_exams_settings_by_type/);
    });
  });
});

describe("البنك: كلمات الفتح وأحاديث السؤال", () => {
  it("**سطرٌ لكل حديث**، والأرقام من المادة، ولا فتح لسؤال عن بعد", async () => {
    await scenario(async () => {
      expect(
        (await save({ unit_sequence: 3, text: "سمّع", answer: "أ\n\nب", opening_words: "مفتاح وحيد" })).error,
      ).toMatch(/عدد الأسطر 1 وعدد الأحاديث 2/);
      expect((await save({ unit_sequence: 3, text: "سمّع", answer: "أ", unit_sequences: [3, 99] })).error).toMatch(
        /ليس في مادة البرنامج/,
      );
      const ok = await save({ unit_sequence: 3, text: "سمّع", answer: "أ\n\nب", opening_words: "م١\nم٢", unit_sequences: [3, 1, 3] });
      expect(ok.error).toBeNull();
      expect(await one(`select opening_words, unit_sequences from public.questions where id = $1`, [ok.id])).toEqual({
        opening_words: "م١\nم٢",
        unit_sequences: [1, 3],
      });
      const remote = await save({
        usage: "remote",
        unit_sequence: 3,
        text: "اختر",
        type: "single",
        opening_words: "م",
        options: [
          { text: "أ", correct: true },
          { text: "ب", correct: false },
        ],
      });
      expect(remote.error).toMatch(/للسؤال الشفهي وحده/);
    });
  });

  it("**المفتاح الغائب في التعديل يُبقي القيمة**", async () => {
    await scenario(async () => {
      const ok = await save({ unit_sequence: 5, text: "سمّع", answer: "أ", opening_words: "م", unit_sequences: [5] });
      const r = await as(ADMIN, `select public.fn_save_question($1, $2, $3::jsonb)`, [
        programId,
        ok.id,
        JSON.stringify({ usage: "oral", unit_sequence: 5, text: "سمّع معدّلاً", answer: "أ" }),
      ]);
      expect(r.error).toBeNull();
      expect((await one(`select opening_words from public.questions where id = $1`, [ok.id])).opening_words).toBe("م");
    });
  });
});

describe("المحاولة", () => {
  it("**بلا وقت**: تُستأنف، وتُختم بإغلاق النافذة", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      expect((await start()).rows[0]!.id).toBe(a);
      const s = (await stateOf(a)).rows[0]!.s;
      expect(s.status).toBe("open");
      expect(s.questions).toHaveLength(3);
      // الجواب والمفاتيح للمختبِر، والنمط بلا صعوبة، والمعايير بأسمائها بلا قيمها.
      expect(s.questions![0]!.opening_words).toMatch(/^مفتاح \d+\nمفتاح \d+$/);
      expect(s.questions![0]!.pattern).toBe("ما بعده");
      expect(JSON.stringify(s)).not.toMatch(/hard|deduction_value|"value"/);
      expect(s.criteria!.map((c) => c.label)).toEqual(["التردد", "الإبدال بمرادف"]);

      await db.query(`update public.exams set closes_at = now() - interval '1 second', opens_at = now() - interval '2 days' where id = $1`, [
        examId,
      ]);
      expect((await stateOf(a)).rows[0]!.s.status).toBe("submitted");
      expect((await one(`select submitted_at is not null s from public.remote_attempts where id = $1`, [a])).s).toBe(true);
    });
  });

  it("**التعليم بالتكرار والفتح**، والدرجة بحساب النهائي على المعلَّم وحده (adr/0076)", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      const [q1, q2, q3] = (await stateOf(a)).rows[0]!.s.questions!.map((q) => q.id);
      expect((await mark(a, q1!, [hesitate, hesitate, swap])).error).toBeNull();
      expect((await mark(a, q2!, [], [2])).error).toBeNull();
      expect((await mark(a, q2!, [], [3])).error).toMatch(/خارج أحاديث الجواب/);
      expect((await mark(a, q3!, [], [], OTHER)).error).toMatch(/غير موجودة/);

      const s = (await stateOf(a)).rows[0]!.s;
      expect(s.questions!.find((q) => q.id === q1)).toMatchObject({ marked: true, marks: { [hesitate]: 2, [swap]: 1 } });
      expect(s.questions!.find((q) => q.id === q3)!.marked).toBe(false);

      const done = (await finish(a)).rows[0]!.s;
      expect(done.status).toBe("submitted");
      // الفتح في «ما بعده» ليس خطأً: السؤال الثاني سليم.
      expect(done.result).toMatchObject({
        total: 3,
        marked: 2,
        clean: 1,
        unmarked: 1,
        opened: 1,
        errors: [
          { label: "التردد", count: 2 },
          { label: "الإبدال بمرادف", count: 1 },
        ],
      });
      expect((done.result as unknown as { mistakes: { errors: unknown[] }[] }).mistakes).toHaveLength(1);
      // الأول ١٠ − ٢×½ − ¼ = ٨٫٧٥، والثاني فتحه في «ما بعده» بلا خصم = ١٠، والثالث لم يُعلَّم فخارج الحساب.
      expect(done.result).toMatchObject({ score: 18.75, max_score: 20, percent: 93.8 });
      expect((await mark(a, q3!, [])).rows[0]!.s).toEqual({ ok: false, late: true });
    });
  });

  it("**الفتح في التسميع خطأٌ** يُعدّ في النتيجة، وبلا قيمته في ورقة المختبِر", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      const [q1] = (await stateOf(a)).rows[0]!.s.questions!.map((q) => q.id);
      await db.query(`set local session_replication_role = replica`);
      await db.query(`update public.questions set pattern_id = $2 where id = $1`, [q1, narrator]);
      await db.query(`set local session_replication_role = origin`);
      const s = (await stateOf(a)).rows[0]!.s;
      expect(s.questions!.find((q) => q.id === q1)).toMatchObject({ opening_is_error: true });
      await mark(a, q1!, [], [1, 2]);
      const r = (await finish(a)).rows[0]!.s.result!;
      expect(r).toMatchObject({ clean: 0, opened: 2, errors: [{ label: "مفتاح البداية", count: 2 }] });
      // مفتاحان في التسميع بخصم ١ لكلٍّ: ١٠ − ٢ = ٨ من ١٠.
      expect(r).toMatchObject({ score: 8, max_score: 10, percent: 80 });
    });
  });

  it("**«لم يحفظ» يخصم نصيب الحديث في التجريبي كالنهائي**، وسؤاله في «أحاديث تحتاج مراجعة» لا في الأخطاء (adr/0083 · adr/0085)", async () => {
    await scenario(async () => {
      const notMem = (
        await one(
          `insert into public.deduction_criteria (program_id, label, deduction_value, zeroes_question, sort_order)
           values ($1, 'لم يحفظ', 10, true, 99) returning id`,
          [programId],
        )
      ).id;
      const a = (await start()).rows[0]!.id;
      const qs = (await stateOf(a)).rows[0]!.s.questions!;
      const [q1, q2, q3] = qs.map((q) => q.id);
      // كل سؤالٍ «ما بعده» بحديثين.
      expect(qs[0]).toMatchObject({ hadiths: 2 });
      await mark(a, q1!, [notMem, notMem]);
      await mark(a, q2!, [notMem, hesitate]);
      await mark(a, q3!, []);
      const r = (await finish(a)).rows[0]!.s.result as unknown as {
        clean: number;
        score: number;
        max_score: number;
        errors: { label: string; count: number }[];
        mistakes: { text: string }[];
        review: { text: string; answer: string }[];
      };
      // الأول نُسي حديثاه فصفر، والثاني نُسي نصفه مع تردّد: ٥ − ½، والثالث سليم ١٠.
      expect(r).toMatchObject({ clean: 1, score: 14.5, max_score: 30, errors: [{ label: "التردد", count: 1 }] });
      expect(r.review).toHaveLength(2);
      expect(r.review[0]!.answer).toMatch(/نص الحديث/);
      // الأول «لم يحفظ» وحده فلا يُكرَّر في الأخطاء، والثاني فيه تردّدٌ معه.
      expect(r.mistakes).toHaveLength(1);
    });
  });

  it("**أسئلة النهائي من الخطة كاملة** ولو بلغ أقل منها، والتجريبي ممّا بلغه (adr/0083)", async () => {
    await scenario(async () => {
      await db.query(`update public.zz_progress set units = 4`);
      const oral = (
        await one(
          `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, judge_count, award_percentage,
                                     entry_percentage)
           values ($1, 'النهائي', 'oral', 'final', 80, 3, 2, 90, 80) returning id`,
          [programId],
        )
      ).id;
      await db.query(
        `insert into public.exam_eligibility (exam_id, participant_id, percent, units, prerequisite_passed, eligible, computed_at, track_id)
         values ($1, $2, 33.3, 4, true, true, now(), $3)`,
        [oral, participantId, trackId],
      );
      const unitsIn = async (exam: string) =>
        (
          await db.query(
            `select max(u.sequence) top, count(*)::int n from public.fn_exam_pool($1, $2, '{}') x
             join public.questions q on q.id = x join public.content_units u on u.id = q.content_unit_id`,
            [exam, participantId],
          )
        ).rows[0] as { top: number; n: number };
      expect(await unitsIn(oral)).toEqual({ top: 12, n: 6 });
      expect(await unitsIn(examId)).toEqual({ top: 4, n: 2 });
    });
  });

  it("**المعايير قبل البدء** لمن يحق له الاختبار وحده، بلا قيمها (adr/0076)", async () => {
    await scenario(async () => {
      const mine = await as<{ label: string }>(PLAYER, `select * from public.fn_exam_criteria($1)`, [examId]);
      expect(mine.error).toBeNull();
      expect(mine.rows.length).toBeGreaterThan(0);
      expect(Object.keys(mine.rows[0]!).sort()).toEqual(["description", "id", "label"]);
      const other = await as<{ label: string }>(OTHER, `select * from public.fn_exam_criteria($1)`, [examId]);
      expect(other.rows).toHaveLength(0);
    });
  });

  it("**رأس الحديث يُعدَّل في السؤال المستعمَل**، ولا شيء غيره (adr/0077)", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      const [q1] = (await stateOf(a)).rows[0]!.s.questions!.map((q) => q.id);
      await db.query(`update public.questions set opening_words = $2 where id = $1`, [q1, "رأسٌ جديد"]);
      expect((await one(`select opening_words from public.questions where id = $1`, [q1])).opening_words).toBe("رأسٌ جديد");
      const refused = async (sql: string) => {
        await db.query(`savepoint heads`);
        await expect(db.query(sql, [q1])).rejects.toThrow(/أرشفه وأضف بديله/);
        await db.query(`rollback to savepoint heads`);
      };
      await refused(`update public.questions set text = text || '.' where id = $1`);
      await refused(`update public.questions set opening_words = 'آخر', text = text || '.' where id = $1`);
    });
  });

  it("**ضبط السؤال الشفهي المستعمَل يُصحَّح**: حركاتٌ وعلامات وقف لا حروف (adr/0084)", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      const [q1] = (await stateOf(a)).rows[0]!.s.questions!.map((q) => q.id);
      const before = "عَنْ عُمَرَ بْنَ الْخَطَّابِ قَالَ: قَالَ: رَسُولُ اللَّهِ";
      const after = "عَنْ عُمَرَ بْنِ الْخَطَّابِ قَالَ: قَالَ رَسُولُ اللَّهِ";
      // السؤال المستعمَل نصّه آخر، فيُحقن النص المضبوط خطأً والمشغّلُ معطَّل (والمشهد كله يُتراجع).
      await db.query(`alter table public.questions disable trigger user`);
      await db.query(`update public.questions set text = $2, correct_answer_text = $2 where id = $1`, [q1, before]);
      await db.query(`alter table public.questions enable trigger user`);

      await db.query(`update public.questions set text = $2, correct_answer_text = $2 where id = $1`, [q1, after]);
      expect(await one(`select text, correct_answer_text from public.questions where id = $1`, [q1])).toEqual({
        text: after,
        correct_answer_text: after,
      });
      // ومعها كلمات الفتح كما في adr/0077.
      await db.query(`update public.questions set text = $2, opening_words = 'رأس' where id = $1`, [q1, before]);

      const refused = async (sql: string, params: unknown[]) => {
        await db.query(`savepoint marks`);
        await expect(db.query(sql, params)).rejects.toThrow(/أرشفه وأضف بديله/);
        await db.query(`rollback to savepoint marks`);
      };
      // حرفٌ واحد يتغيّر: يُمنع.
      await refused(`update public.questions set text = $2 where id = $1`, [q1, before.replace("عُمَرَ", "عُمَيْرَ")]);
      await refused(`update public.questions set correct_answer_text = $2 where id = $1`, [q1, `${after} زيادة`]);
      // الضبط مع عمودٍ آخر: يُمنع.
      await refused(`update public.questions set text = $2, score = score + 1 where id = $1`, [q1, after]);
    });
  });

  it("**ثلاث محاولات تُحسب عند البدء**، ولا «اجتزت»", async () => {
    await scenario(async () => {
      for (let i = 0; i < 3; i++) {
        const a = (await start()).rows[0]!.id;
        expect((await finish(a)).error).toBeNull();
      }
      const g = (await as<{ g: string[] }>(PLAYER, `select public.fn_exam_gate($1) g`, [examId])).rows[0]!.g;
      expect(g).toEqual(["استنفدت محاولاتك"]);
      const mine = (
        await as<{ exam_type: string; passed: boolean; best_percent: number | null; attempts: number }>(
          PLAYER,
          `select exam_type, passed, best_percent, attempts from public.fn_my_exams($1) where exam_id = $2`,
          [participantId, examId],
        )
      ).rows[0];
      expect(mine).toEqual({ exam_type: "trial", passed: false, best_percent: null, attempts: 3 });
    });
  });

  it("**الأسئلة مما بلغه الآن**: أقل من ثلاثة لا يبدأ (adr/0074)", async () => {
    await scenario(async () => {
      await db.query(`update public.zz_progress set units = 4`);
      expect((await start()).error).toMatch(/٣ أسئلة على الأقل/);
    });
  });

  it("**الورقة بقدر ما بلغه** حتى عدد أسئلته (adr/0074)", async () => {
    await scenario(async () => {
      await db.query(`update public.exams set question_count = 5 where id = $1`, [examId]);
      await db.query(`update public.zz_progress set units = 6`);
      const a = (await start()).rows[0]!.id;
      expect((await stateOf(a)).rows[0]!.s.questions).toHaveLength(3);
    });
  });
});

describe("رحلتي والإدارة", () => {
  it("**اختبارٌ عن بعد أُغلق ولم يدخله لا يظهر**، ومن دخله يبقى له", async () => {
    await scenario(async () => {
      const interim = (
        await one(
          `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, seconds_per_question,
                                     max_skips, max_attempts, opens_at, closes_at)
           values ($1, 'المرحلي', 'remote', 'interim', 80, 3, 60, 0, 2, now() - interval '9 days', now() - interval '1 day') returning id`,
          [programId],
        )
      ).id;
      const list = async () =>
        (await as<{ exam_id: string }>(PLAYER, `select exam_id from public.fn_my_exams($1)`, [participantId])).rows.map((r) => r.exam_id);
      expect(await list()).toEqual([examId]);
      await db.query(
        `insert into public.remote_attempts (exam_id, participant_id, attempt_no, question_ids, submitted_at)
         values ($1, $2, 1, '{}', now() - interval '2 days')`,
        [interim, participantId],
      );
      expect(await list()).toContain(interim);
    });
  });

  it("**الأرقام بلا أسماء**، والإعلان مرة لمن يحقّ له وفي النافذة وحدها", async () => {
    await scenario(async () => {
      const a = (await start()).rows[0]!.id;
      const [q1] = (await stateOf(a)).rows[0]!.s.questions!.map((q) => q.id);
      await mark(a, q1!, [hesitate]);
      await finish(a);
      const stats = (await as<{ s: Record<string, unknown> }>(ADMIN, `select public.fn_trial_stats($1) s`, [examId])).rows[0]!.s;
      expect(stats).toMatchObject({ eligible: 1, participants: 1, attempts: 1, finished: 1, marked: 1, clean: 0 });
      expect(JSON.stringify(stats)).not.toMatch(/حساب التجريبي|full_name/);
      expect((await as(PLAYER, `select public.fn_trial_stats($1)`, [examId])).error).toMatch(/لا تملك/);

      const announce = () => as<{ n: number }>(ADMIN, `select public.fn_announce_trial($1) n`, [examId]);
      expect((await announce()).rows[0]!.n).toBe(1);
      expect((await announce()).rows[0]!.n).toBe(0);
      const note = (
        await as<{ body: string }>(PLAYER, `select body from public.fn_my_notifications() where kind = 'trial_opened'`)
      ).rows[0];
      expect(note!.body).toBe("التجريبي");
      await db.query(`update public.exams set opens_at = now() + interval '1 day', closes_at = now() + interval '9 days' where id = $1`, [
        examId,
      ]);
      expect((await announce()).error).toMatch(/ليست مفتوحة/);
    });
  });
});

describe("تذكير التجريبي (adr/0082)", () => {
  const remind = () => as<{ n: number }>(ADMIN, `select public.fn_remind_trial($1) n`, [examId]);

  it("لمن أتمّ **عشرة أيام** ولم يجرّب، مرةً للاختبار، وبموعد إغلاقه", async () => {
    await scenario(async () => {
      await db.query(`update public.zz_progress set days = 9`);
      expect((await remind()).rows[0]!.n).toBe(0);
      await db.query(`update public.zz_progress set days = 10`);
      expect((await remind()).rows[0]!.n).toBe(1);
      expect((await remind()).rows[0]!.n).toBe(0);
      const note = (
        await as<{ body: string }>(PLAYER, `select body from public.fn_my_notifications() where kind = 'trial_reminder'`)
      ).rows[0];
      const closes = (await one(`select closes_at from public.exams where id = $1`, [examId])).closes_at as Date | null;
      expect(note!.body === null ? null : Date.parse(note!.body)).toBe(closes ? closes.getTime() : null);
    });
  });

  it("لا يصل **من جرّب**، ولا يرسله غير المدير، ولا خارج النافذة", async () => {
    await scenario(async () => {
      await db.query(`update public.zz_progress set days = 20`);
      await start();
      expect((await remind()).rows[0]!.n).toBe(0);
      expect((await as(PLAYER, `select public.fn_remind_trial($1)`, [examId])).error).toMatch(/لا تملك/);
      await db.query(`update public.exams set opens_at = now() + interval '1 day', closes_at = now() + interval '9 days' where id = $1`, [
        examId,
      ]);
      expect((await remind()).error).toMatch(/ليست مفتوحة/);
    });
  });
});

describe("السحب (adr/0073)", () => {
  const draw = async (count: number) =>
    (await one(`select public.fn_draw_paper($1, $2, $3, '{}', null, false) ids`, [examId, participantId, count])).ids as string[];
  const unitsOf = async (ids: string[]) =>
    (
      await db.query(
        `select coalesce(q.unit_sequences, array[u.sequence]) hs, u.section_id book from public.questions q
         join public.content_units u on u.id = q.content_unit_id where q.id = any($1::uuid[])`,
        [ids],
      )
    ).rows as { hs: number[]; book: string }[];

  it("**لا يجتمع سؤالان تتداخل أحاديثهما** ولو بغير وحدتهما", async () => {
    await scenario(async () => {
      // سؤالٌ على الحديث ٧ وحده، وأحاديثه تمسّ ٥ و٦: يتداخل مع «ما بعده» (٥-٦) فلا يجتمعان.
      await save({ unit_sequence: 7, text: "سمّع", answer: "أ", unit_sequences: [5, 6, 7], pattern_id: narrator });
      for (let i = 0; i < 20; i++) {
        const all = (await unitsOf(await draw(6))).flatMap((r) => r.hs);
        expect(new Set(all).size).toBe(all.length);
      }
    });
  });

  it("**الأصل وتابعه يجتمعان** وإن كانا على حديثٍ واحد", async () => {
    await scenario(async () => {
      const parent = (await one(`select id from public.questions where program_id = $1 and unit_sequences = '{1,2}'`, [programId])).id;
      const child = await save({ unit_sequence: 2, text: "تابع", answer: "أ", parent_question_id: parent });
      expect(child.error).toBeNull();
      let together = 0;
      for (let i = 0; i < 30; i++) {
        const ids = await draw(6);
        if (ids.includes(parent)) {
          expect(ids).toContain(child.id);
          together++;
        }
      }
      expect(together).toBeGreaterThan(0);
    });
  });

  it("**الورقة على الكتب بنسبة أحاديثها**، وتُرخى الحصة إن قصرت الورقة", async () => {
    await scenario(async () => {
      // ثلاثة أسئلة: ٨ من ١٢ حديثاً في الأول ⟵ ٢، و٤ في الثاني ⟵ ١.
      for (let i = 0; i < 15; i++) {
        const books = (await unitsOf(await draw(3))).map((r) => r.book);
        expect(books.filter((b) => b === bookA)).toHaveLength(2);
        expect(books.filter((b) => b === bookB)).toHaveLength(1);
      }
      // الثاني بلا أسئلة شفهية: الورقة كاملة من الأول.
      await db.query(
        `update public.questions set deleted_at = now() where program_id = $1
           and content_unit_id in (select id from public.content_units where section_id = $2)`,
        [programId, bookB],
      );
      expect(await draw(3)).toHaveLength(3);
    });
  });
});
