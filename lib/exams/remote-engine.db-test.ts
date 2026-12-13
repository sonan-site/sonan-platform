import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * محرّك الاختبار عن بعد (`adr/0048`، الهجرة ٠٧٨).
 *
 * **الاختبار كلّه في معاملة واحدة تُتراجع في آخره:** نسبة الإنجاز تأتي من
 * `fn_progress_at`، وبناء تقدّمٍ حقيقي يحتاج خطةً وأياماً وأوقاتاً. فتُستبدل
 * الدالة داخل المعاملة بنظيرٍ يقرأ نسبةً يضبطها الاختبار — وتغيير البنية في
 * PostgreSQL يُتراجع كالبيانات، فلا يبقى منه شيء. والوقت داخل المعاملة ثابت،
 * فانقضاء الوقت يُحاكى بإرجاع بداية المحاولة.
 *
 * ومنذ `adr/0070`: وقتٌ واحد للمحاولة، والورقة كلها بين يدي المشارك يتنقّل فيها
 * ويغيّر أجوبته ثم يسلّم، ولا تخطّي، ونص الحديث يُفتح بزرّه ويُسجَّل.
 */

let db: Client;
let n = 0;

const ADMIN = "00000000-0000-4000-8000-000000000e11"; // exams.manage
const PLAYER = "00000000-0000-4000-8000-000000000e12";
const OTHER = "00000000-0000-4000-8000-000000000e13";

let programId: string;
let examId: string;
let participantId: string;
const right = new Map<string, string>(); // سؤال ← خياره الصحيح
const wrong = new Map<string, string>();

/** بهويّة مستخدم داخل المعاملة الكبرى — والخطأ يُتراجع إلى نقطته وحدها. */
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

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];
const progress = (pct: number, units: number) =>
  db.query(`update public.zz_progress set pct = $1, units = $2`, [pct, units]);

type Q = { id: string; text: string; has_text: boolean; selected: string[]; options: { id: string; text: string }[] };
type State = {
  status: string;
  index?: number;
  total?: number;
  answered?: number;
  seconds_left?: number | null;
  seconds_total?: number | null;
  questions?: Q[];
  percent?: number;
  passed?: boolean;
  late?: boolean;
};

const gate = async (uid = PLAYER) =>
  (await as<{ g: string[] }>(uid, `select public.fn_exam_gate($1) g`, [examId])).rows[0]?.g ?? [];
const start = (uid = PLAYER) => as<{ id: string }>(uid, `select public.fn_start_attempt($1) id`, [examId]);
const stateOf = async (attempt: string, uid = PLAYER, index: number | null = null) =>
  (await as<{ s: State }>(uid, `select public.fn_attempt_state($1, $2) s`, [attempt, index])).rows[0]?.s;
const answer = async (attempt: string, q: string, option: string | null) =>
  (await as<{ s: State }>(PLAYER, `select public.fn_answer_question($1, $2, $3::uuid[]) s`, [
    attempt,
    q,
    option ? [option] : [],
  ])).rows[0]!.s;
const submit = async (attempt: string, uid = PLAYER) =>
  as<{ s: State }>(uid, `select public.fn_submit_attempt($1) s`, [attempt]);
const reveal = (attempt: string, q: string, uid = PLAYER) =>
  as<{ t: string | null }>(uid, `select public.fn_question_text($1, $2) t`, [attempt, q]);
