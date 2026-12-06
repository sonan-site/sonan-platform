import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * رصد التسميع بالواجبات (الهجرة 20261130110000 · adr/0066).
 *
 * مادةٌ من أربعين وحدة، والمسار «أ» نصيبه غير متصل (١–١٠ ثم ٢١–٢٥). خطةٌ بستة واجبات
 * مقاديرها ٣ و٢ و٣ و٢ و٣ و٢ (خمس عشرة وحدة). نوعٌ برصد ومهلة ٢٤ ساعة، ونوعٌ بلا رصد.
 * المسمّعان R1 وR2 بدورٍ محصورٍ في البرنامج، وR3 يحمل الصلاحية بلا تعيين.
 * ووقت الموعد يُنقل مباشرةً في الإعداد ليقع قبل يومه أو فيه أو بعد مهلته.
 */

let db: Client;
let sectionId: string;
let programId: string;
let trackA: string;
let fieldId: string;
let planId: string;
let adminRole: string;
let reciterRole: string;
let typeId: string;
let plainType: string;
let slot: string;
let slot2: string;
let plainSlot: string;
const pid: Record<string, string> = {};
const bid: Record<string, string> = {};

const ADMIN = "00000000-0000-4000-8000-0000000c0a01";
const R1 = "00000000-0000-4000-8000-0000000c0a02";
const R2 = "00000000-0000-4000-8000-0000000c0a03";
const R3 = "00000000-0000-4000-8000-0000000c0a04";
const P1 = "00000000-0000-4000-8000-0000000c0a11";
const P2 = "00000000-0000-4000-8000-0000000c0a12";
const P3 = "00000000-0000-4000-8000-0000000c0a13";
const USERS = [ADMIN, R1, R2, R3, P1, P2, P3];

async function asUser<T>(uid: string, work: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query("set local role authenticated");
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    const result = await work();
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}

const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;
const call = (uid: string, sql: string, params: unknown[] = []) => asUser(uid, () => db.query(sql, params));
const rows = async <T extends object>(uid: string, sql: string, params: unknown[] = []) =>
  (await asUser(uid, () => db.query<T & Record<string, unknown>>(sql, params))).rows;

const assign = (uid: string, slotId: string, no: number, user: string | null) =>
  call(uid, `select public.fn_set_slot_reciter($1, $2, $3)`, [slotId, no, user]);
const record = async (uid: string, booking: string, from: number, to: number) =>
  (await rows<{ id: string }>(uid, `select public.fn_record_recital($1, $2, $3) id`, [booking, from, to]))[0]!.id;
const undo = (uid: string, recital: string) => call(uid, `select public.fn_undo_recital($1)`, [recital]);
type Duty = { day_number: number; units: number; recital_id: string | null; this_booking: boolean | null };
const duties = (uid: string, booking: string) => rows<Duty>(uid, `select * from public.fn_booking_duties($1)`, [booking]);

