import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * رابط مجموعة البرنامج — الهجرة `20261215100000` (adr/0071).
 *
 * برنامجٌ فيه خمسة مشاركين: من دخل، ومن قال لا، ومن ضغط ولم يُجب، ومن ظهرت له ولم يضغط، ومن لم تظهر له.
 * ومشرفٌ بالبرنامج، ومشرف برنامجٍ آخر لا يرى هذا.
 */

let db: Client;
let sectionId: string;
let programId: string;
let otherProgram: string;
let trackId: string;
let roleId: string;
let scopedRole: string;
const pa: Record<string, string> = {};

const ADMIN = "00000000-0000-4000-8000-000000000a71";
const ELSEWHERE = "00000000-0000-4000-8000-000000000a72";
const JOINS = "00000000-0000-4000-8000-000000000a73";
const DECLINES = "00000000-0000-4000-8000-000000000a74";
const CLICKS = "00000000-0000-4000-8000-000000000a75";
const SEES = "00000000-0000-4000-8000-000000000a76";
const ABSENT = "00000000-0000-4000-8000-000000000a77";
const STUDENTS = [JOINS, DECLINES, CLICKS, SEES, ABSENT];
const USERS = [ADMIN, ELSEWHERE, ...STUDENTS];
const LINK = "https://chat.whatsapp.com/DNaxh0enrCELXBS2quwRGU";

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

/** رمز خطأ القاعدة، أو null إن نجح. */
async function codeOf(work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? "unknown";
  }
}

const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;
const setLink = (uid: string, link: string, name = "مجموعة المسابقة", image = "") =>
  asUser(uid, () => db.query(`select public.fn_set_group_link($1, $2, $3, $4)`, [programId, link, name, image]));
type Nudge = { program_id: string; name: string; image_path: string | null; clicked: boolean };
const nudge = (uid: string) =>
  asUser(uid, async () => (await db.query<Nudge>(`select * from public.fn_group_nudge($1)`, [pa[uid]])).rows);
const click = (uid: string) =>
  asUser(uid, async () => (await db.query<{ link: string | null }>(`select public.fn_group_click($1) as link`, [pa[uid]])).rows[0]!.link);
const answer = (uid: string, value: string) =>
  asUser(uid, () => db.query(`select public.fn_group_answer($1, $2)`, [pa[uid], value]));
type RosterRow = { id: string; full_name: string; phone: string; state: string; last_active_at: string | null; done_days: number };
const roster = (uid: string) =>
  asUser(uid, async () => (await db.query<RosterRow>(`select * from public.fn_group_roster($1)`, [programId])).rows);
/** يُقدَّم موعد التذكير إلى الماضي — كأن الأيام الثلاثة مضت. */
const elapse = (uid: string) =>
  db.query(`update public.group_link_responses set remind_after = now() - interval '1 minute' where participant_id = $1`, [pa[uid]]);

beforeAll(async () => {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL غير مضبوط — اختبارات القاعدة لا تُتخطّى.");
  db = new Client({ connectionString: url });
  await db.connect();

  for (const [i, uid] of USERS.entries()) {
    await db.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [
      uid,
      `group-link-${i}@test.local`,
    ]);
    await db.query(`insert into public.profiles (user_id, full_name, phone) values ($1, $2, $3)`, [
      uid,
      `مشارك ${i}`,
      `+96650007100${i}`,
    ]);
  }
  sectionId = await id(`insert into public.sections (name) values ('قسم المجموعة') returning id`);
  programId = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج المجموعة', 'group-link-test') returning id`,
    [sectionId],
  );
  otherProgram = await id(
    `insert into public.programs (section_id, name, slug) values ($1, 'برنامج آخر', 'group-link-other') returning id`,
    [sectionId],
  );
  trackId = await id(`insert into public.tracks (program_id, name) values ($1, 'الأول') returning id`, [programId]);

  roleId = await id(`insert into public.roles (name) values ('مشرف المجموعة') returning id`);
  for (const code of ["programs.read", "programs.write", "participants.read"]) {
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [roleId, code]);
  }
  await db.query(`insert into public.user_roles (user_id, role_id, scope_program_id) values ($1, $2, $3)`, [ADMIN, roleId, programId]);
  scopedRole = await id(`insert into public.roles (name) values ('مشرف برنامج آخر للمجموعة') returning id`);
  for (const code of ["programs.read", "programs.write", "participants.read"]) {
    await db.query(`insert into public.role_permissions (role_id, permission_code) values ($1, $2)`, [scopedRole, code]);
  }
  await db.query(`insert into public.user_roles (user_id, role_id, scope_program_id) values ($1, $2, $3)`, [
    ELSEWHERE,
    scopedRole,
    otherProgram,
  ]);

  for (const uid of STUDENTS) {
    pa[uid] = await id(
      `insert into public.participants (user_id, program_id, track_id, status) values ($1, $2, $3, 'memorizing') returning id`,
      [uid, programId, trackId],
    );
  }
  // من دخل فتح المنصة أمس، ومن لم تظهر له لم يفتحها قط.
  await db.query(
    `insert into public.activity_hours (user_id, hour) values ($1, date_trunc('hour', now() - interval '1 day', 'UTC'))`,
    [JOINS],
  );
});

