import styles from "./scope-note.module.css";

/** تنبيه نطاق أسئلة الاختبار (س-٢٧ · adr/0083): بارزٌ في موضعه، فلا يفوت قبل البدء أو الحجز. */
export function ScopeNote({ text }: { text: string }) {
  return (
    <p className={styles.note} role="note">
      {text}
    </p>
  );
}