/** ينقل الموعد: قبل يومه، أو في يومه (بدأ قبل نصف ساعة)، أو بعد انقضاء مهلته. */
async function moveSlot(slotId: string, when: "before" | "today" | "after"): Promise<void> {
  const at = {
    before: "now() + interval '3 days'",
    // في يومه بتوقيت الرياض: إن عبر منتصف الليل بنقص نصف ساعة فبداية اليوم نفسه.
    today: "greatest(now() - interval '30 minutes', ((now() at time zone 'Asia/Riyadh')::date)::timestamp at time zone 'Asia/Riyadh')",
    after: "now() - interval '3 days'",
  }[when];
  await db.query(`update public.booking_slots set starts_at = ${at}, duration_minutes = 5 where id = $1`, [slotId]);
}

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();

  for (const [i, uid] of USERS.entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `recital-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name, phone) values ($1, $2, $3)`, [
      uid,
      `حساب ${i}`,
      `+96650006520${i}`,
    ]);
  }
  sectionId = await id(`insert into public.sections (name) values ('قسم التسميع') returning id`);
  programId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج التسميع', 'recital-test') returning id`,
    [sectionId],
  );
  adminRole = await id(`insert into public.roles (name) values ('إدارة التسميع') returning id`);
  for (const code of ["programs.read", "programs.write", "participants.read"]) {
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [adminRole, code]);
  }
  await db.query(`insert into public.user_roles (user_id, role_id) values ($1, $2)`, [ADMIN, adminRole]);
  reciterRole = await id(`insert into public.roles (name) values ('مسمّع الاختبار') returning id`);
  await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, 'bookings.recite')`, [reciterRole]);
  for (const uid of [R1, R2, R3]) {
    await db.query(`insert into public.user_roles (user_id, role_id, scope_program_id) values ($1, $2, $3)`, [
      uid,
      reciterRole,
      programId,
    ]);
  }
  await asUser(ADMIN, () =>
    db.query(`select public.fn_set_material_sections($1, $2::jsonb)`, [programId, JSON.stringify([{ name: "الإيمان", count: 40 }])]),
  );
  trackA = await id(`insert into public.tracks (program_id, name) values ($1, 'أ') returning id`, [programId]);
  await db.query(
    `insert into public.track_content_ranges (track_id, from_sequence, to_sequence, sort_order)
     values ($1, 1, 10, 0), ($1, 21, 25, 1)`,
    [trackA],
  );
  fieldId = await id(
    `insert into public.task_fields (program_id, label, kind, is_base) values ($1, 'حفظ', 'ranged', true) returning id`,
    [programId],
  );
  planId = (
    await asUser(ADMIN, () => db.query<{ id: string }>(`select public.fn_create_plan($1, null, false) id`, [programId]))
  ).rows[0]!.id;
  const values = [3, 2, 3, 2, 3, 2].map((amount, i) => ({ day: i + 1, field_id: fieldId, amount }));
  await asUser(ADMIN, () =>
    db.query(`select public.fn_save_plan($1, $2::jsonb, 'اختبار')`, [planId, JSON.stringify({ day_count: 6, values })]),
  );
  for (const uid of [P1, P2, P3]) {
    pid[uid] = await id(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'registered') returning id`,
      [uid, programId, trackA],
    );
  }

  const saveType = (recital: boolean) =>
    asUser(ADMIN, async () =>
      (
        await db.query<{ id: string }>(
          `select public.fn_save_booking_type($1, null, $2, 'وصف', true, 'in_person', 5, 0, '{}'::uuid[], true, null, 2,
                                              'queued', $3, 24) id`,
          [programId, recital ? "جلسات التسميع" : "لقاء", recital],
        )
      ).rows[0]!.id,
    );
  typeId = await saveType(true);
  plainType = await saveType(false);
  const saveSlot = (type: string) =>
    asUser(ADMIN, async () =>
      (
        await db.query<{ id: string }>(
          `select public.fn_save_booking_slot($1, null, now() + interval '3 days', 120, 'جامع الحي', 10, null) id`,
          [type],
        )
      ).rows[0]!.id,
    );
  slot = await saveSlot(typeId);
  slot2 = await saveSlot(typeId);
  plainSlot = await saveSlot(plainType);
  const book = (uid: string, s: string, from: number, to: number) =>
    asUser(uid, async () =>
      (await db.query<{ id: string }>(`select public.fn_book_slot($1, $2, $3, $4) id`, [pid[uid], s, from, to])).rows[0]!.id,
    );
  bid.p1 = await book(P1, slot, 1, 10); // الدور ١ · المنفّذ ١
  bid.p2 = await book(P2, slot, 1, 5); // الدور ٢ · المنفّذ ٢
  bid.p3 = await book(P3, slot, 1, 3); // الدور ٣ · المنفّذ ١
  bid.p1b = await book(P1, slot2, 21, 25); // موعدٌ ثانٍ للمشارك نفسه
  bid.plain = await book(P1, plainSlot, 1, 1);
});

