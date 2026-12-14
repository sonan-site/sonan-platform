import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { createClient } from "@/lib/db/server";
import { authorizeRequest } from "@/lib/permissions/server";
import { programReadiness } from "@/lib/programs/readiness-server";
import { registrationState } from "@/lib/programs/registration";
import { ProgramView, type ProgramDetail } from "./program-view";
import { EligibilityForm } from "./eligibility-form";
import { GroupLinkForm, type GroupLinkValues } from "./group-link-form";
import { groupImageUrl } from "@/lib/group-link/group-link";

/**
 * نظرة عامة على البرنامج — **جاهزيته وحقائقه ودورة حياته**.
 *
 * المسارات والمادة والخطط والصفحة المعلنة لكلٍّ تبويبه (`adr/0029`): كانت
 * الستّة في عمود واحد، فلا يُعرف أين يبدأ العمل ولا أين ينتهي.
 */
export default async function ProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // النطاق هنا **البرنامج نفسه**: دور محصور به يكفي لقراءته وتعديله.
  const authz = await authorizeRequest({
    permission: "programs.read",
    programId: id,
    resourceProgramId: id,
  });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;

  const canWrite = (
    await authorizeRequest({ permission: "programs.write", programId: id, resourceProgramId: id })
  ).ok;

  const db = await createClient();
  const [programResult, ready, groupResult] = await Promise.all([
    db
      .from("programs")
      .select(
        "id, name, slug, summary, contact, status, kind, participant_label, capacity, registration_opens_at, registration_closes_at, passing_percentage, award_percentage, min_age, allowed_gender, require_saudi_phone, require_identity, registration_prefix",
      )
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    programReadiness(id),
    db.from("program_group_links").select("link, name, image_path").eq("program_id", id).is("deleted_at", null).maybeSingle(),
  ]);

  if (programResult.error) return <ErrorState body="تعذّر جلب البرنامج." />;
  if (!programResult.data) notFound();
  if (!ready) return <ErrorState body="تعذّر حساب جاهزية البرنامج." />;
  if (groupResult.error) return <ErrorState body="تعذّر جلب رابط المجموعة." />;
  const g = groupResult.data;
  const group: GroupLinkValues | null = g
    ? {
        link: g.link,
        name: g.name,
        imagePath: g.image_path,
        imageUrl: g.image_path ? groupImageUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", g.image_path) : null,
      }
    : null;

  const p = programResult.data;
  const program: ProgramDetail = {
    id: p.id,
    name: p.name,
    slug: p.slug,
    summary: p.summary,
    contact: p.contact,
    status: p.status,
    participantLabel: p.participant_label,
    capacity: p.capacity,
    opensAt: p.registration_opens_at,
    closesAt: p.registration_closes_at,
    kind: p.kind,
    passingPercentage: p.passing_percentage,
    awardPercentage: p.award_percentage,
    registration: registrationState({
      status: p.status,
      capacity: p.capacity,
      opensAt: p.registration_opens_at,
      closesAt: p.registration_closes_at,
      registeredCount: ready.participants,
    }),
  };

  return (
    <>
      <ProgramView
        readinessItems={ready.items}
        missing={ready.missing}
        program={program}
        canWrite={canWrite}
      />
      {canWrite ? (
        <EligibilityForm
          programId={p.id}
          values={{
            minAge: p.min_age,
            allowedGender: p.allowed_gender,
            requireSaudiPhone: p.require_saudi_phone,
            requireIdentity: p.require_identity,
            registrationPrefix: p.registration_prefix,
          }}
        />
      ) : null}
      {canWrite ? <GroupLinkForm programId={p.id} values={group} /> : null}
    </>
  );
}
