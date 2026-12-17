import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { difficultyQuotas } from "./difficulty";

/**
 * أنماط الأسئلة وتوزيع الصعوبة والسؤال التابع — `adr/0069` (الهجرة `20261208100000`).
 *
 * كله في معاملة تُتراجع، والسيناريوهات في نقاط حفظٍ تُتراجع. نصيب المسار ستون وحدة، والمشارك بلغها كلها
 * (نظيرٌ لنسبة الإنجاز). وسبعة أنماط بقيم المسابقة: سهلٌ واحد، وثلاثة متوسطة، وثلاثة صعبة، لكلٍّ ١٢ سؤالاً.
 */

let db: Client;
let n = 0;

const ADMIN = "00000000-0000-4000-8000-000000000d21";
const PLAYER = "00000000-0000-4000-8000-000000000d22";
const JUDGE = "00000000-0000-4000-8000-000000000d23";
const OTHER = "00000000-0000-4000-8000-000000000d24";

let programId: string;
let trackId: string;
let examId: string;
let oralId: string;
let participantId: string;
const pattern = new Map<string, string>(); // اسم ← معرّف
const patternOf = new Map<string, string>(); // سؤال ← اسم نمطه
const levelOf = new Map<string, number>(); // سؤال ← ١ سهل · ٢ متوسط · ٣ صعب · ٠ بلا نمط
const wrongOption = new Map<string, string>();

const PATTERNS: [string, "easy" | "medium" | "hard", number][] = [
  ["E1", "easy", 1],
  ["M1", "medium", 1],
  ["M2", "medium", 2],
  ["M3", "medium", 3],
  ["H1", "hard", 1],
  ["H2", "hard", 2],
  ["H3", "hard", 3],
];
const LEVEL = { easy: 1, medium: 2, hard: 3 } as const;

async function as<T extends Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
  const sp = `sp${++n}`;
  await db.query(`savepoint ${sp}`);
  try {
    await db.query("set local role authenticated");
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    const { rows } = await db.query<T>(sql, params);
    await db.query("reset role");
    await db.query(`release savepoint ${sp}`);
    return { rows, error: null as string | null };
  } catch (error) {
    await db.query(`rollback to savepoint ${sp}`);
    await db.query("reset role");
    return { rows: [] as T[], error: (error as Error).message };
  }
}

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];

/** سيناريو يُتراجع عنه كله بعد انتهائه. */
async function scenario(fn: () => Promise<void>) {
  const sp = `sc${++n}`;
  await db.query(`savepoint ${sp}`);
  try {
    await fn();
  } finally {
    await db.query(`rollback to savepoint ${sp}`);
  }
}

async function addQuestion(
  name: string | null,
  unit: number,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const { rows, error } = await as<{ id: string }>(ADMIN, `select public.fn_save_question($1, null, $2::jsonb) id`, [
    programId,
    JSON.stringify({
      unit_sequence: unit,
      usage: "both",
      answer: "الجواب",
      text: `سؤال ${name ?? "بلا نمط"} ${unit}`,
      type: "single",
      pattern_id: name ? pattern.get(name) : null,
      options: [
        { text: "صحيح", correct: true },
        { text: "خطأ", correct: false },
      ],
      ...extra,
    }),
  ]);
  if (error) throw new Error(error);
  const id = rows[0]!.id;
  patternOf.set(id, name ?? "-");
  levelOf.set(id, name ? LEVEL[PATTERNS.find((p) => p[0] === name)![1]] : 0);
  wrongOption.set(id, (await one(`select id from public.question_options where question_id = $1 and not is_correct`, [id])).id);
  return id;
}

async function paper(count: number, exam = examId, leastSeen = false): Promise<string[]> {
  if (exam === examId) await db.query(`update public.exams set question_count = $2 where id = $1`, [exam, count]);
  return (
    await one(`select public.fn_draw_paper($1, $2, $3, '{}', null, $4) ids`, [exam, participantId, count, leastSeen])
  ).ids;
}

const byLevel = (ids: string[]) => [1, 2, 3].map((l) => ids.filter((q) => levelOf.get(q) === l).length);
const byPattern = (ids: string[], names: string[]) => names.map((p) => ids.filter((q) => patternOf.get(q) === p).length);