afterAll(async () => {
  if (programId) {
    await db.query(`delete from public.audit_log where actor_id = any($1::uuid[])`, [USERS]);
    await db.query(`delete from public.booking_recitals where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_slot_executors where program_id = $1`, [programId]);
    await db.query(`delete from public.bookings where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_slots where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_types where program_id = $1`, [programId]);
    await db.query(`delete from public.participants where program_id = $1`, [programId]);
    for (const table of ["plan_versions", "plan_values"]) {
      await db.query(`delete from public.${table} where plan_id in (select id from public.plans where program_id = $1)`, [programId]);
    }
    await db.query(`delete from public.plans where program_id = $1`, [programId]);
    await db.query(`delete from public.task_fields where program_id = $1`, [programId]);
    await db.query(`delete from public.track_content_ranges where track_id = $1`, [trackA]);
    await db.query(`delete from public.content_units where program_id = $1`, [programId]);
    await db.query(`delete from public.material_sections where program_id = $1`, [programId]);
    await db.query(`delete from public.tracks where program_id = $1`, [programId]);
    await db.query(`delete from public.user_roles where scope_program_id = $1`, [programId]);
    await db.query(`delete from public.programs where id = $1`, [programId]);
    await db.query(`delete from public.sections where id = $1`, [sectionId]);
  }
  for (const role of [adminRole, reciterRole]) {
    if (!role) continue;
    await db.query(`delete from public.user_roles where role_id = $1`, [role]);
    await db.query(`delete from public.role_permissions where role_id = $1`, [role]);
    await db.query(`delete from public.roles where id = $1`, [role]);
  }
  // إظهار نوعٍ يُشعِر مشاركيه (adr/0068) — والإشعار يشير إلى الحساب، فيُحذف قبله.
  await db.query(`delete from public.notifications where recipient_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from public.profiles where user_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from auth.users where id = any($1::uuid[])`, [USERS]);
  await db?.end();
});

describe("رصد التسميع · الإعداد والتعيين", () => {
  it("النوع يحفظ إعداداته الجديدة", async () => {
    const t = await db.query(`select reception, recital_enabled, recital_edit_hours from public.booking_types where id = $1`, [typeId]);
    expect(t.rows[0]).toEqual({ reception: "queued", recital_enabled: true, recital_edit_hours: 24 });
  });

  it("الإدارة تعيّن من يحمل الصلاحية برقم منفّذ، ومن كان برقمٍ آخر يُنقل إليه", async () => {
    await assign(ADMIN, slot, 1, R1);
    await assign(ADMIN, slot, 2, R1);
    let list = await rows<{ slot_id: string; executor_no: number; user_id: string }>(
      ADMIN,
      `select * from public.fn_booking_slot_reciters($1)`,
      [programId],
    );
    expect(list.filter((r) => r.slot_id === slot).map((r) => [r.executor_no, r.user_id])).toEqual([[2, R1]]);
    await assign(ADMIN, slot, 1, R1);
    await assign(ADMIN, slot, 2, R2);
    await assign(ADMIN, slot2, 1, R2);
    await assign(ADMIN, plainSlot, 1, R1);
    list = await rows(ADMIN, `select * from public.fn_booking_slot_reciters($1)`, [programId]);
    expect(list.filter((r) => r.slot_id === slot).map((r) => [r.executor_no, r.user_id])).toEqual([
      [1, R1],
      [2, R2],
    ]);
  });

  it("يُرفض من لا يحمل الصلاحية، والرقم خارج العدد، ومن لا يدير البرنامج", async () => {
    await expect(assign(ADMIN, slot, 1, P1)).rejects.toThrow(/لا يحمل صلاحية التسميع/);
    await expect(assign(ADMIN, slot, 3, R3)).rejects.toThrow(/خارج عدد منفّذي الموعد/);
    await expect(assign(R1, slot, 1, R3)).rejects.toThrow(/لا صلاحية/);
    // ومدير المنصة (دور النظام يحمل الكتالوج كاملاً) مرشّحٌ كذلك.
    const ids = (await rows<{ user_id: string }>(ADMIN, `select * from public.fn_booking_reciter_candidates($1)`, [programId])).map(
      (c) => c.user_id,
    );
    expect(ids).toEqual(expect.arrayContaining([R1, R2, R3]));
    expect(ids).not.toContain(P1);
  });
});