afterAll(async () => {
  if (scopedRole) await db.query(`delete from public.user_roles where role_id = $1`, [scopedRole]);
  if (roleId) await db.query(`delete from public.user_roles where role_id = $1`, [roleId]);
  if (programId) {
    await db.query(`delete from public.audit_log where actor_id = any($1::uuid[])`, [USERS]);
    await db.query(`delete from public.activity_hours where user_id = any($1::uuid[])`, [USERS]);
    await db.query(`delete from public.group_link_responses where participant_id = any($1::uuid[])`, [Object.values(pa)]);
    await db.query(`delete from public.program_group_links where program_id = any($1::uuid[])`, [[programId, otherProgram]]);
    await db.query(`delete from public.participants where program_id = $1`, [programId]);
    await db.query(`delete from public.tracks where program_id = $1`, [programId]);
    await db.query(`delete from public.programs where id = any($1::uuid[])`, [[programId, otherProgram]]);
    await db.query(`delete from public.sections where id = $1`, [sectionId]);
  }
  for (const role of [roleId, scopedRole].filter(Boolean)) {
    await db.query(`delete from public.role_permissions where role_id = $1`, [role]);
    await db.query(`delete from public.roles where id = $1`, [role]);
  }
  await db.query(`delete from public.profiles where user_id = any($1::uuid[])`, [USERS]);
  await db.query(`delete from auth.users where id = any($1::uuid[])`, [USERS]);
  await db?.end();
});

describe("رابط مجموعة البرنامج — الإدارة", () => {
  it("**بلا رابط لا بطاقة** — ولا سطر «ظهرت له»", async () => {
    expect(await nudge(SEES)).toEqual([]);
    const { rows } = await db.query(`select 1 from public.group_link_responses where participant_id = $1`, [pa[SEES]]);
    expect(rows).toHaveLength(0);
  });

  it("**حامل programs.write في نطاقه وحده** يضبطه — ومشرف برنامجٍ آخر 42501", async () => {
    expect(await codeOf(setLink(ELSEWHERE, LINK))).toBe("42501");
    expect(await codeOf(setLink(JOINS, LINK))).toBe("42501");
    expect(await codeOf(setLink(ADMIN, LINK))).toBeNull();
    const { rows } = await db.query(`select action from public.audit_log where actor_id = $1 and entity_id = $2`, [ADMIN, programId]);
    expect(rows.map((r) => r.action)).toContain("group_link_saved");
  });

  it("الرابط بشكل الدعوة وحده، والاسم لازم، والصورة يجب أن تكون في الحاوية", async () => {
    expect(await codeOf(setLink(ADMIN, "https://evil.test/DNaxh0enrCELXBS2quwRGU"))).toBe("23514");
    expect(await codeOf(setLink(ADMIN, `${LINK}?x=1`))).toBe("23514");
    expect(await codeOf(setLink(ADMIN, LINK, " "))).toBe("23514");
    expect(await codeOf(setLink(ADMIN, LINK, "م", `${programId}/group/00000000-0000-4000-8000-000000000000.jpg`))).toBe("P0002");
    const { rows } = await db.query(`select link, name from public.program_group_links where program_id = $1 and deleted_at is null`, [
      programId,
    ]);
    expect(rows).toEqual([{ link: LINK, name: "مجموعة المسابقة" }]);
  });

  it("**الرابط لا يقرؤه إلا فريق البرنامج** — لا المشارك ولا مشرف غيره", async () => {
    const read = (uid: string) =>
      asUser(uid, async () => (await db.query(`select link from public.program_group_links where program_id = $1`, [programId])).rows);
    expect(await read(ADMIN)).toHaveLength(1);
    expect(await read(JOINS)).toEqual([]);
    expect(await read(ELSEWHERE)).toEqual([]);
  });

  it("رفع الصورة: مسار برنامجه وحده لحامل programs.write", async () => {
    const ok = (uid: string, path: string) =>
      asUser(uid, async () => (await db.query<{ ok: boolean }>(`select private.program_media_upload_ok($1) as ok`, [path])).rows[0]!.ok);
    const file = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg";
    expect(await ok(ADMIN, `${programId}/group/${file}`)).toBe(true);
    expect(await ok(ADMIN, `${otherProgram}/group/${file}`)).toBe(false);
    expect(await ok(ADMIN, `${programId}/../${file}`)).toBe(false);
    expect(await ok(JOINS, `${programId}/group/${file}`)).toBe(false);
  });
});

