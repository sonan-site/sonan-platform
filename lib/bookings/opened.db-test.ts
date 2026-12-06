import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * إشعار «مواعيد مفتوحة للحجز» (الهجرة 20261207100000 · adr/0068).
 *
 * ما يُفحَص جوهراً: **يصل المؤهَّلَ وحده مرةً واحدة** عند إظهار نوعٍ فيه موعدٌ مفتوح — لا عند الحفظ وهو
 * ظاهر، ولا بإخفائه ثم إظهاره، ولا لنوعٍ بلا موعدٍ مفتوح — ونصّه اسم النوع في «تنبيهاتي» والجهاز معاً.
 */

let db: Client;

const IN_TRACK = "00000000-0000-4000-8000-000000000b01";
const OTHER_TRACK = "00000000-0000-4000-8000-000000000b02";
const NOT_QUALIFIED = "00000000-0000-4000-8000-000000000b03";
const USERS = [IN_TRACK, OTHER_TRACK, NOT_QUALIFIED];

let sectionId: string;
let programId: string;
let trackA: string;
let trackB: string;

const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;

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

/** نوعٌ مخفيٌّ لمسار «أ» — بموعدٍ يُغلق حجزه بعد يومين، أو بلا موعد. */
async function hiddenType(name: string, withSlot: boolean): Promise<string> {
  const type = await id(
    `insert into public.booking_types (program_id, name, visible, cutoff_hours, track_ids)
     values ($1, $2, false, 5, array[$3::uuid]) returning id`,
    [programId, name, trackA],
  );
  if (withSlot) {
    await db.query(
      `insert into public.booking_slots (type_id, program_id, starts_at, duration_minutes, place, capacity)
       values ($1, $2, now() + interval '2 days', 90, 'المقر', 35)`,
      [type, programId],
    );
  }
  return type;
}

const sent = async (type: string) =>
  (
    await db.query<{ recipient_id: string }>(
      `select recipient_id from public.notifications where ref_key = 'bookings_opened:' || $1 and deleted_at is null`,
      [type],
    )
  ).rows.map((r) => r.recipient_id);

const show = (type: string, visible = true) =>
  db.query(`update public.booking_types set visible = $2 where id = $1`, [type, visible]);

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();

  for (const [i, uid] of USERS.entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `bookings-opened-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name, phone) values ($1, $2, $3)`, [
      uid,
      `مشارك ${i}`,
      `+96650000078${i}`,
    ]);
  }
  sectionId = await id(`insert into public.sections (name) values ('قسم فتح المواعيد') returning id`);
  programId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج فتح المواعيد', 'zz-bookings-opened') returning id`,
    [sectionId],
  );
  trackA = await id(`insert into public.tracks (program_id, name) values ($1, 'أ') returning id`, [programId]);
  trackB = await id(`insert into public.tracks (program_id, name) values ($1, 'ب') returning id`, [programId]);
  for (const [uid, track, status] of [
    [IN_TRACK, trackA, "registered"],
    [OTHER_TRACK, trackB, "registered"],
    [NOT_QUALIFIED, trackA, "not_qualified"],
  ] as const) {
    await db.query(`insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, $4)`, [
      uid,
      programId,
      track,
      status,
    ]);
  }
});

afterAll(async () => {
  if (programId) {
    await db.query(`delete from public.notifications where recipient_id = any($1::uuid[])`, [USERS]);
    await db.query(`delete from public.booking_slots where program_id = $1`, [programId]);
    await db.query(`delete from public.booking_types where program_id = $1`, [programId]);
    await db.query(`delete from public.participants where program_id = $1`, [programId]);
    await db.query(`delete from public.tracks where program_id = $1`, [programId]);
    await db.query(`delete from public.programs where id = $1`, [programId]);
    await db.query(`delete from public.sections where id = $1`, [sectionId]);
  }
  await db.query(`delete from public.profiles where user_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from auth.users where id = any($1::uuid[])`, [USERS]);
  await db?.end();
});

describe("إشعار فتح المواعيد", () => {
  it("**المخفي لا يُشعِر**، وإظهاره يصل المؤهَّل وحده: مساره في النوع ويتبع الخطة", async () => {
    const type = await hiddenType("جلسات التسميع", true);
    expect(await sent(type)).toEqual([]);
    await show(type);
    expect(await sent(type)).toEqual([IN_TRACK]);
  });

  it("**مرةً واحدة:** الحفظ وهو ظاهر، أو إخفاؤه ثم إظهاره، لا يعيده", async () => {
    const type = await hiddenType("جلسات المراجعة", true);
    await show(type);
    await db.query(`update public.booking_types set name = 'جلسات المراجعة٢', visible = true where id = $1`, [type]);
    await show(type, false);
    await show(type);
    expect(await sent(type)).toEqual([IN_TRACK]);
  });

  it("**نوعٌ بلا موعدٍ مفتوح لا يُعلَن**", async () => {
    const type = await hiddenType("بلا مواعيد", false);
    await show(type);
    expect(await sent(type)).toEqual([]);
  });

  it("**نصّه اسم النوع** في «تنبيهاتي» بوجهة مشاركته، وفي طابور الجهاز", async () => {
    const type = await hiddenType("جلسات النص", true);
    await show(type);
    const mine = await asUser(IN_TRACK, async () =>
      (
        await db.query<{ body: string; participant_id: string | null }>(
          `select body, participant_id from public.fn_my_notifications() where kind = 'bookings_opened' and body = 'جلسات النص'`,
        )
      ).rows,
    );
    expect(mine).toHaveLength(1);
    expect(mine[0]!.participant_id).not.toBeNull();
    const claimed = (
      await db.query<{ body: string }>(
        `select body from public.fn_push_claim(200) where recipient_id = $1 and kind = 'bookings_opened'`,
        [IN_TRACK],
      )
    ).rows.map((r) => r.body);
    expect(claimed).toContain("جلسات النص");
  });
});