describe("رصد التسميع · ما يراه المسمّع", () => {
  it("مواعيده في الأنواع ذات الرصد وحدها، وكل حاجزيها ومن في دوره أولاً", async () => {
    const mine = await rows<{ slot_id: string; executor_no: number; booked: number }>(R1, `select * from public.fn_reciter_slots()`);
    expect(mine.map((s) => [s.slot_id, s.executor_no, s.booked])).toEqual([[slot, 1, 3]]);
    const sheet = await rows<{ queue: number; mine: boolean }>(R2, `select * from public.fn_reciter_roster($1)`, [slot]);
    expect(sheet.map((r) => [r.queue, r.mine])).toEqual([
      [2, true],
      [1, false],
      [3, false],
    ]);
    expect(await rows(R3, `select * from public.fn_reciter_slots()`)).toHaveLength(0);
    await expect(rows(R3, `select * from public.fn_reciter_roster($1)`, [slot])).rejects.toThrow(/لست مسمّعاً/);
    await expect(rows(R1, `select * from public.fn_reciter_roster($1)`, [plainSlot])).rejects.toThrow(/لست مسمّعاً/);
  });

  it("واجبات الطالب من خطته بمقاديرها، ولا يراها غير المسمّع والإدارة", async () => {
    const list = await duties(R1, bid.p1!);
    expect(list.map((d) => [d.day_number, d.units])).toEqual([
      [1, 3],
      [2, 2],
      [3, 3],
      [4, 2],
      [5, 3],
      [6, 2],
    ]);
    expect(list.every((d) => d.recital_id === null)).toBe(true);
    expect(await duties(ADMIN, bid.p1!)).toHaveLength(6);
    await expect(duties(R3, bid.p1!)).rejects.toThrow(/لا صلاحية/);
    await expect(duties(P1, bid.p1!)).rejects.toThrow(/لا صلاحية/);
    await expect(rows(P1, `select public.fn_recital_material($1)`, [slot])).rejects.toThrow(/لا صلاحية/);
  });
});

