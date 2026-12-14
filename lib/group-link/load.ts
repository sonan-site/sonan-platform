import "server-only";
import type { createClient } from "@/lib/db/server";
import { formatRegistrationNo } from "@/lib/programs/registration";
import { isEngagement, isGroupState, isStateFilter, type GroupRosterRow, type RosterFilter } from "./roster";

type Db = Awaited<ReturnType<typeof createClient>>;

/** قائمة الفرز من القاعدة (`fn_group_roster` — تحرس participants.read). */
export async function loadGroupRoster(db: Db, programId: string): Promise<GroupRosterRow[] | "error"> {
  const [roster, program] = await Promise.all([
    db.rpc("fn_group_roster", { p_program_id: programId }),
    db.from("programs").select("registration_prefix").eq("id", programId).is("deleted_at", null).maybeSingle(),
  ]);
  if (roster.error || program.error) return "error";
  const prefix = program.data?.registration_prefix ?? null;
  return (roster.data ?? []).map((r) => ({
    id: r.id,
    name: r.full_name ?? "—",
    phone: r.phone ?? null,
    registrationNo: formatRegistrationNo(prefix, r.registration_no),
    trackId: r.track_id ?? null,
    trackName: r.track_name ?? "بلا مسار",
    state: isGroupState(r.state) ? r.state : "unseen",
    lastActiveAt: r.last_active_at ?? null,
    doneDays: r.done_days ?? 0,
  }));
}

/** التصفية من الرابط — والمجهول يسقط إلى «الكل». */
export function parseGroupFilter(sp: Record<string, string | string[] | undefined>): RosterFilter {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v : undefined;
  };
  const state = one("state");
  const engagement = one("engagement");
  const track = one("track");
  return {
    state: isStateFilter(state) ? state : "all",
    engagement: isEngagement(engagement) ? engagement : "all",
    trackId: track && /^[0-9a-f-]{36}$/.test(track) ? track : null,
    q: (one("q") ?? "").trim().slice(0, 100),
  };
}
