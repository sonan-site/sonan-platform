import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { nowIso } from "@/lib/format";
import { createClient } from "@/lib/db/server";
import { parseTrialStats } from "@/lib/exams/trial";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";
import { TrialView } from "./trial-view";

/** الاختبار التجريبي للإدارة (`adr/0073`): أرقامٌ بلا أسماء، وإعلانه للمشاركين. */
export default async function TrialExamPage({ params }: { params: Promise<{ id: string; examId: string }> }) {
  const { id, examId } = await params;
  if (!z.uuid().safeParse(examId).success) notFound();

  const authz = await authorizeRequest({ permission: "exams.manage", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;

  const db = await createClient();
  const { data: exam } = await db
    .from("exams")
    .select("id, name, exam_type, opens_at, closes_at")
    .eq("id", examId)
    .eq("program_id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!exam || exam.exam_type !== "trial") notFound();

  const { data, error } = await db.rpc("fn_trial_stats", { p_exam_id: examId });
  if (error) return <ErrorState body="تعذّر جلب أرقام الاختبار." />;

  const now = Date.parse(nowIso());
  const windowOpen =
    (!exam.opens_at || Date.parse(exam.opens_at) <= now) && (!exam.closes_at || Date.parse(exam.closes_at) > now);

  return (
    <>
      <p>
        <Link href={`/programs/${id}/exams`}>الاختبارات</Link>
      </p>
      <TrialView programId={id} examId={examId} name={exam.name} stats={parseTrialStats(data)} windowOpen={windowOpen} />
    </>
  );
}