describe("رصد التسميع · الرصد", () => {
  it("قبل يوم الموعد لا رصد", async () => {
    await expect(record(R1, bid.p1!, 1, 3)).rejects.toThrow(/يُفتح الرصد يوم الموعد/);
  });

  it("يوم الموعد: يرصد مدى لأي حاجز، بعدد وحداته وراصده (`BR-BOOK-04`)", async () => {
    await moveSlot(slot, "today");
    await moveSlot(slot2, "today");
    await record(R1, bid.p1!, 1, 3);
    await record(R2, bid.p1!, 4, 4); // ليس في دوره — ويقدر
    const r = await db.query(
      `select from_day, to_day, units, recorded_by from public.booking_recitals where booking_id = $1 and deleted_at is null order by from_day`,
      [bid.p1],
    );
    expect(r.rows).toEqual([
      { from_day: 1, to_day: 3, units: 8, recorded_by: R1 },
      { from_day: 4, to_day: 4, units: 2, recorded_by: R2 },
    ]);
    const audit = await db.query(`select count(*)::int n from public.audit_log where action = 'recital_recorded' and actor_id = $1`, [R1]);
    expect(audit.rows[0]!.n).toBe(1);
  });

  it("لا يُرصد واجبٌ مرتين، ولا خارج الخطة (`BR-BOOK-05`)", async () => {
    await expect(record(R1, bid.p1!, 3, 5)).rejects.toThrow(/رُصد من قبل/);
    await expect(record(R1, bid.p1!, 5, 7)).rejects.toThrow(/خارج واجبات خطته/);
    await expect(record(R1, bid.p1!, 0, 1)).rejects.toThrow(/خارج واجبات خطته/);
  });

  it("الرصد في موعدٍ ثانٍ منفصل، وما رُصد قبله معلَّمٌ لا يُعاد", async () => {
    const list = await duties(R2, bid.p1b!);
    expect(list.filter((d) => d.recital_id !== null).map((d) => [d.day_number, d.this_booking])).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [4, false],
    ]);
    await expect(record(R2, bid.p1b!, 4, 5)).rejects.toThrow(/رُصد من قبل/);
    await record(R2, bid.p1b!, 5, 6);
    const mine = await rows<{ slot_id: string; recitals: { from_day: number; to_day: number; units: number }[] }>(
      P1,
      `select slot_id, recitals from public.fn_my_bookings($1)`,
      [pid[P1]],
    );
    expect(mine.find((b) => b.slot_id === slot)!.recitals).toEqual([
      { from_day: 1, to_day: 3, units: 8 },
      { from_day: 4, to_day: 4, units: 2 },
    ]);
    expect(mine.find((b) => b.slot_id === slot2)!.recitals).toEqual([{ from_day: 5, to_day: 6, units: 5 }]);
  });

  it("يتراجع المسمّع في المهلة، فيعود الواجب حرّاً", async () => {
    const r = (
      await db.query<{ id: string }>(
        `select id from public.booking_recitals where booking_id = $1 and from_day = 4 and deleted_at is null`,
        [bid.p1],
      )
    ).rows[0]!.id;
    await undo(R1, r);
    const list = await duties(R1, bid.p1!);
    expect(list.find((d) => d.day_number === 4)!.recital_id).toBeNull();
    await record(R1, bid.p1!, 4, 4);
  });

  it("الحجز المرصود لا يُلغى، ولا يُؤرشف موعده في مهلته", async () => {
    await expect(call(ADMIN, `select public.fn_admin_cancel_booking($1, 'سبب واضح')`, [bid.p1])).rejects.toThrow(/رُصد تسميعٌ/);
    await expect(call(ADMIN, `select public.fn_archive_booking_slot($1)`, [slot])).rejects.toThrow(/نوعه برصد التسميع/);
    await expect(call(ADMIN, `select public.fn_archive_booking_type($1)`, [typeId])).rejects.toThrow(/فيها حاجزون/);
  });

  it("لا يُطفأ الرصد في نوعٍ رُصد فيه، وحفظ الكود السابق بلا الإعدادات الجديدة يُبقيها", async () => {
    await expect(
      call(
        ADMIN,
        `select public.fn_save_booking_type($1, $2, 'جلسات التسميع', 'وصف', true, 'in_person', 5, 0, '{}'::uuid[], true, null, 2,
                                            'queued', false, 24)`,
        [programId, typeId],
      ),
    ).rejects.toThrow(/لا يُطفأ رصد التسميع/);
    // كما يستدعيها كود الدفعة الأولى بين تطبيق الهجرة ورفع الكود: اثنا عشر معاملاً بأسمائها.
    await call(
      ADMIN,
      `select public.fn_save_booking_type(p_program_id => $1, p_id => $2, p_name => 'جلسات التسميع', p_description => 'وصف',
         p_visible => true, p_mode => 'in_person', p_quota => 5, p_cutoff_hours => 0, p_track_ids => '{}'::uuid[],
         p_range_enabled => true, p_range_max_units => null, p_executors => 2)`,
      [programId, typeId],
    );
    const t = await db.query(`select reception, recital_enabled, recital_edit_hours from public.booking_types where id = $1`, [typeId]);
    expect(t.rows[0]).toEqual({ reception: "queued", recital_enabled: true, recital_edit_hours: 24 });
  });

  it("من سُحبت صلاحيته لا يرصد ولو بقي معيَّناً، وإنقاص المنفّذين يُخلي ما فوقهم", async () => {
    await expect(record(R3, bid.p2!, 1, 1)).rejects.toThrow(/لست مسمّعاً/);
    await db.query(`update public.booking_slots set executors = 1 where id = $1`, [slot]);
    await expect(record(R2, bid.p2!, 1, 1)).rejects.toThrow(/لست مسمّعاً/);
    await db.query(`update public.booking_slots set executors = null where id = $1`, [slot]);
    // رفع العدد بعد إنقاصه لا يعيد التعيين البائد صامتاً.
    await expect(record(R2, bid.p2!, 1, 1)).rejects.toThrow(/لست مسمّعاً/);
    await assign(ADMIN, slot, 2, R2);
    await db.query(`update public.user_roles set deleted_at = now() where user_id = $1 and role_id = $2`, [R2, reciterRole]);
    await expect(record(R2, bid.p2!, 1, 1)).rejects.toThrow(/لست مسمّعاً/);
    await db.query(`update public.user_roles set deleted_at = null where user_id = $1 and role_id = $2`, [R2, reciterRole]);
  });

  it("الإدارة ترى سطور الرصد براصديها", async () => {
    const list = await rows<{ from_day: number; recorder_name: string; plan_changed: boolean }>(
      ADMIN,
      `select * from public.fn_slot_recitals($1)`,
      [slot],
    );
    expect(list.map((r) => [r.from_day, r.recorder_name, r.plan_changed])).toEqual([
      [1, "حساب 1", false],
      [4, "حساب 1", false],
    ]);
  });

  it("يُعلَّم الرصد إن أُعيد توزيع واجباته في الخطة، لا بمجرد حفظها", async () => {
    const changed = async () =>
      (await rows<{ from_day: number; plan_changed: boolean }>(ADMIN, `select * from public.fn_slot_recitals($1)`, [slot])).map(
        (r) => [r.from_day, r.plan_changed],
      );
    const save = (amounts: number[]) =>
      call(ADMIN, `select public.fn_save_plan($1, $2::jsonb, 'اختبار')`, [
        planId,
        JSON.stringify({ day_count: 6, values: amounts.map((amount, i) => ({ day: i + 1, field_id: fieldId, amount })) }),
      ]);
    await save([3, 2, 3, 2, 3, 2]);
    expect(await changed()).toEqual([
      [1, false],
      [4, false],
    ]);
    await save([2, 3, 3, 2, 3, 2]); // يتغيّر الواجبان ١ و٢، ويبقى ما بعدهما
    expect(await changed()).toEqual([
      [1, true],
      [4, false],
    ]);
    await save([3, 2, 3, 2, 3, 2]);
    expect(await changed()).toEqual([
      [1, false],
      [4, false],
    ]);
  });
});

