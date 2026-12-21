import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * حجز المواعيد (الهجرة 20261130100000 · adr/0065).
 *
 * مادةٌ من أربعين وحدة. المسار «أ» نصيبه غير متصل (١–١٠ ثم ٢١–٢٥: خمس عشرة وحدة)، والمسار «ب»
 * (١١–٢٠) غير مؤهّلٍ للنوع. النوع: رصيد ٢، إغلاق قبل ٢٤ ساعة، مقدار حدّه ١٠ وحدات، ومنفّذان.
 */

let db: Client;
let other: Client;
let sectionId: string;
let programId: string;
let trackA: string;
let trackB: string;
let roleId: string;
let typeId: string;
let plainTypeId: string;
let s1: string;
let s2: string;
let s3: string;
let closed: string;
let race: string;
let raceA: string;
let raceB: string;
let plainSlot: string;
const pid: Record<string, string> = {};

const ADMIN = "00000000-0000-4000-8000-0000000b0a01";
const P1 = "00000000-0000-4000-8000-0000000b0a11";
const P2 = "00000000-0000-4000-8000-0000000b0a12";
const P3 = "00000000-0000-4000-8000-0000000b0a13";
const P4 = "00000000-0000-4000-8000-0000000b0a14";
const P5 = "00000000-0000-4000-8000-0000000b0a15";
const P6 = "00000000-0000-4000-8000-0000000b0a16";
const P7 = "00000000-0000-4000-8000-0000000b0a17";
const P8 = "00000000-0000-4000-8000-0000000b0a18";
const USERS = [ADMIN, P1, P2, P3, P4, P5, P6, P7, P8];

async function asUser<T>(uid: string, work: () => Promise<T>, conn: Client = db): Promise<T> {
  await conn.query("begin");
  try {
    await conn.query("set local role authenticated");
    await conn.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    const result = await work();
    await conn.query("commit");
    return result;
  } catch (error) {
    await conn.query("rollback");
    throw error;
  }
}

const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;
const rpcId = (uid: string, sql: string, params: unknown[]) =>
  asUser(uid, async () => (await db.query<{ id: string }>(sql, params)).rows[0]!.id);

const book = (uid: string, slot: string, from: number | null = null, to: number | null = null) =>
  rpcId(uid, `select public.fn_book_slot($1, $2, $3, $4) id`, [pid[uid], slot, from, to]);

const saveType = (uid: string, over: Partial<Record<string, unknown>> = {}) => {
  const t = {
    id: null,
    name: "جلسات التسميع",
    visible: true,
    quota: 2,
    tracks: [trackA],
    range: true,
    max: 10,
    executors: 2,
    ...over,
  };
  return rpcId(
    uid,
    `select public.fn_save_booking_type($1, $2, $3, 'وصف', $4, 'in_person', $5, 24, $6::uuid[], $7, $8, $9, 'queued', false, 24) id`,
    [programId, t.id, t.name, t.visible, t.quota, t.tracks, t.range, t.max, t.executors],
  );
};

const saveSlot = (type: string, startsIn: string, capacity: number) =>
  rpcId(
    ADMIN,
    `select public.fn_save_booking_slot($1, null, now() + $2::interval, 120, 'جامع الحي', $3, null) id`,
    [type, startsIn, capacity],
  );

type RosterRow = { full_name: string; queue: number; executor: number; unit_count: number | null; track_changed: boolean };
const roster = (slot: string) =>
  asUser(ADMIN, async () => (await db.query<RosterRow>(`select * from public.fn_slot_roster($1)`, [slot])).rows);


