import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MODE_COOKIE, resolveMode } from "@/lib/auth/mode";
import { signedInRecently } from "@/lib/auth/recent-sign-in";
import { now } from "@/lib/format";
import { ErrorState } from "@/components/shared/states";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { registrationStates } from "@/lib/programs/registration-server";
import { programHomeHref } from "@/lib/settings/home-featured-server";
import { AccountView, type AvailableProgram, type Participation } from "./account-view";

/**
 * «حسابي» — ما يراه المستخدم عند الدخول بتعريف `CONTEXT.md`: حسابه، والبرامج
 * المتاحة، والبرامج المسجَّل فيها فعلاً.
 */
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; as?: string }>;
}) {
  const session = await getSession();
  if (session.status !== "active") redirect("/sign-in");
  // يُفتح قسمٌ بعينه بعد العودة من إعادة الدخول — بقائمةٍ محدّدة، ولصاحب الطلب نفسه: من اختار
  // في Google حساباً آخر لا يجد القسم مفتوحاً لحسابٍ لم يقصده (مراجعة ب٢ ٢).
  const query = await searchParams;
  const switched = query.section === "password" && query.as !== session.userId;
  const section = query.section === "password" && !switched ? "password" : null;

  const db = await createClient();
  const [{ data: hasPassword, error: hasPasswordError }, { data: claims }] = await Promise.all([
    db.rpc("fn_my_has_password"),
    db.auth.getClaims(),
  ]);
  // لا يُعامَل الفشل «بلا كلمة مرور» — فيرى من له كلمةٌ نموذج إضافةٍ بلا الحالية (مراجعة ب٢ ٤).
  if (hasPasswordError) return <ErrorState body="تعذّر جلب حال حسابك. أعد تحميل الصفحة." />;
  const mode = resolveMode((await cookies()).get(MODE_COOKIE)?.value, session.permissions.size > 0, session.isParticipant);
  const [{ data: auth }, profileResult, participationsResult, programsResult, identityResult] = await Promise.all([
    db.auth.getUser(),
    db
      .from("profiles")
      .select(
        "first_name, father_name, grandfather_name, family_name, gender, birth_date, nationality, phone, phone_secondary, updated_at",
      )
      .eq("user_id", session.userId)
      .maybeSingle(),
    db
      .from("participants")
      .select("id, status, program_id, programs!inner(name, slug), tracks(name)")
      .eq("user_id", session.userId)
      .is("deleted_at", null)
      .order("joined_at", { ascending: false }),
    db
      .from("programs")
      .select("id, name, summary, slug")
      .eq("status", "published")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
    // هويتي (`adr/0047`) — صفّي وحدي بسياسته، ورقمي كاملاً.
    db
      .from("profile_identities")
      .select("national_id, guardian_phone")
      .eq("user_id", session.userId)
      .is("deleted_at", null)
      .maybeSingle(),
  ]);

  if (profileResult.error || !profileResult.data || participationsResult.error) {
    return <ErrorState body="تعذّر جلب حسابك. أعد المحاولة." />;
  }

  const participations: Participation[] = (participationsResult.data ?? []).map((p) => {
    const program = p.programs as unknown as { name: string; slug: string };
    const track = p.tracks as unknown as { name: string } | null;
    return {
      id: p.id,
      programName: program.name,
      trackName: track?.name ?? null,
      status: p.status,
    };
  });

  // المتاحة: منشورةٌ مفتوحٌ تسجيلها، ولم يسجّل فيها.
  const joined = new Set((participationsResult.data ?? []).map((p) => p.program_id));
  const candidates = (programsResult.data ?? []).filter((p) => !joined.has(p.id));
  const states = await registrationStates(db, candidates.map((p) => p.id));
  const available: AvailableProgram[] = await Promise.all(
    candidates
      .filter((p) => states.get(p.id) === "open")
      .map(async (p) => ({ id: p.id, name: p.name, summary: p.summary, href: await programHomeHref(p.slug) })),
  );

  const providers = new Set((auth.user?.identities ?? []).map((i) => i.provider));

  return (
    <AccountView
      email={session.email}
      profile={{
        firstName: profileResult.data.first_name ?? "",
        fatherName: profileResult.data.father_name ?? "",
        grandfatherName: profileResult.data.grandfather_name ?? "",
        familyName: profileResult.data.family_name ?? "",
        gender: profileResult.data.gender ?? "",
        birthDate: profileResult.data.birth_date ?? "",
        nationality: profileResult.data.nationality ?? "",
        phone: profileResult.data.phone,
        phoneSecondary: profileResult.data.phone_secondary,
      }}
      profileSeenAt={profileResult.data.updated_at}
      identity={{
        nationalId: identityResult.data?.national_id ?? null,
        guardianPhone: identityResult.data?.guardian_phone ?? null,
      }}
      hasPassword={hasPassword === true}
      hasGoogle={providers.has("google")}
      recentSignIn={signedInRecently(claims?.claims?.amr, Math.floor(now().getTime() / 1000))}
      mode={mode}
      openSection={section}
      userId={session.userId}
      switchedAccount={switched}
      isStaff={session.permissions.size > 0}
      home={mode === "participant" ? null : { href: "/dashboard", label: "لوحة المتابعة" }}
      participations={participations}
      available={available}
    />
  );
}