describe("رصد التسميع · بعد المهلة", () => {
  it("المسمّع لا يرصد ولا يتراجع، والإدارة تصحّح بسببٍ في سجل التدقيق", async () => {
    await moveSlot(slot, "after");
    await expect(record(R1, bid.p3!, 1, 1)).rejects.toThrow(/انقضت مهلة الرصد/);
    const r = (
      await db.query<{ id: string }>(
        `select id from public.booking_recitals where booking_id = $1 and from_day = 1 and deleted_at is null`,
        [bid.p1],
      )
    ).rows[0]!.id;
    await expect(undo(R1, r)).rejects.toThrow(/انقضت مهلة الرصد/);

    await expect(call(ADMIN, `select public.fn_admin_record_recital($1, 1, 1, '')`, [bid.p3])).rejects.toThrow(/اكتب سبب التصحيح/);
    await expect(call(R1, `select public.fn_admin_record_recital($1, 1, 1, 'سبب')`, [bid.p3])).rejects.toThrow(/لا صلاحية/);
    await call(ADMIN, `select public.fn_admin_record_recital($1, 1, 2, 'سمّع على الورق وتعطّل الجوال')`, [bid.p3]);
    const audit = await db.query(
      `select after->>'reason' reason from public.audit_log where action = 'recital_corrected' and actor_id = $1`,
      [ADMIN],
    );
    expect(audit.rows[0]!.reason).toBe("سمّع على الورق وتعطّل الجوال");

    await call(ADMIN, `select public.fn_admin_undo_recital($1, 'رصدٌ خاطئ')`, [r]);
    const gone = await db.query(`select deleted_by from public.booking_recitals where id = $1`, [r]);
    expect(gone.rows[0]!.deleted_by).toBe(ADMIN);
    // سجل التدقيق يحفظ الرصد كما كان قبل حذفه.
    const before = await db.query(
      `select before->>'deleted_at' deleted_at, before->>'from_day' from_day from public.audit_log
       where action = 'recital_corrected' and entity_id = $1`,
      [r],
    );
    expect(before.rows[0]).toEqual({ deleted_at: null, from_day: "1" });
  });

  it("الإدارة لا تصحّح قبل يوم الموعد، ولا في نوعٍ بلا رصد", async () => {
    await moveSlot(slot, "before");
    await expect(call(ADMIN, `select public.fn_admin_record_recital($1, 3, 3, 'سبب واضح')`, [bid.p3])).rejects.toThrow(
      /يُفتح الرصد يوم الموعد/,
    );
    await moveSlot(plainSlot, "today");
    await expect(call(ADMIN, `select public.fn_admin_record_recital($1, 1, 1, 'سبب واضح')`, [bid.plain])).rejects.toThrow(
      /بلا رصد تسميع/,
    );
  });
});
