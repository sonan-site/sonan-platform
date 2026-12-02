import { parseCsv } from "@/lib/plans/import";

/**
 * ملفٌّ جدولي ← جدول نصوص، في المتصفح بلا رفع. المستوردات الثلاثة تقرأ من هنا:
 * بنك الأسئلة، والخطة، ونصوص الوحدات (`adr/0067`) — فالقراءة قاعدةٌ واحدة.
 *
 * CSV بفاصله المكتشَف وعلامة BOM، وExcel بورقته الأولى. والأسطر الفارغة تسقط.
 * ويرمي إن تعذّرت القراءة، والرسالة للمستدعي.
 */
export async function readTableFile(file: File): Promise<string[][]> {
  let table: string[][];
  if (/\.csv$/i.test(file.name)) {
    table = parseCsv(await file.text());
  } else {
    const { readSheet } = await import("read-excel-file/browser");
    const sheet = await readSheet(file);
    table = sheet.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
  }
  return table.filter((row) => row.some((cell) => cell.trim() !== ""));
}

/** رسالة القراءة المتعذّرة — واحدةٌ للمستوردات كلها. */
export const READ_FILE_ERROR = "تعذّرت قراءة الملف. احفظه بصيغة xlsx أو csv وأعد المحاولة.";