const paper = async (attempt: string): Promise<string[]> =>
  (await one(`select question_ids from public.remote_attempts where id = $1`, [attempt])).question_ids;

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();
  await db.query("begin");

  // نظير نسبة الإنجاز: يقرأ ما يضبطه الاختبار.
  await db.query(`create table public.zz_progress (pct numeric not null, units int not null)`);
  await db.query(`insert into public.zz_progress values (0, 0)`);
  await db.query(`grant select on public.zz_progress to authenticated`);
  await db.query(`
    create or replace function public.fn_progress_at_unchecked(p_participant_id uuid, p_at timestamptz)
    returns table (done_days int, day_count int, units int, share_size int, percent numeric, reach_sequence int)
    language sql stable security definer set search_path = ''
    as $f$ select 0, 40, z.units, 10, z.pct, null::int from public.zz_progress z $f$`);

  for (const [i, uid] of [ADMIN, PLAYER, OTHER].entries()) {
    await db.query(
      `insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`,
      [uid, `remote-${i}@test.local`],
    );
    await db.query(`insert into public.profiles (user_id, full_name) values ($1, 'حساب المحرّك')`, [uid]);
  }
  const role = (await one(`insert into public.roles (name) values ('دور المحرّك') returning id`)).id;
  await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, 'exams.manage')`, [role]);
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [ADMIN, role]);

  const section = (await one(`insert into public.sections (name) values ('قسم المحرّك') returning id`)).id;
  programId = (
    await one(`insert into public.programs (section_id, name, slug) values ($1, 'برنامج المحرّك', 'remote-engine') returning id`, [
      section,
    ])
  ).id;
  await db.query(
    `insert into public.content_units (program_id, sequence, label) select $1, g, 'وحدة ' || g from generate_series(1, 10) g`,
    [programId],
  );
  const track = (await one(`insert into public.tracks (program_id, name) values ($1, 'الأول') returning id`, [programId])).id;
  await db.query(`insert into public.track_content_ranges (track_id, from_sequence, to_sequence) values ($1, 1, 10)`, [track]);
  participantId = (
    await one(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'memorizing') returning id`,
      [PLAYER, programId, track],
    )
  ).id;

  // ستة أسئلة في الوحدات ١–٦، وسابعٌ في الوحدة ٩ لا يبلغه المشارك.
  for (const unit of [1, 2, 3, 4, 5, 6, 9]) {
    const { rows, error } = await as<{ id: string }>(ADMIN, `select public.fn_save_question($1, null, $2::jsonb) id`, [
      programId,
      JSON.stringify({
        unit_sequence: unit,
        text: `سؤال الوحدة ${unit}`,
        type: "single",
        options: [
          { text: "صحيح", correct: true },
          { text: "خطأ", correct: false },
        ],
      }),
    ]);
    if (error) throw new Error(error);
    const opts = await db.query(`select id, is_correct from public.question_options where question_id = $1`, [rows[0]!.id]);
    right.set(rows[0]!.id, opts.rows.find((o) => o.is_correct).id);
    wrong.set(rows[0]!.id, opts.rows.find((o) => !o.is_correct).id);
  }

  // سؤالٌ شفهيٌّ مفتوح في نطاقه: لا يدخل المرحلي أبداً.
  {
    const { error } = await as(ADMIN, `select public.fn_save_question($1, null, $2::jsonb)`, [
      programId,
      JSON.stringify({ unit_sequence: 2, text: "سمّع الحديث الثاني", usage: "oral", answer: "نصّه" }),
    ]);
    if (error) throw new Error(error);
  }

  examId = (
    await one(
      `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count,
                                 seconds_per_question, max_skips, max_attempts, entry_percentage)
       values ($1, 'المرحلي', 'remote', 'interim', 80, 3, 60, 1, 2, 75) returning id`,
      [programId],
    )
  ).id;
});

afterAll(async () => {
  await db.query("rollback");
  await db.end();
});

describe("البوّابة", () => {
  it("**دون نسبة الدخول يُمنع برسالته** — وبها يُفتح", async () => {
    await progress(50, 5);
    expect((await gate()).join(" ")).toMatch(/بإنجاز 75٪ .* إنجازك الآن 50٪/);
    expect((await start()).error).toMatch(/بإنجاز 75٪/);
    await progress(80, 6);
    expect(await gate()).toEqual([]);
  });

  it("وغير المسجّل لا يدخل", async () => {
    expect(await gate(OTHER)).toEqual(["لست مسجّلاً في هذا البرنامج"]);
  });
});

