import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { ExamRunner } from "./exam-runner";
import { TrialRunner } from "./trial-runner";
import styles from "./exam.module.css";

/**
 * الاختبار عن بعد للمشارك (`adr/0048` · `adr/0070`) والتجريبي (`adr/0073`): التعليمات ثم الورقة. والبوّابة
 * والمحاولات من `fn_my_exams` — المصدر نفسه الذي يرفض به البدء.
 */
export default async function ExamPage({ params }: { params: Promise<{ participantId: string; examId: string }> }) {
  const { participantId, examId } = await params;

  const session = await getSession();
  if (session.status !== "active") {
    return <ErrorState title="غير مصرَّح" body="سجّل الدخول لتدخل اختبارك." />;
  }

  const db = await createClient();
  const { data, error } = await db.rpc("fn_my_exams", { p_participant_id: participantId });
  if (error) return <ErrorState body="تعذّر جلب الاختبار." />;
  const exam = (data ?? []).find((e) => e.exam_id === examId);
  if (!exam) notFound();
  // معايير التحكيم بلا قيمها لصفحة المختبِر قبل البدء (adr/0076). وتعذّرها لا يمنع الاختبار: الورقة تحملها.
  const criteria =
    exam.exam_type === "trial" ? ((await db.rpc("fn_exam_criteria", { p_exam_id: examId })).data ?? []) : [];

  return (
    <div className={styles.shell}>
      <p className={styles.back}>
        <Link href={`/journey/${participantId}`}>رحلتي</Link>
      </p>
      {exam.exam_type === "trial" ? (
        <TrialRunner
          examId={examId}
          name={exam.name}
          questionCount={exam.question_count}
          maxAttempts={exam.max_attempts}
          attempts={exam.attempts}
          closesAt={exam.closes_at}
          openAttemptId={exam.open_attempt_id}
          blockers={exam.blockers ?? []}
          criteria={criteria.map((c) => ({ id: c.id, label: c.label, description: c.description }))}
        />
      ) : (
      <ExamRunner
        examId={examId}
        name={exam.name}
        questionCount={exam.question_count}
        secondsPerQuestion={exam.seconds_per_question}
        maxAttempts={exam.max_attempts}
        attempts={exam.attempts}
        passPercentage={Number(exam.pass_percentage)}
        bestPercent={exam.best_percent === null ? null : Number(exam.best_percent)}
        passed={exam.passed}
        openAttemptId={exam.open_attempt_id}
        blockers={exam.blockers ?? []}
      />
      )}
    </div>
  );
}