/** محاولةٌ كاملة يُجاب فيها خطأً — وتُرجع أسئلتها. */
async function attempt(): Promise<string[]> {
  const started = await as<{ id: string }>(PLAYER, `select public.fn_start_attempt($1) id`, [examId]);
  if (started.error) throw new Error(started.error);
  const id = started.rows[0]!.id;
  const ids: string[] = (await one(`select question_ids from public.remote_attempts where id = $1`, [id])).question_ids;
  // الورقة كلها ثم التسليم (adr/0070).
  for (const q of ids) {
    const r = await as(PLAYER, `select public.fn_answer_question($1, $2, $3::uuid[])`, [id, q, [wrongOption.get(q)!]]);
    if (r.error) throw new Error(r.error);
  }
  const done = await as(PLAYER, `select public.fn_submit_attempt($1)`, [id]);
  if (done.error) throw new Error(done.error);
  return ids;
}

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();
  await db.query("begin");

  await db.query(`
    create or replace function public.fn_progress_at_unchecked(p_participant_id uuid, p_at timestamptz)
    returns table (done_days int, day_count int, units int, share_size int, percent numeric, reach_sequence int)
    language sql stable security definer set search_path = ''
    as $f$ select 30, 30, 60, 60, 100::numeric, null::int $f$`);

  for (const [i, uid] of [ADMIN, PLAYER, JUDGE, OTHER].entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `patterns-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name) values ($1, 'حساب الأنماط')`, [uid]);
  }
  for (const [code, uid] of [
    ["exams.manage", ADMIN],
    ["exams.judge", JUDGE],
  ] as const) {
    const role = (await one(`insert into public.roles (name) values ($1) returning id`, [`دور ${code}`])).id;
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [role, code]);
    await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [uid, role]);
  }

  const section = (await one(`insert into public.sections (name) values ('قسم الأنماط') returning id`)).id;
  programId = (
    await one(`insert into public.programs (section_id, name, slug) values ($1, 'برنامج الأنماط', 'patterns-test') returning id`, [
      section,
    ])
  ).id;
  await db.query(
    `insert into public.content_units (program_id, sequence, label) select $1, g, 'وحدة ' || g from generate_series(1, 60) g`,
    [programId],
  );
  trackId = (await one(`insert into public.tracks (program_id, name) values ($1, 'الأول') returning id`, [programId])).id;
  await db.query(`insert into public.track_content_ranges (track_id, from_sequence, to_sequence) values ($1, 1, 60)`, [trackId]);
  participantId = (
    await one(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'memorizing') returning id`,
      [PLAYER, programId, trackId],
    )
  ).id;

  for (const [name, difficulty, order] of PATTERNS) {
    const { rows, error } = await as<{ id: string }>(
      ADMIN,
      `insert into public.question_patterns (program_id, name, difficulty, sort_order) values ($1, $2, $3, $4) returning id`,
      [programId, name, difficulty, order],
    );
    if (error) throw new Error(error);
    pattern.set(name, rows[0]!.id);
  }
  for (const [p, name] of PATTERNS.map((x) => x[0]).entries()) {
    for (let k = 0; k < 12; k++) await addQuestion(name, ((p * 12 + k) % 60) + 1);
  }

  examId = (
    await one(
      `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, seconds_per_question,
                                 max_skips, max_attempts, difficulty_easy_pct, difficulty_medium_pct, difficulty_hard_pct)
       values ($1, 'المرحلي', 'remote', 'interim', 100, 20, 60, 1, 4, 20, 50, 30) returning id`,
      [programId],
    )
  ).id;
  oralId = (
    await one(
      `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, judge_count,
                                 award_percentage, difficulty_easy_pct, difficulty_medium_pct, difficulty_hard_pct)
       values ($1, 'النهائي', 'oral', 'final', 80, 15, 3, 90, 20, 50, 30) returning id`,
      [programId],
    )
  ).id;
  await db.query(
    `insert into public.exam_eligibility (exam_id, participant_id, percent, units, prerequisite_passed, eligible, computed_at)
     values ($1, $2, 100, 60, true, true, now())`,
    [oralId, participantId],
  );
});

afterAll(async () => {
  await db.query("rollback");
  await db.end();
});

describe("حصص المستويات", () => {
  it("**fn_difficulty_quotas**: المجموع n والباقي للأصعب، ونظيرتها في التطبيق تطابقها (تكافؤ)", async () => {
    const cases: [number, number, number, number][] = [];
    for (let k = 1; k <= 40; k++) {
      const e = (k * 7) % 61;
      const m = (k * 13) % (101 - e);
      cases.push([k, e, m, 100 - e - m], [k, 20, 50, 30]);
    }
    cases.push([3, 0, 50, 50], [10, 34, 33, 33], [1, 100, 0, 0]);
    for (const [q, e, m, h] of cases) {
      const db_ = (await one(`select public.fn_difficulty_quotas($1, $2, $3, $4) q`, [q, e, m, h])).q as number[];
      const ts = difficultyQuotas(q, e, m, h)!;
      expect([ts.easy, ts.medium, ts.hard]).toEqual(db_);
      expect(db_[0]! + db_[1]! + db_[2]!).toBe(q);
      [e, m, h].forEach((p, i) => expect(db_[i]! - Math.floor((q * p) / 100)).toBeGreaterThanOrEqual(0));
    }
    expect((await one(`select public.fn_difficulty_quotas(15, 20, 50, 30) q`)).q).toEqual([3, 7, 5]);
    expect((await one(`select public.fn_difficulty_quotas(20, 20, 50, 30) q`)).q).toEqual([4, 10, 6]);
    expect((await one(`select public.fn_difficulty_quotas(30, 20, 50, 30) q`)).q).toEqual([6, 15, 9]);
  });
});

describe("التوزيع بأعداده", () => {
  it("**ورقة ٢٠** ⟵ ٤ · ١٠ · ٦، والمتوسط ٤ · ٣ · ٣ والزيادة للأصعب ترتيباً، والصعب ٢ · ٢ · ٢", async () => {
    for (let k = 0; k < 10; k++) {
      const ids = await paper(20);
      expect(ids).toHaveLength(20);
      expect(new Set(ids).size).toBe(20);
      expect(byLevel(ids)).toEqual([4, 10, 6]);
      expect(byPattern(ids, ["M1", "M2", "M3"])).toEqual([4, 3, 3]);
      expect(byPattern(ids, ["H1", "H2", "H3"])).toEqual([2, 2, 2]);
    }
  });

  it("**ورقة ١٥** ⟵ ٣ · ٧ · ٥ (المتوسط ٣ · ٢ · ٢، والصعب ٢ · ٢ · ١)، و**ورقة ٣٠** ⟵ ٦ · ١٥ · ٩", async () => {
    const p15 = await paper(15);
    expect(byLevel(p15)).toEqual([3, 7, 5]);
    expect(byPattern(p15, ["M1", "M2", "M3"])).toEqual([3, 2, 2]);
    expect(byPattern(p15, ["H1", "H2", "H3"])).toEqual([2, 2, 1]);
    const p30 = await paper(30);
    expect(byLevel(p30)).toEqual([6, 15, 9]);
    expect(byPattern(p30, ["M1", "M2", "M3"])).toEqual([5, 5, 5]);
  });

  it("**نمطٌ بلا أسئلة لا يأخذ حصة**: نمطٌ متوسط رابع فارغ لا يغيّر القسمة", async () => {
    await scenario(async () => {
      await as(ADMIN, `insert into public.question_patterns (program_id, name, difficulty, sort_order) values ($1, 'M0', 'medium', 0)`, [
        programId,
      ]);
      expect(byPattern(await paper(20), ["M1", "M2", "M3"])).toEqual([4, 3, 3]);
    });
  });

  it("**الشفهي** بالتوزيع نفسه: ١٥ ⟵ ٣ · ٧ · ٥", async () => {
    const ids: string[] = (await one(`select public.fn_draw_oral($1, $2) ids`, [oralId, participantId])).ids;
    expect(ids).toHaveLength(15);
    expect(byLevel(ids)).toEqual([3, 7, 5]);
  });
});

describe("الإكمال عند النقص", () => {
  it("**نقصُ نمط** يُكمل من نمطٍ في مستواه: M3 بسؤالين ⟵ ٢، والمتوسط عشرة", async () => {
    await scenario(async () => {
      await db.query(
        `update public.questions set deleted_at = now()
         where id in (select id from public.questions where pattern_id = $1 and deleted_at is null limit 10)`,
        [pattern.get("M3")],
      );
      const ids = await paper(20);
      expect(byPattern(ids, ["M3"])).toEqual([2]);
      expect(byLevel(ids)).toEqual([4, 10, 6]);
    });
  });

  it("**نقصُ مستوى** يُكمل من الأقرب: الصعب بأربعة ⟵ ٤ صعب و١٢ متوسط", async () => {
    await scenario(async () => {
      await db.query(
        `update public.questions set deleted_at = now()
         where id in (select q.id from public.questions q join public.question_patterns p on p.id = q.pattern_id
                      where p.difficulty = 'hard' and q.deleted_at is null limit 32)`,
      );
      const ids = await paper(20);
      expect(ids).toHaveLength(20);
      expect(byLevel(ids)).toEqual([4, 12, 4]);
    });
  });

  it("**ثم ما بلا نمط**، و**لا رفض لعجز التوزيع**: لا متوسط ولا صعب ⟵ السهل كله ثم ثمانية بلا نمط", async () => {
    await scenario(async () => {
      await db.query(
        `update public.questions set deleted_at = now()
         where program_id = $1 and pattern_id in (select id from public.question_patterns where difficulty <> 'easy')`,
        [programId],
      );
      // بلا نمط على أحاديث لا يمسّها السهل: سؤالان على حديثٍ واحد لا يجتمعان (adr/0073).
      const free: number[] = (
        await one(
          `select array_agg(g order by g) u from generate_series(1, 60) g
           where not exists (select 1 from public.questions q join public.content_units cu on cu.id = q.content_unit_id
                             where q.program_id = $1 and q.deleted_at is null and cu.sequence = g)`,
          [programId],
        )
      ).u;
      for (const u of free.slice(0, 10)) await addQuestion(null, u);
      const ids = await paper(20);
      expect(ids).toHaveLength(20);
      expect(byLevel(ids)).toEqual([12, 0, 0]);
      expect(ids.filter((q) => levelOf.get(q) === 0)).toHaveLength(8);
    });
  });

  it("**النقص الكلي يُرفض كما كان**: المجمَّع أقل من العدد ⟵ الرسالة القائمة", async () => {
    await scenario(async () => {
      await db.query(`update public.exams set question_count = 90 where id = $1`, [examId]);
      const { error } = await as(PLAYER, `select public.fn_start_attempt($1)`, [examId]);
      expect(error).toContain("أسئلة الاختبار لما بلغته لم تكتمل بعد");
    });
  });
});

describe("بلا توزيع: لا تداخل (adr/0073)", () => {
  /** أحاديث كل سؤالٍ في الورقة — لا يتكرّر حديثٌ بين سؤالين. */
  async function noOverlap(ids: string[]) {
    const { rows } = await db.query(
      `select coalesce(q.unit_sequences, array[u.sequence]) hs from public.questions q
       join public.content_units u on u.id = q.content_unit_id where q.id = any($1::uuid[])`,
      [ids],
    );
    const all = rows.flatMap((r) => r.hs as number[]);
    expect(new Set(all).size).toBe(all.length);
  }

  it("**اختبارٌ بلا نسب**: ورقةٌ كاملة لا يجتمع فيها سؤالان على حديث، عن بعد وشفهياً", async () => {
    await scenario(async () => {
      await db.query(
        `update public.exams set difficulty_easy_pct = null, difficulty_medium_pct = null, difficulty_hard_pct = null
         where id in ($1, $2)`,
        [examId, oralId],
      );
      const ids = (await one(`select public.fn_draw_paper($1, $2, 20, '{}', null, true) ids`, [examId, participantId])).ids;
      expect(ids).toHaveLength(20);
      await noOverlap(ids);
      const oral = (await one(`select public.fn_draw_oral($1, $2) ids`, [oralId, participantId])).ids;
      expect(oral).toHaveLength(15);
      await noOverlap(oral);
    });
  });

  it("**برنامجٌ بلا أنماط** والنسب مضبوطة: ورقةٌ كاملة بلا تداخل", async () => {
    await scenario(async () => {
      await db.query(`update public.questions set pattern_id = null where program_id = $1`, [programId]);
      await db.query(`update public.question_patterns set deleted_at = now() where program_id = $1`, [programId]);
      const ids = (await one(`select public.fn_draw_paper($1, $2, 20, '{}', null, true) ids`, [examId, participantId])).ids;
      expect(ids).toHaveLength(20);
      await noOverlap(ids);
    });
  });
});

describe("السؤال التابع", () => {
  /** لكل سؤالٍ من M3 تابعٌ من M1 — فيُسحب أصلٌ له تابع في كل ورقة. */
  async function withChildren(): Promise<Map<string, string>> {
    const parentOf = new Map<string, string>();
    const parents = (
      await db.query(`select id from public.questions where pattern_id = $1 and deleted_at is null`, [pattern.get("M3")])
    ).rows.map((r) => r.id as string);
    for (const [i, p] of parents.entries()) {
      parentOf.set(await addQuestion("M1", ((i * 3) % 60) + 1, { parent_question_id: p, text: `تابع ${i}` }), p);
    }
    return parentOf;
  }

  it("**بعد أصله مباشرة، ولا يُسحب وحده، وأعداد المستويات كما هي** (٤٠ ورقة)", async () => {
    await scenario(async () => {
      const parentOf = await withChildren();
      let seenChild = 0;
      for (let k = 0; k < 40; k++) {
        const ids = await paper(20);
        expect(byLevel(ids)).toEqual([4, 10, 6]);
        ids.forEach((q, i) => {
          const p = parentOf.get(q);
          if (p) {
            seenChild++;
            expect(ids[i - 1]).toBe(p);
          }
        });
      }
      expect(seenChild).toBeGreaterThan(0);
    });
  });

  it("**الأصل المؤرشف أو الخارج عن النطاق** ⟵ لا تابع", async () => {
    await scenario(async () => {
      const parentOf = await withChildren();
      await db.query(`update public.questions set deleted_at = now() where pattern_id = $1`, [pattern.get("M3")]);
      for (let k = 0; k < 10; k++) {
        const ids = await paper(20);
        expect(ids.some((q) => parentOf.has(q))).toBe(false);
        expect(ids).toHaveLength(20);
      }
    });
  });

  it("**التابع الأكثر ظهوراً لا يُزيح أقلّ منه** ⟵ الأصل وحده", async () => {
    await scenario(async () => {
      const parentOf = await withChildren();
      await db.query(`create table public.zz_seen (question_id uuid, n int)`);
      await db.query(
        `insert into public.zz_seen select id, case when parent_question_id is null then 0 else 5 end
         from public.questions where program_id = $1`,
        [programId],
      );
      await db.query(`
        create or replace function public.fn_exam_seen(p_exam_id uuid, p_participant_id uuid)
        returns table (question_id uuid, n integer) language sql stable security definer set search_path = ''
        as $f$ select question_id, n from public.zz_seen $f$`);
      for (let k = 0; k < 10; k++) {
        const ids = (await one(`select public.fn_draw_paper($1, $2, 20, '{}', null, true) ids`, [examId, participantId])).ids;
        expect(ids.some((q: string) => parentOf.has(q))).toBe(false);
      }
    });
  });

  /** كل تابعٍ في الورقة بعد أصله مباشرة، ولا مكرّر، وعددها كامل. */
  function expectChained(ids: string[], parentOf: Map<string, string>, n: number) {
    expect(ids).toHaveLength(n);
    expect(new Set(ids).size).toBe(n);
    ids.forEach((q, i) => {
      const p = parentOf.get(q);
      if (p) expect(ids[i - 1]).toBe(p);
    });
  }

  it("**التابع من نمط أصوله** لا يُزيح أصلاً ينتظر تابعه (مراجعة ح١)", async () => {
    await scenario(async () => {
      const parentOf = new Map<string, string>();
      const parents = (
        await db.query(`select id from public.questions where pattern_id = $1 and deleted_at is null`, [pattern.get("M3")])
      ).rows.map((r) => r.id as string);
      for (const [i, p] of parents.entries()) {
        parentOf.set(await addQuestion("M3", ((i * 5) % 60) + 1, { parent_question_id: p, text: `تابع نمطه ${i}` }), p);
      }
      for (let k = 0; k < 40; k++) {
        const ids = await paper(20);
        expectChained(ids, parentOf, 20);
        expect(byLevel(ids)).toEqual([4, 10, 6]);
      }
    });
  });

  it("**بلا توزيع، والأصول كلها لها توابع**: لا تابع بلا أصله (مراجعة ح١)", async () => {
    await scenario(async () => {
      await db.query(`update public.questions set deleted_at = now() where program_id = $1`, [programId]);
      await db.query(
        `update public.exams set difficulty_easy_pct = null, difficulty_medium_pct = null, difficulty_hard_pct = null where id = $1`,
        [examId],
      );
      const parentOf = new Map<string, string>();
      for (let i = 0; i < 3; i++) {
        const p = await addQuestion("M2", i + 1, { text: `أصل ${i}` });
        parentOf.set(await addQuestion("M2", i + 1, { parent_question_id: p, text: `تابعه ${i}` }), p);
      }
      for (let k = 0; k < 30; k++) expectChained(await paper(3), parentOf, 3);
    });
  });

  it("**ورقةٌ ناقصة** يُضاف إليها التابع بلا إزاحة: أصلٌ وتابعه وسؤالٌ ثالث تكفي ثلاثة (مراجعة ح٢)", async () => {
    await scenario(async () => {
      await db.query(`update public.questions set deleted_at = now() where program_id = $1`, [programId]);
      const p = await addQuestion("M2", 1, { text: "الأصل" });
      const c = await addQuestion("M2", 1, { parent_question_id: p, text: "التابع" });
      const x = await addQuestion("M2", 2, { text: "الثالث" });
      const parentOf = new Map([[c, p]]);
      for (const pcts of [[20, 50, 30], [null, null, null]]) {
        await db.query(
          `update public.exams set difficulty_easy_pct = $2, difficulty_medium_pct = $3, difficulty_hard_pct = $4 where id = $1`,
          [examId, ...pcts],
        );
        for (let k = 0; k < 10; k++) {
          const ids = await paper(3);
          expectChained(ids, parentOf, 3);
          expect(new Set(ids)).toEqual(new Set([p, c, x]));
        }
      }
    });
  });

  it("**لا تخطّي في الاختبار عن بعد** (adr/0070): الدالة محجوبة عن المشارك، والورقة كما سُحبت", async () => {
    await scenario(async () => {
      const parentOf = await withChildren();
      const [, parent] = [...parentOf.entries()][0]!;
      const started = await as<{ id: string }>(PLAYER, `select public.fn_start_attempt($1) id`, [examId]);
      expect(started.error).toBeNull();
      const id = started.rows[0]!.id;
      const before = (await one(`select question_ids from public.remote_attempts where id = $1`, [id])).question_ids;
      const skipped = await as(PLAYER, `select public.fn_skip_question($1, $2)`, [id, parent]);
      expect(skipped.error).toMatch(/permission denied/);
      const after = await one(`select question_ids, skips_used from public.remote_attempts where id = $1`, [id]);
      expect(after).toEqual({ question_ids: before, skips_used: 0 });
    });
  });
});

describe("قيود البنية", () => {
  it("التابع لا يكون أصلاً، ولا يصير تابعاً ما له توابع، ولا أصلَ نفسه، ولا أوسع استعمالاً من أصله", async () => {
    await scenario(async () => {
      const p = await addQuestion("M3", 3);
      const c = await addQuestion("M1", 4, { parent_question_id: p });
      const save = (q: Record<string, unknown>, id: string | null = null) =>
        as(ADMIN, `select public.fn_save_question($1, $2, $3::jsonb)`, [
          programId,
          id,
          JSON.stringify({
            unit_sequence: 5,
            usage: "both",
            answer: "ج",
            text: "سؤال القيد",
            type: "single",
            options: [
              { text: "أ", correct: true },
              { text: "ب", correct: false },
            ],
            ...q,
          }),
        ]);
      expect((await save({ parent_question_id: c })).error).toContain("الأصل المختار تابعٌ لسؤالٍ آخر");
      expect((await save({ parent_question_id: c }, p)).error).toContain("الأصل المختار تابعٌ لسؤالٍ آخر");
      const q2 = await addQuestion("M2", 6);
      expect((await save({ parent_question_id: q2 }, p)).error).toContain("لهذا السؤال توابع");
      expect((await save({ parent_question_id: q2 }, q2)).error).toContain("السؤال لا يكون أصل نفسه");
      const remoteParent = await addQuestion("M2", 7, { usage: "remote" });
      expect((await save({ parent_question_id: remoteParent })).error).toContain("استعمال التابع أوسع من أصله");
    });
  });

  it("**أرشفة نمطٍ عليه أسئلة تُرفض**، والفارغ يُؤرشف", async () => {
    await scenario(async () => {
      const busy = await as(ADMIN, `update public.question_patterns set deleted_at = now() where id = $1`, [pattern.get("E1")]);
      expect(busy.error).toContain("على هذا النمط 12 سؤالاً");
      const empty = await as<{ id: string }>(
        ADMIN,
        `insert into public.question_patterns (program_id, name, difficulty) values ($1, 'فارغ', 'easy') returning id`,
        [programId],
      );
      const archived = await as(ADMIN, `update public.question_patterns set deleted_at = now() where id = $1`, [empty.rows[0]!.id]);
      expect(archived.error).toBeNull();
    });
  });
});

describe("الاستيراد بالمعرّف", () => {
  const row = (extra: Record<string, unknown>) => ({
    unit_sequence: 9,
    usage: "both",
    answer: "ج",
    text: "سؤال مستورد",
    type: "single",
    options: [
      { text: "أ", correct: true },
      { text: "ب", correct: false },
    ],
    ...extra,
  });

  it("الأصل بعد تابعه في الملف مقبول، والتابع يُكتب بمعرّف أصله", async () => {
    await scenario(async () => {
      const { rows, error } = await as<{ n: number }>(ADMIN, `select public.fn_import_questions($1, $2::jsonb) n`, [
        programId,
        JSON.stringify([row({ parent_ref: "أ١", text: "تابع مستورد" }), row({ ref: "أ١", text: "أصل مستورد" })]),
      ]);
      expect(error).toBeNull();
      expect(rows[0]!.n).toBe(2);
      const child = await one(
        `select c.parent_question_id = p.id ok from public.questions c join public.questions p on p.text = 'أصل مستورد'
         where c.text = 'تابع مستورد' and c.program_id = $1`,
        [programId],
      );
      expect(child.ok).toBe(true);
    });
  });

  it("المعرّف المكرّر والأصل المجهول يُرفضان برقم السطر، ولا يُكتب شيء", async () => {
    const before = (await one(`select count(*)::int c from public.questions where program_id = $1`, [programId])).c;
    const dup = await as(ADMIN, `select public.fn_import_questions($1, $2::jsonb)`, [
      programId,
      JSON.stringify([row({ ref: "ب" }), row({ ref: "ب" })]),
    ]);
    expect(dup.error).toContain("السطر 3: المعرّف «ب» مكرّر — سبق في السطر 2.");
    const unknown = await as(ADMIN, `select public.fn_import_questions($1, $2::jsonb)`, [
      programId,
      JSON.stringify([row({ parent_ref: "مجهول" })]),
    ]);
    expect(unknown.error).toContain("السطر 2: الأصل «مجهول» لا يطابق معرّفاً في الملف.");
    expect((await one(`select count(*)::int c from public.questions where program_id = $1`, [programId])).c).toBe(before);
  });
});

describe("الصلاحيات", () => {
  it("المشارك لا يرى الأنماط، والمحكّم يراها، ومن بلا صلاحية لا يكتب، والزائر يُرفض", async () => {
    expect((await as(PLAYER, `select id from public.question_patterns where program_id = $1`, [programId])).rows).toHaveLength(0);
    expect((await as(JUDGE, `select id from public.question_patterns where program_id = $1`, [programId])).rows).toHaveLength(7);
    const denied = await as(OTHER, `insert into public.question_patterns (program_id, name, difficulty) values ($1, 'دخيل', 'easy')`, [
      programId,
    ]);
    expect(denied.error).toBeTruthy();
    await db.query("savepoint anon_try");
    await db.query("set local role anon");
    await expect(db.query(`select id from public.question_patterns`)).rejects.toThrow();
    await db.query("rollback to savepoint anon_try");
    await db.query("reset role");
  });
});

describe("التغطية بالمستوى", () => {
  it("لكل مستوى توفّره وحاجته (الحصة × المحاولات)، وما بلا نمط، والتوابع بلا أصل", async () => {
    const { rows, error } = await as<Record<string, number | string>>(
      ADMIN,
      `select * from public.fn_bank_coverage($1) where exam_id = $2`,
      [programId, examId],
    );
    expect(error).toBeNull();
    const r = rows[0]!;
    expect([r.easy_available, r.medium_available, r.hard_available, r.untagged, r.orphans]).toEqual([12, 36, 36, 0, 0]);
  });
});

describe("عدم التكرار داخل الحصة، والقفل", () => {
  it("**نمطٌ بستة أسئلة وحصته ٢**: ثلاث محاولات بلا تكرار، والرابعة تكرّر الأقل ظهوراً", async () => {
    await db.query(`update public.exams set question_count = 20 where id = $1`, [examId]);
    await db.query(
      `update public.questions set deleted_at = now()
       where id in (select id from public.questions where pattern_id = $1 and deleted_at is null limit 6)`,
      [pattern.get("H1")],
    );
    const h1: string[] = [];
    for (let k = 0; k < 3; k++) h1.push(...(await attempt()).filter((q) => patternOf.get(q) === "H1"));
    expect(h1).toHaveLength(6);
    expect(new Set(h1).size).toBe(6);
    const fourth = (await attempt()).filter((q) => patternOf.get(q) === "H1");
    expect(fourth).toHaveLength(2);
  });

  it("**بعد البدء**: تغيير النسب يُرفض، والتعديل الرجعي بسبب يمرّ ويُسجَّل", async () => {
    const changed = await as(ADMIN, `update public.exams set difficulty_easy_pct = 30, difficulty_medium_pct = 40 where id = $1`, [
      examId,
    ]);
    expect(changed.error).toContain("بدأ الاختبار: تغيير «توزيع الصعوبة»");
    const override = await as(ADMIN, `select public.fn_override_exam_settings($1, $2::jsonb, 'تصحيح التوزيع')`, [
      examId,
      JSON.stringify({ difficulty_easy_pct: 30, difficulty_medium_pct: 40 }),
    ]);
    expect(override.error).toBeNull();
    const audit = await one(
      `select after from public.audit_log where action = 'exam_settings_changed' and entity_id = $1 and after ? 'reason'`,
      [examId],
    );
    expect(audit.after.reason).toBe("تصحيح التوزيع");
    expect(audit.after.difficulty_easy_pct).toBe(30);
  });

  it("**صعوبة النمط وترتيبه** مقفلان، والتعديل الرجعي بسبب يمرّ ويُسجَّل، والاسم حرّ", async () => {
    const moved = await as(ADMIN, `update public.question_patterns set sort_order = 9 where id = $1`, [pattern.get("H1")]);
    expect(moved.error).toContain("بدأ اختبارٌ موزَّع في البرنامج");
    const renamed = await as(ADMIN, `update public.question_patterns set name = 'H1 الجديد' where id = $1`, [pattern.get("H1")]);
    expect(renamed.error).toBeNull();
    const override = await as(ADMIN, `select public.fn_override_pattern($1, '{"position": 3}'::jsonb, 'ترتيب أدق')`, [
      pattern.get("H1"),
    ]);
    expect(override.error).toBeNull();
    const order = (
      await db.query(`select name from public.question_patterns where program_id = $1 and difficulty = 'hard' order by sort_order`, [
        programId,
      ])
    ).rows.map((r) => r.name);
    expect(order).toEqual(["H2", "H3", "H1 الجديد"]);
    const audit = await one(
      `select after from public.audit_log where action = 'question_pattern_changed' and entity_id = $1 and after ? 'reason'`,
      [pattern.get("H1")],
    );
    expect(audit.after.reason).toBe("ترتيب أدق");
  });

  it("**خصم الفتح** مقفلٌ كالصعوبة (adr/0073)، والتعديل الرجعي يضبطه ويفرغه ويُسجَّل", async () => {
    const set = await as(ADMIN, `update public.question_patterns set opening_deduction = 1 where id = $1`, [pattern.get("H2")]);
    expect(set.error).toContain("خصم الفتح");
    const override = await as(ADMIN, `select public.fn_override_pattern($1, '{"opening_deduction": 1}'::jsonb, 'التسميع يُخصم')`, [
      pattern.get("H2"),
    ]);
    expect(override.error).toBeNull();
    expect((await one(`select opening_deduction from public.question_patterns where id = $1`, [pattern.get("H2")])).opening_deduction).toBe("1.00");
    const audit = await one(
      `select before, after from public.audit_log where action = 'question_pattern_changed' and entity_id = $1 and after ->> 'reason' = 'التسميع يُخصم'`,
      [pattern.get("H2")],
    );
    expect([audit.before.opening_deduction, audit.after.opening_deduction]).toEqual([null, 1]);
    const cleared = await as(ADMIN, `select public.fn_override_pattern($1, '{"opening_deduction": ""}'::jsonb, 'بلا خصم')`, [
      pattern.get("H2"),
    ]);
    expect(cleared.error).toBeNull();
    expect((await one(`select opening_deduction from public.question_patterns where id = $1`, [pattern.get("H2")])).opening_deduction).toBeNull();
  });
});

describe("عدد أسئلة الشفهي بمسار المشارك (adr/0078)", () => {
  const counts = (o: Record<string, unknown>) => JSON.stringify(o);

  it("**عدد مساره** يغلب عدد الاختبار، بتوزيع الصعوبة نفسه: ٢٠ ⟵ ٤ · ١٠ · ٦", async () => {
    await scenario(async () => {
      await db.query(`update public.exams set track_question_counts = $2::jsonb where id = $1`, [oralId, counts({ [trackId]: 20 })]);
      const ids: string[] = (await one(`select public.fn_draw_oral($1, $2) ids`, [oralId, participantId])).ids;
      expect(ids).toHaveLength(20);
      expect(byLevel(ids)).toEqual([4, 10, 6]);
      // تغطية البنك تحسب حاجة المسار بعدده.
      const cov = await as<{ needed: number }>(ADMIN, `select needed from public.fn_bank_coverage($1) where exam_id = $2 and track_id = $3`, [
        programId,
        oralId,
        trackId,
      ]);
      expect(cov.rows[0]!.needed).toBe(20);
    });
  });

  it("**لقطة الفرز** تغلب مساره الآن: نُقل بعد الفرز فيُسحب له عدد مسار لقطته", async () => {
    await scenario(async () => {
      const other = (await one(`insert into public.tracks (program_id, name) values ($1, 'الثاني') returning id`, [programId])).id;
      await db.query(`update public.exams set track_question_counts = $2::jsonb where id = $1`, [
        oralId,
        counts({ [trackId]: 10, [other]: 25 }),
      ]);
      await db.query(`update public.exam_eligibility set track_id = $3 where exam_id = $1 and participant_id = $2`, [
        oralId,
        participantId,
        trackId,
      ]);
      await db.query(`update public.participants set track_id = $2 where id = $1`, [participantId, other]);
      expect((await one(`select public.fn_oral_question_count($1, $2) n`, [oralId, participantId])).n).toBe(10);
    });
  });

  it("**مسارٌ بلا عدد** يأخذ عدد الاختبار (١٥)، والفارغ كما كان", async () => {
    await scenario(async () => {
      const other = (await one(`insert into public.tracks (program_id, name) values ($1, 'الثالث') returning id`, [programId])).id;
      await db.query(`update public.exams set track_question_counts = $2::jsonb where id = $1`, [oralId, counts({ [other]: 30 })]);
      expect((await one(`select public.fn_draw_oral($1, $2) ids`, [oralId, participantId])).ids).toHaveLength(15);
    });
    expect((await one(`select public.fn_oral_question_count($1, $2) n`, [oralId, participantId])).n).toBe(15);
  });

  it("**يُرفض**: لغير الشفهي، ولمسارٍ من برنامجٍ آخر، وبعددٍ خارج ١–١٠٠ أو غير صحيح", async () => {
    const bad = async (exam: string, value: string) =>
      (await as(ADMIN, `update public.exams set track_question_counts = $2::jsonb where id = $1`, [exam, value])).error;
    expect(await bad(examId, counts({ [trackId]: 10 }))).toContain("للاختبار الشفهي وحده");
    expect(await bad(oralId, counts({ "00000000-0000-4000-8000-0000000000ff": 10 }))).toContain("ليس في برنامج الاختبار");
    expect(await bad(oralId, counts({ x: 10 }))).toContain("ليس في برنامج الاختبار");
    expect(await bad(oralId, counts({ [trackId]: 0 }))).toContain("من ١ إلى ١٠٠");
    expect(await bad(oralId, counts({ [trackId]: 101 }))).toContain("من ١ إلى ١٠٠");
    expect(await bad(oralId, counts({ [trackId]: 1.5 }))).toContain("من ١ إلى ١٠٠");
    expect(await bad(oralId, counts({ [trackId]: "10" }))).toContain("من ١ إلى ١٠٠");
    expect(await bad(oralId, "[]")).toContain("معرّف المسار: العدد");
  });

  it("**يُقفل بأول إسناد** كعدد الأسئلة، والتعديل الرجعي بسببٍ يضبطه ويُدقَّق", async () => {
    await scenario(async () => {
      expect((await as(ADMIN, `update public.exams set track_question_counts = $2::jsonb where id = $1`, [oralId, counts({ [trackId]: 20 })])).error).toBeNull();
      const session = (
        await one(`insert into public.exam_sessions (exam_id, name, scheduled_at) values ($1, 'اللجنة ١', now()) returning id`, [oralId])
      ).id;
      await db.query(`insert into public.session_participants (session_id, participant_id, question_ids) values ($1, $2, '{}')`, [
        session,
        participantId,
      ]);
      const locked = await as(ADMIN, `update public.exams set track_question_counts = $2::jsonb where id = $1`, [oralId, counts({ [trackId]: 25 })]);
      expect(locked.error).toContain("عدد الأسئلة بالمسار");
      const override = await as(ADMIN, `select public.fn_override_exam_settings($1, $2::jsonb, 'تصحيح العدد')`, [
        oralId,
        JSON.stringify({ track_question_counts: { [trackId]: 25 } }),
      ]);
      expect(override.error).toBeNull();
      expect((await one(`select track_question_counts c from public.exams where id = $1`, [oralId])).c).toEqual({ [trackId]: 25 });
      const audit = await one(
        `select before, after from public.audit_log where action = 'exam_settings_changed' and entity_id = $1 and after ? 'reason'`,
        [oralId],
      );
      expect([audit.before.track_question_counts, audit.after.track_question_counts]).toEqual([{ [trackId]: 20 }, { [trackId]: 25 }]);
    });
  });
});