describe("المحاولة", () => {
  let attempt: string;

  it("**الأسئلة من نطاقه وحده، والصحيح لا يُرسل**", async () => {
    const started = await start();
    expect(started.error).toBeNull();
    attempt = started.rows[0]!.id;
    expect((await start()).rows[0]!.id).toBe(attempt); // البدء الثاني يستأنف

    const ids: string[] = (await one(`select question_ids from public.remote_attempts where id = $1`, [attempt])).question_ids;
    const units = await db.query(
      `select u.sequence from public.questions q join public.content_units u on u.id = q.content_unit_id where q.id = any($1::uuid[])`,
      [ids],
    );
    expect(units.rows.every((r) => r.sequence <= 6)).toBe(true);
    const open = await db.query(`select count(*)::int n from public.questions where id = any($1::uuid[]) and question_type = 'open'`, [ids]);
    expect(open.rows[0].n).toBe(0);

    const s = (await stateOf(attempt))!;
    expect(s).toMatchObject({ status: "open", index: 1, total: 3, answered: 0, seconds_total: 180 });
    expect(s.questions!.map((q) => q.id)).toEqual(ids); // الورقة كلها بترتيبها
    expect(JSON.stringify(s)).not.toMatch(/is_correct|correct/);
  });

  it("**وغيره لا يقرأ محاولته**", async () => {
    const { error } = await as(OTHER, `select public.fn_attempt_state($1)`, [attempt]);
    expect(error).toMatch(/المحاولة غير موجودة/);
  });

  it("**سؤالٌ خارج الورقة لا يُكتب جوابه**", async () => {
    const ids = await paper(attempt);
    const outside = [...right.keys()].find((q) => !ids.includes(q))!;
    const after = await answer(attempt, outside, right.get(outside)!);
    expect(after.late).toBe(true); // يُعلَم به المشارك
    expect(after.answered).toBe(0);
  });

  it("**ولا تخطّي** (adr/0070): الدالة محجوبة عن المشارك", async () => {
    const [first] = await paper(attempt);
    const skipped = await as(PLAYER, `select public.fn_skip_question($1, $2)`, [attempt, first]);
    expect(skipped.error).toMatch(/permission denied/);
  });

  it("**التسليم والنتيجة:** سؤالان من ثلاثة = 66.7٪ دون الاجتياز", async () => {
    const [a, b, c] = await paper(attempt);
    await answer(attempt, a!, right.get(a!)!);
    await answer(attempt, b!, right.get(b!)!);
    await answer(attempt, c!, wrong.get(c!)!);
    const done = (await submit(attempt)).rows[0]!.s;
    expect(done).toMatchObject({ status: "submitted", passed: false });
    expect(Number(done.percent)).toBe(66.7);
  });

  it("**السؤال المستعمَل لا يُعدَّل** — يُؤرشف", async () => {
    const used: string = (await one(`select question_ids[1] q from public.remote_attempts where id = $1`, [attempt])).q;
    const edit = await as(ADMIN, `select public.fn_save_question($1, $2, $3::jsonb)`, [
      programId,
      used,
      JSON.stringify({ unit_sequence: 1, text: "تعديل", type: "true_false", tf_answer: "صح" }),
    ]);
    expect(edit.error).toMatch(/استُعمل هذا السؤال/);
    const archive = await as(ADMIN, `update public.questions set deleted_at = now() where id = $1`, [used]);
    expect(archive.error).toBeNull();
  });

  it("**المحاولة الثانية ثم النفاد** — والمعتدّ أعلاهما", async () => {
    const second = await start();
    expect(second.error).toBeNull();
    const id2 = second.rows[0]!.id;
    expect(id2).not.toBe(attempt);
    // لا تكرار حتى يرى النطاق كله (الهجرة ٠٩٨): في نطاقه خمسة حيّة (الوحدات ١–٦ بلا المؤرشف)، رأى
    // منها اثنين حيّين في الأولى (والثالث أُرشف)، فالثانية: الثلاثة الباقية — ولا يتكرر شيء.
    const overlap = await one(
      `select cardinality(array(select unnest(a.question_ids) intersect select unnest(b.question_ids))) n
       from public.remote_attempts a, public.remote_attempts b where a.id = $1 and b.id = $2`,
      [attempt, id2],
    );
    expect(overlap.n).toBe(0);
    const seenAll = await one(
      `select count(distinct q)::int n from (
         select unnest(question_ids) q from public.remote_attempts where id in ($1, $2)
         union all select question_id from public.remote_answers where attempt_id = $1 and is_skipped
       ) s join public.questions x on x.id = s.q where x.deleted_at is null`,
      [attempt, id2],
    );
    expect(seenAll.n).toBe(5);
    for (const q of await paper(id2)) await answer(id2, q, wrong.get(q)!);
    const s = (await submit(id2)).rows[0]!.s;
    expect(Number(s.percent)).toBe(0);

    expect(await gate()).toEqual(["استنفدت محاولاتك"]);
    const best = await one(`select best_percent, passed, attempts from public.fn_exam_best($1, $2)`, [examId, participantId]);
    expect({ best: Number(best.best_percent), passed: best.passed, attempts: best.attempts }).toEqual({
      best: 66.7,
      passed: false,
      attempts: 2,
    });
  });

  it("**النتائج لمدير الاختبارات وحده**", async () => {
    const mine = await as<{ best_percent: string }>(ADMIN, `select best_percent from public.fn_exam_results($1)`, [examId]);
    expect(mine.rows.map((r) => Number(r.best_percent))).toEqual([66.7]);
    expect((await as(PLAYER, `select * from public.fn_exam_results($1)`, [examId])).error).toMatch(/لا تملك/);
  });

  it("**«اختباراتي» لصاحب المشاركة وحده** — بمحاولاته وموانعه", async () => {
    const mine = await as<{ name: string; attempts: number; passed: boolean; blockers: string[] }>(
      PLAYER,
      `select name, attempts, passed, blockers from public.fn_my_exams($1)`,
      [participantId],
    );
    expect(mine.rows).toEqual([{ name: "المرحلي", attempts: 2, passed: false, blockers: ["استنفدت محاولاتك"] }]);
    expect((await as(OTHER, `select * from public.fn_my_exams($1)`, [participantId])).rows).toHaveLength(0);
  });

  it("**«اختباراتي» لا تُحسب قبل النافذة بأسبوع**", async () => {
    const names = async () =>
      (await as<{ name: string }>(PLAYER, `select name from public.fn_my_exams($1)`, [participantId])).rows.map((r) => r.name);
    await db.query(`update public.exams set opens_at = now() + interval '10 days', closes_at = now() + interval '17 days' where id = $1`, [examId]);
    expect(await names()).toEqual([]);
    await db.query(`update public.exams set opens_at = now() + interval '3 days' where id = $1`, [examId]);
    expect(await names()).toEqual(["المرحلي"]);
  });

  it("**تغطية البنك لكل مسار ضمن نطاق الدخول**", async () => {
    const { rows } = await as<{ scope_units: number; available: number; needed: number }>(
      ADMIN,
      `select scope_units, available, needed from public.fn_bank_coverage($1) where exam_id = $2`,
      [programId, examId],
    );
    // المسار عشر وحدات، والدخول ٧٥٪ ← أول ثماني. والصالح للمرحلي ستةٌ في ١–٦ (المفتوح والتاسعة خارجه، وواحدٌ مؤرشف).
    // والمطلوب = الأسئلة × المحاولات — لكلها بلا تكرار (٠٨٦ · ٠٩٨)، ولا تخطّي (adr/0070): ٣ × ٢.
    expect(rows[0]).toEqual({ scope_units: 8, available: 5, needed: 6 });
  });

  it("**الإعدادات المقفلة بعد البدء** — والمخرج الرجعي بسببٍ مدقَّق", async () => {
    const change = await as(ADMIN, `update public.exams set pass_percentage = 70 where id = $1`, [examId]);
    expect(change.error).toMatch(/بدأ الاختبار: تغيير «نسبة الاجتياز»/);
    expect((await as(ADMIN, `update public.exams set name = 'المرحلي' where id = $1`, [examId])).error).toBeNull();
    expect((await as(ADMIN, `update public.exams set exam_type = 'oral' where id = $1`, [examId])).error).toMatch(/لا يتغيّران/);
    expect(
      (await as(ADMIN, `select public.fn_override_exam_settings($1, '{"pass_percentage": 70}'::jsonb, '')`, [examId])).error,
    ).toMatch(/اذكر سبب/);
    const ok = await as(ADMIN, `select public.fn_override_exam_settings($1, '{"pass_percentage": 70}'::jsonb, 'خطأٌ في الإدخال')`, [
      examId,
    ]);
    expect(ok.error).toBeNull();
    const audit = await one(
      `select after ->> 'reason' reason, before ->> 'pass_percentage' was from public.audit_log
       where action = 'exam_settings_changed' and entity_id = $1 order by created_at desc limit 1`,
      [examId],
    );
    expect(audit).toEqual({ reason: "خطأٌ في الإدخال", was: "80.00" });
    expect(
      (await as<{ locked: boolean }>(ADMIN, `select locked from public.fn_exam_lock_state($1) where exam_id = $2`, [programId, examId]))
        .rows[0]!.locked,
    ).toBe(true);
    await as(ADMIN, `select public.fn_override_exam_settings($1, '{"pass_percentage": 80}'::jsonb, 'إرجاع التجربة')`, [examId]);
  });

  it("**المهلة ثابتة، والمنقضية مسلَّمةٌ حكماً، والجواب بعدها مرفوض**", async () => {
    const exam2 = (
      await one(
        `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, seconds_per_question, max_skips, max_attempts)
         values ($1, 'تجربة المهلة', 'remote', 'interim', 50, 2, 60, 0, 3) returning id`,
        [programId],
      )
    ).id;
    const started = await as<{ id: string }>(PLAYER, `select public.fn_start_attempt($1) id`, [exam2]);
    expect(started.error).toBeNull();
    const att = started.rows[0]!.id;
    const deadline = async () => (await one(`select public.fn_attempt_deadline($1) d`, [att])).d as Date | null;
    const startedAt = (await one(`select started_at from public.remote_attempts where id = $1`, [att])).started_at as Date;
    // وقتٌ واحد من البدء: سؤالان × ٦٠ث + ٢ث هامش — بلا إغلاقٍ أو معه (adr/0070).
    expect((await deadline())!.getTime() - startedAt.getTime()).toBe(122_000);
    await db.query(`update public.exams set closes_at = now() + interval '1 minute' where id = $1`, [exam2]);
    expect((await deadline())!.getTime() - startedAt.getTime()).toBe(122_000);

    const [a, b] = await paper(att);
    await answer(att, a!, right.get(a!)!);
    expect((await deadline())!.getTime() - startedAt.getTime()).toBe(122_000); // لا تتحرك بالإجابة

    // بدأها قبل ثلاث دقائق: انقضت مهلتها.
    await db.query(`update public.remote_attempts set started_at = now() - interval '3 minutes' where id = $1`, [att]);
    const best = await one(`select attempts, best_percent from public.fn_exam_best($1, $2)`, [exam2, participantId]);
    expect(Number(best.best_percent)).toBe(50); // مسلَّمةٌ حكماً بما أُجيب، وغير المجاب خطأ
    const late = await answer(att, b!, right.get(b!)!);
    expect(late).toMatchObject({ status: "submitted", late: true });
    expect(Number(late.percent)).toBe(50); // والجواب المتأخر لا يُحسب
    const row = await one(
      `select a.submitted_at = public.fn_attempt_deadline(a.id) at_deadline,
              (select answered_at from public.remote_answers r where r.attempt_id = a.id and r.question_id = $2) b_answered
       from public.remote_attempts a where a.id = $1`,
      [att, b],
    );
    expect(row).toEqual({ at_deadline: true, b_answered: null });
  });

  it("**تمديد النافذة لا يُحيي محاولةً مهجورة** — تُختم بالإغلاق القديم", async () => {
    const exam3 = (
      await one(
        `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, seconds_per_question, max_skips, max_attempts, closes_at)
         values ($1, 'تجربة التمديد', 'remote', 'interim', 50, 2, 60, 0, 3, now() - interval '1 day') returning id`,
        [programId],
      )
    ).id;
    const qs = [...right.keys()].slice(0, 2);
    const att = (
      await one(
        `insert into public.remote_attempts (exam_id, participant_id, attempt_no, question_ids, started_at)
         values ($1, $2, 1, $3::uuid[], now() - interval '2 days') returning id`,
        [exam3, participantId, qs],
      )
    ).id;
    await db.query(`update public.exams set closes_at = now() + interval '7 days' where id = $1`, [exam3]);
    const row = await one(`select submitted_at is not null sealed from public.remote_attempts where id = $1`, [att]);
    expect(row.sealed).toBe(true);
  });

  it("**ولا كتابة مباشرة** في المحاولات", async () => {
    const { error } = await as(PLAYER, `update public.remote_attempts set skips_used = 0 where id = $1`, [attempt]);
    expect(error).toMatch(/permission denied/);
  });
});