describe("بطاقة المجموعة — المشارك", () => {
  it("**تظهر لصاحب المشاركة وحده**، وأول سؤالٍ يسجّل الظهور", async () => {
    expect(await nudge(SEES)).toEqual([{ program_id: programId, name: "مجموعة المسابقة", image_path: null, clicked: false }]);
    // مشاركة غيره: مرفوضة.
    expect(await codeOf(asUser(JOINS, () => db.query(`select * from public.fn_group_nudge($1)`, [pa[SEES]])))).toBe("23514");
    expect(await codeOf(asUser(JOINS, () => db.query(`select public.fn_group_click($1)`, [pa[SEES]])))).toBe("23514");
  });

  it("**لا قراءة مباشرة للإجابات** — بالدوال وحدها", async () => {
    const rows = await asUser(SEES, async () => (await db.query(`select * from public.group_link_responses`)).rows);
    expect(rows).toEqual([]);
  });

  it("«نعم» و«لا» لا تُقبلان قبل الضغط", async () => {
    expect(await codeOf(answer(SEES, "yes"))).toBe("23514");
    expect(await codeOf(answer(SEES, "no"))).toBe("23514");
    expect(await codeOf(answer(SEES, "maybe"))).toBe("22023");
  });

  it("**الضغطة تُرصد وتُعيد الرابط**، فتسأل البطاقة «هل دخلت؟»", async () => {
    expect(await click(CLICKS)).toBe(LINK);
    expect(await click(CLICKS)).toBe(LINK);
    const { rows } = await db.query(`select click_count, first_clicked_at is not null as clicked from public.group_link_responses where participant_id = $1`, [
      pa[CLICKS],
    ]);
    expect(rows).toEqual([{ click_count: 2, clicked: true }]);
    expect((await nudge(CLICKS))[0]?.clicked).toBe(true);
  });

  it("**«لا، بعدين» تُخفيها ثلاثة أيام** ثم تعود بالسؤال", async () => {
    await nudge(DECLINES);
    await click(DECLINES);
    await answer(DECLINES, "no");
    expect(await nudge(DECLINES)).toEqual([]);
    const { rows } = await db.query<{ days: number }>(
      `select round(extract(epoch from remind_after - answered_at) / 86400)::int as days from public.group_link_responses where participant_id = $1`,
      [pa[DECLINES]],
    );
    expect(rows[0]?.days).toBe(3);
    await elapse(DECLINES);
    expect((await nudge(DECLINES))[0]?.clicked).toBe(true);
  });

  it("«إخفاء» قبل الضغط يعيدها بعد ثلاثة أيام، والحال «ظهرت ولم يضغط»", async () => {
    await answer(SEES, "later");
    expect(await nudge(SEES)).toEqual([]);
    await elapse(SEES);
    expect(await nudge(SEES)).toHaveLength(1);
  });

  it("**«نعم، دخلت» تُخفيها نهائياً**", async () => {
    await nudge(JOINS);
    await click(JOINS);
    await answer(JOINS, "yes");
    expect(await nudge(JOINS)).toEqual([]);
    await elapse(JOINS);
    expect(await nudge(JOINS)).toEqual([]);
  });
});

describe("قائمة الفرز", () => {
  it("**كل مشارك في حالٍ واحد من خمسة**، بجواله وآخر فتحه", async () => {
    const rows = await roster(ADMIN);
    const byUser = new Map(rows.map((r) => [r.id, r]));
    expect(rows).toHaveLength(STUDENTS.length);
    expect(byUser.get(pa[JOINS]!)?.state).toBe("joined");
    expect(byUser.get(pa[DECLINES]!)?.state).toBe("declined");
    expect(byUser.get(pa[CLICKS]!)?.state).toBe("clicked");
    expect(byUser.get(pa[SEES]!)?.state).toBe("seen");
    expect(byUser.get(pa[ABSENT]!)?.state).toBe("unseen");
    expect(byUser.get(pa[JOINS]!)?.phone).toMatch(/^\+9665000710/);
    expect(byUser.get(pa[JOINS]!)?.last_active_at).not.toBeNull();
    expect(byUser.get(pa[ABSENT]!)?.last_active_at).toBeNull();
    expect(byUser.get(pa[ABSENT]!)?.done_days).toBe(0);
  });

  it("**لحامل participants.read في البرنامج وحده** — 42501 لغيره", async () => {
    expect(await codeOf(roster(ELSEWHERE))).toBe("42501");
    expect(await codeOf(roster(JOINS))).toBe("42501");
  });

  it("**تفريغ الرابط يُخفي البطاقة، ولا يمسح الإجابات**", async () => {
    await setLink(ADMIN, "", "");
    expect(await nudge(SEES)).toEqual([]);
    expect(await click(SEES)).toBeNull();
    expect((await roster(ADMIN)).find((r) => r.id === pa[JOINS])?.state).toBe("joined");
    const { rows } = await db.query(`select action from public.audit_log where actor_id = $1 and entity_id = $2`, [ADMIN, programId]);
    expect(rows.map((r) => r.action)).toContain("group_link_cleared");
    // وإعادته لا تسأل من قال «نعم».
    await setLink(ADMIN, LINK);
    expect(await nudge(JOINS)).toEqual([]);
  });
});
