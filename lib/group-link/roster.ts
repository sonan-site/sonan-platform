import { cell, csvPhone } from "@/lib/csv/cell";
import { INACTIVE_DAYS } from "./group-link";

/**
 * قائمة فرز المجموعة (adr/0071): حال كل مشاركٍ مع بطاقة المجموعة، وتفاعله مع المنصة.
 */

export const GROUP_STATES = ["joined", "declined", "clicked", "seen", "unseen"] as const;
export type GroupState = (typeof GROUP_STATES)[number];

export const GROUP_STATE_LABEL: Record<GroupState, string> = {
  joined: "دخل",
  declined: "قال لا",
  clicked: "ضغط ولم يُجب",
  seen: "ظهرت له ولم يضغط",
  unseen: "لم تظهر له",
};

export const isGroupState = (v: unknown): v is GroupState => (GROUP_STATES as readonly unknown[]).includes(v);

export type GroupRosterRow = {
  id: string;
  name: string;
  phone: string | null;
  registrationNo: string | null;
  trackId: string | null;
  trackName: string;
  state: GroupState;
  lastActiveAt: string | null;
  doneDays: number;
};

/** لم يفتح المنصة آخر ٧ أيام. */
export function isInactive(row: Pick<GroupRosterRow, "lastActiveAt">, clock: number): boolean {
  return row.lastActiveAt === null || Date.parse(row.lastActiveAt) < clock - INACTIVE_DAYS * 86_400_000;
}

/** لا فتح في الستين يوماً المحفوظة، ولا يوم مُتمّ قط. */
export function isZero(row: Pick<GroupRosterRow, "lastActiveAt" | "doneDays">): boolean {
  return row.lastActiveAt === null && row.doneDays === 0;
}

export const ENGAGEMENTS = ["all", "inactive", "zero"] as const;
export type Engagement = (typeof ENGAGEMENTS)[number];
export const ENGAGEMENT_LABEL: Record<Engagement, string> = {
  all: "الكل",
  inactive: `غير متفاعل (لم يفتح آخر ${INACTIVE_DAYS} أيام)`,
  zero: "صفر تفاعل",
};
export const isEngagement = (v: unknown): v is Engagement => (ENGAGEMENTS as readonly unknown[]).includes(v);

/** «لم يدخل» = كل حالٍ غير «دخل» — التصفية الأولى التي طلبها الراعي. */
export type StateFilter = GroupState | "all" | "not_joined";
export const isStateFilter = (v: unknown): v is StateFilter => v === "all" || v === "not_joined" || isGroupState(v);

export type RosterFilter = { state: StateFilter; engagement: Engagement; trackId: string | null; q: string };

export function filterRoster(rows: readonly GroupRosterRow[], f: RosterFilter, clock: number): GroupRosterRow[] {
  const q = f.q.trim();
  return rows.filter(
    (r) =>
      (f.state === "all" || (f.state === "not_joined" ? r.state !== "joined" : r.state === f.state)) &&
      (f.engagement === "all" || (f.engagement === "inactive" ? isInactive(r, clock) : isZero(r))) &&
      (f.trackId === null || r.trackId === f.trackId) &&
      (q === "" || [r.name, r.phone ?? "", r.registrationNo ?? ""].some((v) => v.includes(q))),
  );
}

export function countStates(rows: readonly GroupRosterRow[]): Record<GroupState, number> {
  const out = { joined: 0, declined: 0, clicked: 0, seen: 0, unseen: 0 };
  for (const r of rows) out[r.state] += 1;
  return out;
}

/** CSV للمراسلة: BOM ليفتحه Excel عربياً، والجوال مقروءاً بعلامة الاتجاه. */
export function rosterCsv(rows: readonly GroupRosterRow[], clock: number, formatDate: (iso: string) => string): string {
  const head = ["الاسم", "الجوال", "رقم التسجيل", "المسار", "حاله مع المجموعة", "آخر فتح للمنصة", "غير متفاعل", "صفر تفاعل"];
  const lines = rows.map((r) =>
    [
      r.name,
      csvPhone(r.phone),
      r.registrationNo,
      r.trackName,
      GROUP_STATE_LABEL[r.state],
      r.lastActiveAt ? formatDate(r.lastActiveAt) : "",
      isInactive(r, clock) ? "نعم" : "",
      isZero(r) ? "نعم" : "",
    ]
      .map(cell)
      .join(","),
  );
  return "﻿" + [head.map(cell).join(","), ...lines].join("\r\n") + "\r\n";
}
