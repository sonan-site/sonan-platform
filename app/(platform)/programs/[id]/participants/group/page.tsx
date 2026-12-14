import { hrefWith, type FilterLink, type SearchParams } from "@/components/shared/filter-links";
import { ErrorState } from "@/components/shared/states";
import { createClient } from "@/lib/db/server";
import { now } from "@/lib/format";
import { loadGroupRoster, parseGroupFilter } from "@/lib/group-link/load";
import {
  countStates,
  ENGAGEMENT_LABEL,
  ENGAGEMENTS,
  filterRoster,
  GROUP_STATE_LABEL,
  GROUP_STATES,
  type StateFilter,
} from "@/lib/group-link/roster";
import { authorizeRequest } from "@/lib/permissions/server";
import { GroupView } from "./group-view";

const STATE_FILTER_LABEL = (s: StateFilter) =>
  s === "all" ? "كل الحالات" : s === "not_joined" ? "لم يدخل (كل من سوى «دخل»)" : GROUP_STATE_LABEL[s];

/**
 * قائمة فرز المجموعة (adr/0071): كل مشاركٍ بحاله مع بطاقة المجموعة، وجواله وآخر فتحه للمنصة — لمن
 * يراسل الباقين خارجها. التصفية من الرابط (`ق-٢٠`)، والتصدير بالتصفية نفسها.
 */
export default async function GroupRosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;

  const db = await createClient();
  const [all, tracksResult, linkResult] = await Promise.all([
    loadGroupRoster(db, id),
    db.from("tracks").select("id, name").eq("program_id", id).is("deleted_at", null).order("sort_order"),
    db.from("program_group_links").select("name").eq("program_id", id).is("deleted_at", null).maybeSingle(),
  ]);
  if (all === "error" || tracksResult.error) return <ErrorState body="تعذّر جلب قائمة المجموعة." />;

  const clock = now().getTime();
  const filter = parseGroupFilter(sp);
  const rows = filterRoster(all, filter, clock);
  const path = `/programs/${id}/participants/group`;
  const tracks = tracksResult.data ?? [];

  const stateLinks: FilterLink[] = (["all", "not_joined", ...GROUP_STATES] as StateFilter[]).map((s) => ({
    label: STATE_FILTER_LABEL(s),
    href: hrefWith(path, sp, { state: s === "all" ? null : s }),
    current: filter.state === s,
  }));
  const engagementLinks: FilterLink[] = ENGAGEMENTS.map((e) => ({
    label: ENGAGEMENT_LABEL[e],
    href: hrefWith(path, sp, { engagement: e === "all" ? null : e }),
    current: filter.engagement === e,
  }));
  const trackLinks: FilterLink[] = [
    { label: "كل المسارات", href: hrefWith(path, sp, { track: null }), current: filter.trackId === null },
    ...tracks.map((t) => ({ label: t.name, href: hrefWith(path, sp, { track: t.id }), current: filter.trackId === t.id })),
  ];
  const activeFilters = [
    filter.state !== "all" ? { key: "state", label: `الحال: ${STATE_FILTER_LABEL(filter.state)}` } : null,
    filter.engagement !== "all" ? { key: "engagement", label: ENGAGEMENT_LABEL[filter.engagement] } : null,
    filter.trackId ? { key: "track", label: `المسار: ${tracks.find((t) => t.id === filter.trackId)?.name ?? "مسار غير معروف"}` } : null,
  ].filter((f) => f !== null);

  const exportQuery = new URLSearchParams();
  if (filter.state !== "all") exportQuery.set("state", filter.state);
  if (filter.engagement !== "all") exportQuery.set("engagement", filter.engagement);
  if (filter.trackId) exportQuery.set("track", filter.trackId);
  if (filter.q) exportQuery.set("q", filter.q);
  const exportHref = `${path}/export${exportQuery.size ? `?${exportQuery.toString()}` : ""}`;

  return (
    <GroupView
      programId={id}
      groupName={linkResult.data?.name ?? null}
      rows={rows}
      counts={countStates(all)}
      total={all.length}
      clock={clock}
      stateLinks={stateLinks}
      engagementLinks={engagementLinks}
      trackLinks={trackLinks}
      activeFilters={activeFilters}
      exportHref={exportHref}
    />
  );
}
