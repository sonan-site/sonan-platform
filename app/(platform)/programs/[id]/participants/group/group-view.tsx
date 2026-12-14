"use client";

import Link from "next/link";
import { DataTable, type Column } from "@/components/shared/data-table";
import type { FilterLink } from "@/components/shared/filter-links";
import { FilterBar, FilterSelect } from "@/components/shared/filter-select";
import { Chip, Chips, Muted, TabHead } from "@/components/shared/steps";
import { formatDateBoth, formatNumber } from "@/lib/format";
import { GROUP_STATE_LABEL, GROUP_STATES, isInactive, isZero, type GroupRosterRow, type GroupState } from "@/lib/group-link/roster";

/** قائمة فرز المجموعة — للمراسلة: الجوال ظاهر (adr/0071 §١٠)، ولا أزرار تواصل. */
export function GroupView({
  programId,
  groupName,
  rows,
  counts,
  total,
  clock,
  stateLinks,
  engagementLinks,
  trackLinks,
  activeFilters,
  exportHref,
}: {
  programId: string;
  groupName: string | null;
  rows: GroupRosterRow[];
  counts: Record<GroupState, number>;
  total: number;
  clock: number;
  stateLinks: FilterLink[];
  engagementLinks: FilterLink[];
  trackLinks: FilterLink[];
  activeFilters: { key: string; label: string }[];
  exportHref: string;
}) {
  const columns: Column<GroupRosterRow>[] = [
    { key: "name", header: "المشارك", primary: true, render: (r) => r.name },
    { key: "phone", header: "الجوال", render: (r) => (r.phone ? <bdi dir="ltr">{r.phone}</bdi> : "—") },
    { key: "track", header: "المسار", render: (r) => r.trackName },
    { key: "state", header: "حاله مع المجموعة", render: (r) => GROUP_STATE_LABEL[r.state] },
    {
      key: "active",
      header: "آخر فتح للمنصة",
      render: (r) =>
        r.lastActiveAt
          ? `${formatDateBoth(r.lastActiveAt)}${isInactive(r, clock) ? " · غير متفاعل" : ""}`
          : isZero(r)
            ? "صفر تفاعل"
            : "لم يفتحها آخر 60 يوماً",
    },
    {
      key: "no",
      header: "رقم التسجيل",
      render: (r) => (r.registrationNo ? <span dir="ltr">{r.registrationNo}</span> : "—"),
    },
  ];

  return (
    <>
      <TabHead
        title={groupName ? `مجموعة ${groupName}` : "مجموعة البرنامج"}
        lede="كل مشارك وحاله مع بطاقة المجموعة. «دخل» إقرارُه «نعم» في المنصة، لا تحقّقٌ من الواتساب. و«غير متفاعل» لم يفتح المنصة آخر 7 أيام، و«صفر تفاعل» لم يفتحها ولم يُتمّ يوماً من خطته."
      />
      <Muted>
        <Link href={`/programs/${programId}/participants`}>→ كل المشاركين</Link>
        {groupName ? null : (
          <>
            {" · "}لا رابط للمجموعة الآن، فلا تظهر البطاقة لأحد. <Link href={`/programs/${programId}`}>اضبطه من نظرة عامة ←</Link>
          </>
        )}
      </Muted>
      <Chips>
        <Chip>المشاركون: {formatNumber(total)}</Chip>
        {GROUP_STATES.map((s) => (
          <Chip key={s}>
            {GROUP_STATE_LABEL[s]}: {formatNumber(counts[s])}
          </Chip>
        ))}
      </Chips>
      <Muted>
        <a href={exportHref} download>
          صدّر القائمة المصفّاة ({formatNumber(rows.length)}) ملفَّ CSV يُفتح في Excel
        </a>
      </Muted>
      <DataTable
        controls={
          <FilterBar>
            <FilterSelect label="الحال" param="state" links={stateLinks} />
            <FilterSelect label="التفاعل" param="engagement" links={engagementLinks} />
            <FilterSelect label="المسار" param="track" links={trackLinks} />
          </FilterBar>
        }
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        total={rows.length}
        page={1}
        pageSize={5000}
        filters={activeFilters}
        searchPlaceholder="ابحث بالاسم أو الجوال أو رقم التسجيل…"
        empty={{ title: "لا أحد هنا", body: "لا مشارك يطابق هذه التصفية." }}
      />
    </>
  );
}