/** يبدأ عمل `uid` على `other` ولا يُودعه، ثم يُطلق الثاني على `db` وينتظر حتى يقف على قفل — فيُودع الأول. */
async function contended(uid: string, first: string, params: unknown[], second: () => Promise<unknown>): Promise<string> {
  await other.query("begin");
  await other.query("set local role authenticated");
  await other.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await other.query(first, params);
  const result = second().then(
    () => "done",
    (e: Error) => e.message,
  );
  for (let i = 0; i < 50; i++) {
    const { rows } = await other.query(
      `select count(*)::int n from pg_stat_activity where wait_event_type in ('Lock', 'LWLock') and pid <> pg_backend_pid() and query like '%fn_%booking%'`,
    );
    if (rows[0]!.n > 0) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  await other.query("commit");
  return result;
}

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  other = new Client({ connectionString: url });
  await db.connect();
  await other.connect();

  for (const [i, uid] of USERS.entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `booking-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name, phone) values ($1, $2, $3)`, [
      uid,
      `مشارك ${i}`,
      `+96650006510${i}`,
    ]);
  }
  sectionId = await id(`insert into public.sections (name) values ('قسم الحجز') returning id`);
  programId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج الحجز', 'bookings-test') returning id`,
    [sectionId],
  );
  roleId = await id(`insert into public.roles (name) values ('دور الحجز') returning id`);
  for (const code of ["programs.read", "programs.write", "participants.read"]) {
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [roleId, code]);
  }
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [ADMIN, roleId]);
  await asUser(ADMIN, () =>
    db.query(`select public.fn_set_material_sections($1, $2::jsonb)`, [programId, JSON.stringify([{ name: "الإيمان", count: 40 }])]),
  );
  trackA = await id(`insert into public.tracks (program_id, name) values ($1, 'أ') returning id`, [programId]);
  trackB = await id(`insert into public.tracks (program_id, name) values ($1, 'ب') returning id`, [programId]);
  await db.query(
    `insert into public.track_content_ranges (track_id, from_sequence, to_sequence, sort_order)
     values ($1, 1, 10, 0), ($1, 21, 25, 1), ($2, 11, 20, 0)`,
    [trackA, trackB],
  );
  for (const uid of [P1, P2, P3, P4, P5, P6, P7, P8]) {
    pid[uid] = await id(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'registered') returning id`,
      [uid, programId, uid === P5 ? trackB : trackA],
    );
  }
});

afterAll(async () => {
  if (programId) {
    await db.query(`delete from public.audit_log where actor_id = any($1::uuid[])`, [USERS]);
    await db.query(`delete from public.bookings where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_slots where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_types where program_id = $1`, [programId]);
    await db.query(`delete from public.exams where program_id = $1`, [programId]);
    await db.query(`delete from public.participants where program_id = $1`, [programId]);
    await db.query(`delete from public.track_content_ranges where track_id in ($1, $2)`, [trackA, trackB]);
    await db.query(`delete from public.content_units where program_id = $1`, [programId]);
    await db.query(`delete from public.material_sections where program_id = $1`, [programId]);
    await db.query(`delete from public.tracks where program_id = $1`, [programId]);
    await db.query(`delete from public.programs where id = $1`, [programId]);
    await db.query(`delete from public.sections where id = $1`, [sectionId]);
  }
  if (roleId) {
    await db.query(`delete from public.user_roles where role_id = $1`, [roleId]);
    await db.query(`delete from public.role_permissions where role_id = $1`, [roleId]);
    await db.query(`delete from public.roles where id = $1`, [roleId]);
  }
  // إظهار نوعٍ يُشعِر مشاركيه (adr/0068) — والإشعار يشير إلى الحساب، فيُحذف قبله.
  await db.query(`delete from public.notifications where recipient_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from public.profiles where user_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from auth.users where id = any($1::uuid[])`, [USERS]);
  await db?.end();
  await other?.end();
});

describe("حجز المواعيد · إعداد الإدارة", () => {
  it("الإدارة تنشئ النوع ومواعيده، والمشارك لا يقدر", async () => {
    typeId = await saveType(ADMIN);
    s1 = await saveSlot(typeId, "3 days", 3);
    s2 = await saveSlot(typeId, "4 days", 1);
    s3 = await saveSlot(typeId, "5 days", 5);
    closed = await saveSlot(typeId, "10 hours", 5);
    race = await saveSlot(typeId, "6 days", 1);
    raceA = await saveSlot(typeId, "7 days", 5);
    raceB = await saveSlot(typeId, "8 days", 5);
    await expect(saveType(P1)).rejects.toThrow(/لا صلاحية/);
    const audit = await db.query(`select count(*)::int n from public.audit_log where entity_id = $1`, [typeId]);
    expect(audit.rows[0]!.n).toBe(1);
  });

  it("مسارٌ من برنامجٍ آخر يُرفض", async () => {
    await expect(saveType(ADMIN, { tracks: ["00000000-0000-4000-8000-00000000dead"] })).rejects.toThrow(/ليس من مسارات/);
  });

  it("المشارك لا يقرأ الجداول ولا الكشف مباشرة", async () => {
    const rows = await asUser(P1, async () => (await db.query(`select * from public.bookings`)).rows);
    expect(rows).toHaveLength(0);
    await expect(asUser(P1, () => db.query(`select * from public.fn_slot_roster($1)`, [s1]))).rejects.toThrow(/لا صلاحية/);
  });
});

describe("حجز المواعيد · المشارك", () => {
  it("يرى المواعيد المفتوحة ورصيده، وغير المؤهّل لا يرى شيئاً", async () => {
    const mine = await asUser(P1, async () => (await db.query(`select * from public.fn_my_bookable($1)`, [pid[P1]])).rows);
    expect(mine.length).toBe(7);
    expect(mine.every((r) => r.used === 0 && r.quota === 2)).toBe(true);
    const b = await asUser(P5, async () => (await db.query(`select * from public.fn_my_bookable($1)`, [pid[P5]])).rows);
    expect(b).toHaveLength(0);
    await expect(asUser(P1, () => db.query(`select * from public.fn_my_bookable($1)`, [pid[P2]]))).rejects.toThrow(/لا مشاركة/);
  });

  it("يحجز بمقدارٍ صحيح، والمقدار عبر فجوة المسار يُعدّ برتبته", async () => {
    await book(P1, s1, 1, 5);
    await book(P2, s1, 9, 22);
    const rows = await roster(s1);
    expect(rows.map((r) => [r.queue, r.executor, r.unit_count])).toEqual([
      [1, 1, 5],
      [2, 2, 4],
    ]);
  });

  it("المقدار المخالف يُرفض برسالة واضحة", async () => {
    await expect(book(P3, s1, 15, 15)).rejects.toThrow(/خارج مادة مسارك/);
    await expect(book(P3, s1, 5, 2)).rejects.toThrow(/بداية المقدار بعد نهايته/);
    await expect(book(P3, s1, 1, 25)).rejects.toThrow(/أكبر من الحدّ/);
    await expect(book(P3, s1)).rejects.toThrow(/حدّد المقدار/);
  });

  it("لا يحجز الموعد نفسه مرتين، ولا غير المؤهّل، ولا بعد الإغلاق", async () => {
    await expect(book(P1, s1, 1, 1)).rejects.toThrow(/حجزتَ هذا الموعد/);
    await expect(book(P5, s1, 11, 12)).rejects.toThrow(/ليس لمسارك/);
    await expect(book(P3, closed, 1, 1)).rejects.toThrow(/أُغلق الحجز/);
  });

  it("الموعد الممتلئ يُرفض", async () => {
    await book(P1, s2, 1, 1);
    await expect(book(P2, s2, 1, 1)).rejects.toThrow(/اكتمل/);
  });

  it("لا حجز بلا رصيد (`BR-BOOK-02`)", async () => {
    await expect(book(P1, s3, 1, 1)).rejects.toThrow(/استنفدتَ رصيدك/);
  });

  it("الإلغاء قبل الإغلاق يعيد الرصيد ويعيد الترقيم والتوزيع (`BR-BOOK-01`)", async () => {
    await book(P3, s1, 1, 3);
    const [first] = (await db.query<{ id: string }>(`select id from public.bookings where slot_id = $1 and participant_id = $2`, [s1, pid[P1]])).rows;
    await asUser(P1, () => db.query(`select public.fn_cancel_booking($1)`, [first!.id]));
    const rows = await roster(s1);
    expect(rows.map((r) => [r.full_name, r.queue, r.executor])).toEqual([
      ["مشارك 2", 1, 1],
      ["مشارك 3", 2, 2],
    ]);
    await book(P1, s3, 2, 2);
  });

  it("لا يلغي حجز غيره", async () => {
    const [b] = (await db.query<{ id: string }>(`select id from public.bookings where slot_id = $1 and participant_id = $2 and cancelled_at is null`, [s1, pid[P2]])).rows;
    await expect(asUser(P3, () => db.query(`select public.fn_cancel_booking($1)`, [b!.id]))).rejects.toThrow(/لا حجز لك/);
  });

  it("تعديل المقدار يُحسب من جديد", async () => {
    const [b] = (await db.query<{ id: string }>(`select id from public.bookings where slot_id = $1 and participant_id = $2 and cancelled_at is null`, [s1, pid[P2]])).rows;
    await asUser(P2, () => db.query(`select public.fn_change_booking_range($1, 21, 25)`, [b!.id]));
    const { rows } = await db.query(`select unit_count from public.bookings where id = $1`, [b!.id]);
    expect(rows[0]!.unit_count).toBe(5);
    await expect(asUser(P2, () => db.query(`select public.fn_change_booking_range($1, 1, 25)`, [b!.id]))).rejects.toThrow(/أكبر من الحدّ/);
  });

  it("النقل ذرّي: إلى موعدٍ ممتلئ يُرفض ويبقى القديم، وإلى متاحٍ ينجح", async () => {
    const [b] = (await db.query<{ id: string }>(`select id from public.bookings where slot_id = $1 and participant_id = $2 and cancelled_at is null`, [s1, pid[P2]])).rows;
    await expect(asUser(P2, () => db.query(`select public.fn_move_booking($1, $2, 1, 1)`, [b!.id, s2]))).rejects.toThrow(/اكتمل/);
    expect((await roster(s1)).some((r) => r.full_name === "مشارك 2")).toBe(true);
    await asUser(P2, () => db.query(`select public.fn_move_booking($1, $2, 1, 2)`, [b!.id, s3]));
    expect((await roster(s1)).some((r) => r.full_name === "مشارك 2")).toBe(false);
    expect((await roster(s3)).find((r) => r.full_name === "مشارك 2")?.unit_count).toBe(2);
  });

  it("بعد الإغلاق: المشارك لا يلغي، والإدارة تلغي بسببٍ إلزامي (`BR-BOOK-03`)", async () => {
    const bid = await id(
      `insert into public.bookings (slot_id, type_id, program_id, participant_id, track_id) values ($1, $2, $3, $4, $5) returning id`,
      [closed, typeId, programId, pid[P4], trackA],
    );
    await expect(asUser(P4, () => db.query(`select public.fn_cancel_booking($1)`, [bid]))).rejects.toThrow(/انتهى وقت الإلغاء/);
    await expect(asUser(ADMIN, () => db.query(`select public.fn_admin_cancel_booking($1, '')`, [bid]))).rejects.toThrow(/سبب/);
    await asUser(ADMIN, () => db.query(`select public.fn_admin_cancel_booking($1, 'اعتذر بالهاتف')`, [bid]));
    const { rows } = await db.query(`select cancelled_at is not null c, cancel_reason from public.bookings where id = $1`, [bid]);
    expect(rows[0]).toEqual({ c: true, cancel_reason: "اعتذر بالهاتف" });
  });

  it("المنسحب يخرج من الدور والسعة، ومن تغيّر مساره يُعلَّم", async () => {
    await db.query(`update public.participants set track_id = $1 where id = $2`, [trackB, pid[P3]]);
    expect((await roster(s1)).find((r) => r.full_name === "مشارك 3")?.track_changed).toBe(true);
    await db.query(`update public.participants set track_id = $1 where id = $2`, [trackA, pid[P3]]);
    await db.query(`update public.participants set deleted_at = now() where id = $1`, [pid[P3]]);
    expect(await roster(s1)).toHaveLength(0);
    await db.query(`update public.participants set deleted_at = null where id = $1`, [pid[P3]]);
  });

  it("السعة لا تنزل تحت عدد الحاجزين، والموعد فيه حاجزون لا يُؤرشف", async () => {
    await expect(
      asUser(ADMIN, () => db.query(`select public.fn_save_booking_slot($1, $2, now() + interval '5 days', 120, 'المكان', 1, null)`, [typeId, s3])),
    ).rejects.toThrow(/السعة أقل/);
    await expect(asUser(ADMIN, () => db.query(`select public.fn_archive_booking_slot($1)`, [s3]))).rejects.toThrow(/حاجزون/);
  });

  it("النوع المخفي لا يُحجز", async () => {
    await saveType(ADMIN, { id: typeId, visible: false });
    await expect(book(P6, s3, 1, 1)).rejects.toThrow(/غير متاح/);
    await saveType(ADMIN, { id: typeId, visible: true });
  });

  it("نوعٌ بلا مقدار يُحجز فيه دون أخطاء، والمقدار المرسَل يُهمَل", async () => {
    plainTypeId = await saveType(ADMIN, { name: "لقاء الأسرة", quota: null, tracks: [], range: false, max: null, executors: 1 });
    plainSlot = await saveSlot(plainTypeId, "3 days", 10);
    await book(P5, plainSlot);
    await book(P6, plainSlot, 3, 4);
    const rows = await roster(plainSlot);
    expect(rows.map((r) => [r.queue, r.executor, r.unit_count])).toEqual([
      [1, 1, null],
      [2, 1, null],
    ]);
  });
});

describe("حجز المواعيد · التزامن", () => {

  it("آخر رصيدٍ لا يُصرف في موعدين متزامنين", async () => {
    // P8 رصيده ٢: يحجز واحداً، ثم موعدان متزامنان على الرصيد الباقي.
    await book(P8, s1, 1, 1);
    const second = await contended(P8, `select public.fn_book_slot($1, $2, 1, 1)`, [pid[P8], raceA], () => book(P8, raceB, 1, 1));
    expect(second).toMatch(/استنفدتَ رصيدك/);
  });

  it("نقل المشارك لا يمرّ مع إلغاء الإدارة المتزامن", async () => {
    const [b] = (await db.query<{ id: string }>(`select id from public.bookings where slot_id = $1 and participant_id = $2 and cancelled_at is null`, [raceA, pid[P8]])).rows;
    const move = await contended(ADMIN, `select public.fn_admin_cancel_booking($1, 'اعتذر')`, [b!.id], () =>
      asUser(P8, () => db.query(`select public.fn_move_booking($1, $2, 1, 1)`, [b!.id, raceB])),
    );
    expect(move).toMatch(/لا حجز لك|أُلغي/);
    const { rows } = await db.query(`select count(*)::int n from public.bookings where participant_id = $1 and slot_id = $2 and cancelled_at is null`, [pid[P8], raceB]);
    expect(rows[0]!.n).toBe(0);
    const { rows: c } = await db.query(`select cancel_reason from public.bookings where id = $1`, [b!.id]);
    expect(c[0]!.cancel_reason).toBe("اعتذر");
  });
  it("المقعد الأخير لا يأخذه اثنان متزامنان", async () => {
    await other.query("begin");
    await other.query("set local role authenticated");
    await other.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: P6, role: "authenticated" })]);
    await other.query(`select public.fn_book_slot($1, $2, 1, 1)`, [pid[P6], race]);

    const second = book(P7, race, 1, 1).then(
      () => "booked",
      (e: Error) => e.message,
    );
    for (let i = 0; i < 50; i++) {
      const { rows } = await other.query(
        `select count(*)::int n from pg_stat_activity where wait_event_type = 'Lock' and query like '%fn_book_slot%'`,
      );
      if (rows[0]!.n > 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await other.query("commit");
    expect(await second).toMatch(/اكتمل/);
    expect((await roster(race)).map((r) => r.full_name)).toEqual(["مشارك 6"]);
  });
});

describe("حجز المواعيد · شرط التأهل للاختبار (adr/0079)", () => {
  let examId: string;
  let gated: string;
  let slot: string;
  const bookableTypes = async (uid: string) =>
    asUser(uid, async () =>
      (await db.query<{ type_id: string }>(`select type_id from public.fn_my_bookable($1)`, [pid[uid]])).rows.map((r) => r.type_id),
    );

  it("يُربط النوع باختبارٍ شفهي من البرنامج بإذن الإدارة وحدها، ويُدقَّق", async () => {
    examId = await id(
      `insert into public.exams (program_id, name, exam_type, stage, pass_percentage, question_count, judge_count,
                                 award_percentage, entry_percentage)
       values ($1, 'النهائي', 'oral', 'final', 80, 15, 3, 90, 100) returning id`,
      [programId],
    );
    gated = await saveType(ADMIN, { name: "الاختبار النهائي", visible: false, quota: 1, tracks: [], range: false, max: null, executors: 6 });
    slot = await saveSlot(gated, "3 days", 6);
    await expect(asUser(P1, () => db.query(`select public.fn_set_booking_type_exam($1, $2)`, [gated, examId]))).rejects.toThrow(/لا صلاحية/);
    await expect(
      asUser(ADMIN, () => db.query(`select public.fn_set_booking_type_exam($1, $2)`, [gated, "00000000-0000-4000-8000-0000000000ff"])),
    ).rejects.toThrow(/اختبارٍ شفهي من البرنامج نفسه/);
    await asUser(ADMIN, () => db.query(`select public.fn_set_booking_type_exam($1, $2)`, [gated, examId]));
    const audit = await db.query(
      `select after ->> 'exam_id' e from public.audit_log where entity_id = $1 and action = 'booking_type_saved' order by created_at desc limit 1`,
      [gated],
    );
    expect(audit.rows[0]!.e).toBe(examId);
  });

  it("**غير المتأهل** لا يُشعَر بفتحه، ولا يرى مواعيده، ولا يحجزها ولو استدعى الدالة", async () => {
    await saveType(ADMIN, { id: gated, name: "الاختبار النهائي", visible: true, quota: 1, tracks: [], range: false, max: null, executors: 6 });
    const notified = await db.query(`select count(*)::int n from public.notifications where ref_key = $1`, [`bookings_opened:${gated}`]);
    expect(notified.rows[0]!.n).toBe(0);
    expect(await bookableTypes(P1)).not.toContain(gated);
    await expect(book(P1, slot)).rejects.toThrow(/لمن تأهّل للاختبار — لم تبلغ نسبة الإنجاز المطلوبة بعد/);
  });

  it("**المتأهل** يرى ويحجز، والنوع غير المربوط كما كان، والمربوط يُعرف (adr/0083)", async () => {
    await db.query(`update public.exams set entry_percentage = 0 where id = $1`, [examId]);
    expect(await bookableTypes(P1)).toContain(gated);
    expect(await bookableTypes(P1)).toContain(typeId);
    const forExam = await asUser(P1, async () =>
      (await db.query<{ type_id: string; for_exam: boolean }>(`select distinct type_id, for_exam from public.fn_my_bookable($1)`, [pid[P1]]))
        .rows,
    );
    expect(forExam.find((r) => r.type_id === gated)!.for_exam).toBe(true);
    expect(forExam.find((r) => r.type_id === typeId)!.for_exam).toBe(false);
    expect(await book(P1, slot)).toBeTruthy();
  });

  it("**بعد الفرز** الشرط قرار الفرز لا المعادلة (adr/0081)", async () => {
    // حارسٌ يحصر `sorted_at` في الحسم — والحسم خارج هذا الاختبار، فيُكتب الحقل وحده بلا مشغّلات ثم يُعاد.
    const raw = (sql: string, args: unknown[]) =>
      db.query(`set session_replication_role = replica`).then(() => db.query(sql, args)).finally(() => db.query(`reset session_replication_role`));
    const before = await db.query<{ status: string }>(`select status from public.participants where id = $1`, [pid[P2]]);
    try {
      await raw(`update public.exams set sorted_at = now(), entry_percentage = 0 where id = $1`, [examId]);
      // المعادلة تمرّره، والفرز لم يؤهّله.
      expect(await bookableTypes(P2)).not.toContain(gated);
      await expect(book(P2, slot)).rejects.toThrow(/لمن تأهّل للاختبار/);
      // والفرز أهّله والمعادلة لا تمرّره (استثناء).
      await raw(`update public.exams set entry_percentage = 100 where id = $1`, [examId]);
      await raw(`update public.participants set status = 'qualified' where id = $1`, [pid[P2]]);
      expect(await bookableTypes(P2)).toContain(gated);
    } finally {
      await raw(`update public.participants set status = $2 where id = $1`, [pid[P2], before.rows[0]!.status]);
      await raw(`update public.exams set sorted_at = null, entry_percentage = 100 where id = $1`, [examId]);
    }
  });

  it("**فكّ الربط** بالفارغ يعيد النوع بلا شرط", async () => {
    await db.query(`update public.exams set entry_percentage = 100 where id = $1`, [examId]);
    expect(await bookableTypes(P2)).not.toContain(gated);
    await asUser(ADMIN, () => db.query(`select public.fn_set_booking_type_exam($1, null)`, [gated]));
    expect(await bookableTypes(P2)).toContain(gated);
  });
});