describe("الوقت الواحد والتنقّل وإظهار النص (adr/0070)", () => {
  const HADITH = "عن أبي هريرة رضي الله عنه ﷺ… نصٌّ طويل ".repeat(80).trim(); // ~٣٢٠٠ حرف: فوق الحدّ القديم
  let exam4: string;
  let att: string;
  let qs: string[] = []; // [بنص، بلا نص، بنص]
  const ok = new Map<string, string>();
  const ko = new Map<string, string>();

  const save = async (unit: number, text: string, answerText: string, extra: Record<string, unknown> = {}) =>
    as<{ id: string }>(ADMIN, `select public.fn_save_question($1, null, $2::jsonb) id`, [
      programId,
      JSON.stringify({
        unit_sequence: unit,
        text,
        type: "single",
        answer: answerText,
        options: [
          { text: "صحيح", correct: true },
          { text: "خطأ", correct: false },
        ],
        ...extra,
      }),
    ]);

  beforeAll(async () => {
    for (const [i, t] of [HADITH, "", "حديثٌ آخر كامل"].entries()) {
      const { rows, error } = await save(7 + (i % 2), `سؤال التنقّل ${i + 1}`, t);
      if (error) throw new Error(error);
      const id = rows[0]!.id;
      qs.push(id);
      const opts = await db.query(`select id, is_correct from public.question_options where question_id = $1`, [id]);
      ok.set(id, opts.rows.find((o) => o.is_correct).id);
      ko.set(id, opts.rows.find((o) => !o.is_correct).id);
    }
    // أُغلقت النافذة قبل دقيقة، والمحاولة بدأت الآن: تأخذ وقتها كاملاً (قرار الراعي ١٣ ديسمبر).
    exam4 = (
      await one(
        `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, seconds_per_question,
                                   max_skips, max_attempts, closes_at)
         values ($1, 'تجربة التنقّل', 'remote', 'interim', 60, 3, 60, 0, 3, now() - interval '1 minute') returning id`,
        [programId],
      )
    ).id;
    att = (
      await one(
        `insert into public.remote_attempts (exam_id, participant_id, attempt_no, question_ids, started_at)
         values ($1, $2, 1, $3::uuid[], now()) returning id`,
        [exam4, participantId, qs],
      )
    ).id;
  });

  it("**الورقة كلها بوقتٍ واحد** ولو تجاوز الإغلاق، و`has_text` بحسب خانة الجواب", async () => {
    const s = (await stateOf(att))!;
    expect(s).toMatchObject({ status: "open", index: 1, total: 3, answered: 0, seconds_total: 180, seconds_left: 180 });
    expect(s.questions!.map((q) => [q.id, q.has_text, q.selected])).toEqual([
      [qs[0], true, []],
      [qs[1], false, []],
      [qs[2], true, []],
    ]);
    expect(JSON.stringify(s)).not.toMatch(/correct|هريرة/); // لا الصحيح ولا النص
  });

  it("**التنقّل وتغيير الجواب:** يُحفظ آخره ويُصحَّح به، والمسح يعيده بلا جواب", async () => {
    await answer(att, qs[2]!, ok.get(qs[2]!)!); // من الثالث أولاً
    await answer(att, qs[0]!, ko.get(qs[0]!)!);
    let s = await answer(att, qs[0]!, ok.get(qs[0]!)!); // رجع وغيّر
    expect(s.answered).toBe(2);
    expect(s.questions).toBeUndefined(); // الجواب لا يعيد الورقة
    expect((await stateOf(att))!.questions![0]!.selected).toEqual([ok.get(qs[0]!)]);

    s = await answer(att, qs[1]!, ok.get(qs[1]!)!);
    expect(s.answered).toBe(3);
    s = await answer(att, qs[1]!, null); // «امسح اختياري»
    expect(s.answered).toBe(2);
    expect((await stateOf(att))!.questions![1]!.selected).toEqual([]);
    const row = await one(`select answered_at from public.remote_answers where attempt_id = $1 and question_id = $2`, [att, qs[1]]);
    expect(row.answered_at).toBeNull();
  });

  it("**الانقطاع ثم العودة:** الأجوبة وآخر سؤالٍ عُرض والوقت الباقي كما هي", async () => {
    expect((await stateOf(att, PLAYER, 3))!.index).toBe(3);
    await db.query(`update public.remote_attempts set started_at = started_at - interval '50 seconds' where id = $1`, [att]);
    const s = (await stateOf(att))!; // عودةٌ بلا رقم
    expect(s).toMatchObject({ index: 3, answered: 2, seconds_left: 130 });
    expect(s.questions!.map((q) => q.selected)).toEqual([[ok.get(qs[0]!)], [], [ok.get(qs[2]!)]]);
    expect((await stateOf(att, PLAYER, 99))!.index).toBe(3); // رقمٌ خارج الورقة لا يُحفظ
  });

  it("**إظهار النص:** خانة الجواب كاملة، ويُسجَّل أول فتح ولا يغيّر الدرجة", async () => {
    const t = await reveal(att, qs[0]!);
    expect(t.error).toBeNull();
    expect(t.rows[0]!.t).toBe(HADITH);
    const opened = async (q: string) =>
      (await one(`select text_opened_at from public.remote_answers where attempt_id = $1 and question_id = $2`, [att, q]))
        ?.text_opened_at as Date | null | undefined;
    expect(await opened(qs[0]!)).not.toBeNull();
    await db.query(
      `update public.remote_answers set text_opened_at = '2026-01-01T00:00:00Z' where attempt_id = $1 and question_id = $2`,
      [att, qs[0]],
    );
    await reveal(att, qs[0]!);
    expect((await opened(qs[0]!))!.toISOString()).toBe("2026-01-01T00:00:00.000Z"); // الأول يبقى

    // سؤالٌ بلا نص: لا شيء، ولا يُسجَّل.
    expect((await reveal(att, qs[1]!)).rows[0]!.t).toBeNull();
    expect(await opened(qs[1]!)).toBeNull();
    // ولم يُفتح الثالث بعد، والجواب لم يتغيّر.
    expect(await opened(qs[2]!)).toBeNull();
    expect((await stateOf(att))!.questions![0]!.selected).toEqual([ok.get(qs[0]!)]);
  });

  it("**الصلاحيات:** النص لصاحب المحاولة المفتوحة لسؤالٍ في ورقته وحده، ولا قراءة مباشرة للخانة", async () => {
    expect((await reveal(att, qs[0]!, OTHER)).error).toMatch(/غير مفتوحة/);
    const outside = [...right.keys()][0]!;
    expect((await reveal(att, outside)).error).toMatch(/ليس في ورقتك/);
    const direct = await as(PLAYER, `select correct_answer_text from public.questions where id = $1`, [qs[0]]);
    expect(direct.rows).toHaveLength(0);
    const anon = await db.query(`select has_function_privilege('anon', 'public.fn_question_text(uuid, uuid)', 'EXECUTE') x`);
    expect(anon.rows[0].x).toBe(false);
    expect((await submit(att, OTHER)).error).toMatch(/المحاولة غير موجودة/);
  });

  it("**التسليم قبل الوقت:** يُصحَّح بآخر قيمة وغير المجاب خطأ، ثم لا جواب ولا نص", async () => {
    const done = (await submit(att)).rows[0]!.s;
    expect(done).toMatchObject({ status: "submitted", passed: true }); // ٢ من ٣ = 66.7 ≥ 60
    expect(Number(done.percent)).toBe(66.7);
    const late = await answer(att, qs[1]!, ok.get(qs[1]!)!);
    expect(late).toMatchObject({ status: "submitted", late: true });
    expect(Number(late.percent)).toBe(66.7);
    expect((await reveal(att, qs[2]!)).error).toMatch(/غير مفتوحة/);
    expect((await submit(att)).rows[0]!.s.status).toBe("submitted"); // التسليم الثاني لا يغيّر شيئاً
  });

  it("**النتائج تعدّ ما فُتح نصه** في أعلى محاولة", async () => {
    const { rows } = await as<{ texts_opened: number; best_percent: string }>(
      ADMIN,
      `select texts_opened, best_percent from public.fn_exam_results($1)`,
      [exam4],
    );
    expect(rows).toEqual([{ texts_opened: 1, best_percent: "66.7" }]);
  });

  it("**حدّا الخيار والجواب:** ٢٠٠٠ و٦٠٠٠ يُقبلان، و٢٠٠١ و٦٠٠١ يُرفضان", async () => {
    const opt = (n: number) => save(1, "سؤال الحدّ", "", { options: [{ text: "ب".repeat(n), correct: true }, { text: "خطأ", correct: false }] });
    expect((await opt(2000)).error).toBeNull();
    expect((await opt(2001)).error).toMatch(/chk_question_options_text/);
    expect((await save(1, "سؤال الجواب", "ج".repeat(6000))).error).toBeNull();
    expect((await save(1, "سؤال الجواب", "ج".repeat(6001))).error).toMatch(/chk_questions_answer/);
  });
});
