"use client";

import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarCheck,
  ChartColumn,
  Mic,
  ChartNoAxesColumn,
  CalendarDays,
  Gavel,
  MessageSquare,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageCircleQuestionMark,
  ScrollText,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AskTrigger } from "@/app/(public)/components/ask/ask-trigger";
import type { AskSetup } from "@/lib/ask/ask-server";
import { ActionNotice } from "./action-notice";
import { ThemeToggle } from "./theme-toggle";
import { useStoredState } from "./use-stored-state";
import {
  listNavigation,
  splitForBottomBar,
  type IconName,
  type NavItem,
} from "@/config/navigation";
import styles from "./app-layout.module.css";

/**
 * التخطيط الجامع **الواحد** (`platform.md §١١.٣`).
 * لا تخطيط موضعي في أي صفحة — و`guard-structure` يفشل عند وجوده.
 *
 * انكسار واحد `1024px`:
 *   فوقه — شريط جانبي جهة البداية، حالته محفوظة، ورأس ثابت.
 *   دونه — شريط سفلي يختفي نزولاً ويظهر صعوداً، والجانبي طبقة منزلقة.
 *
 * **وضع الطالب مختصَر** (ملاحظات الجوال ب٢·ب٣ · `docs/UI-UX.md` س-٣ و س-٩): وجهته واحدة
 * («رحلتي»)، فلا شريط جانبي ولا سفلي ولا زرّ قائمة؛ ورأسه الشعار والمظهر و«حسابي» (ومفتاح الإدارة
 * لمن له الوضعان) والمظهر — والخروج في «حسابي» (`adr/0049`). والشرط الوضعُ وحده: الموقوف بلا وضع
 * يبقى بإطاره الكامل فلا يفقد الخروج.
 */

const ICONS: Record<IconName, LucideIcon> = {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Settings,
  ScrollText,
  BookOpen,
  CalendarDays,
  UserRound,
  Gavel,
  MessageSquare,
  Bell,
  ChartColumn,
  Mic,
};

const ICON_SIZE = 20;

/**
 * تبويبات الطالب داخل مشاركةٍ واحدة — المعرّف من المسار، فلا يحتاج التخطيط أن يعرف
 * مشاركاته. **بنمطٍ محدّد:** شاشة اليوم وصفحاتها الشقيقة وحدها — لا الاختبار الموقوت
 * (`/exam/*`) فتنقله ضغطةٌ خاطئة أثناء محاولته (المراجعة ح٣).
 */
/** صفحات الطالب خارج رحلته التي يحمل رأسها الرجوعَ إليها بدل الشعار (ملاحظات الجوال ٢ · ٣). */
const STUDENT_BACK_PAGES: ReadonlySet<string> = new Set(["/account", "/voices", "/notifications"]);

const JOURNEY_PATH = /^\/journey\/([0-9a-f-]{36})(?:\/(plan|progress))?\/?$/;

export function journeyTabs(pathname: string): { href: string; label: string; icon: LucideIcon; current: boolean }[] | null {
  const match = JOURNEY_PATH.exec(pathname);
  if (!match) return null;
  const base = `/journey/${match[1]}`;
  const page = match[2] ?? "";
  return [
    { href: base, label: "اليوم", icon: CalendarCheck, current: page === "" },
    { href: `${base}/plan`, label: "الخطة", icon: ListChecks, current: page === "plan" },
    { href: `${base}/progress`, label: "إنجازي", icon: ChartNoAxesColumn, current: page === "progress" },
  ];
}
const COLLAPSE_KEY = "sonan.sidebar.collapsed";
const SCROLL_THRESHOLD = 8;

export function AppLayout({
  items,
  brand = "منصة سنن",
  crumb,
  onSignOut,
  onSwitchMode,
  mode,
  skin,
  voicesUnseen = 0,
  notificationsUnseen = false,
  ask,
  askWidget,
  children,
}: {
  /** مرشَّحة بصلاحيات المستخدم قبل الوصول هنا — المحجوب **يُخفى لا يُعطَّل**. */
  items: NavItem[];
  brand?: string;
  crumb?: string;
  /** إجراء خادم — يُمرَّر من التخطيط لا يُستدعى هنا. */
  onSignOut?: () => Promise<void>;
  /** ينتقل بالجلسة إلى الوضع الآخر — يُمرَّر لمن يجمع الصفتين وحده (`adr/0032`). */
  onSwitchMode?: () => Promise<void>;
  /** وضع الجلسة القائم، لتسمية المفتاح بما ينتقل إليه. */
  mode?: "staff" | "participant";
  /** إطار الطالب بلون الحملة (ملحق `adr/0045`) — لمن يشارك في برنامجها، في وضع الطالب وحده. */
  skin?: "campaign-tint" | null;
  /** ردودٌ في «صوتك» لم يقرأها الطالب — نقطةٌ على زرّه (adr/0054). */
  voicesUnseen?: number;
  /** في «تنبيهاتي» ما لم يُقرأ — نقطةٌ على الجرس، بلا عدد (adr/0055). */
  notificationsUnseen?: boolean;
  /** مساعد المسابقة (adr/0057) لطالبها، في وضع الطالب وحده: أيقونةٌ في الرأس دون 1024px وزرٌّ عائم فوقه. */
  ask?: AskSetup | null | undefined;
  /** نافذته — تُبنى في التخطيط (الخادم)، فلا يحمل الإطار أفعال الخادم. */
  askWidget?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // حالة الطيّ محفوظة (§١١.٣) — تُقرأ من مصدر خارجي بلا تأثير ولا ومضة.
  const [collapsedValue, setCollapsedValue] = useStoredState<"0" | "1">(COLLAPSE_KEY, "0");
  const collapsed = collapsedValue === "1";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const [barHidden, setBarHidden] = useState(false);

  // التنقّل يُغلق الطبقة المنزلقة — أثناء التصيير لا في تأثير.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawerOpen(false);
  }

  // الشريط السفلي يختفي نزولاً ويظهر صعوداً وعند القمة (§١١.٣)
  useEffect(() => {
    // الإطار المختصَر بلا شريطٍ سفلي — فلا يُصغى للتمرير.
    if (mode === "participant") return;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) > SCROLL_THRESHOLD) {
        setBarHidden(y > last && y > 0);
        last = y;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mode]);

  const toggleCollapse = () => setCollapsedValue(collapsed ? "0" : "1");

  // «حسابي» في الرأس وحده — فلا يُعاد في القائمة ولا في الشريط السفلي.
  const listed = listNavigation(items);
  const { tabs, more } = splitForBottomBar(listed);
  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  if (mode === "participant") {
    const studentTabs = journeyTabs(pathname);
    // لا في الاختبار الموقوت: ضغطةٌ خاطئة تُخرجه من محاولته (مراجعة البناء ١٥).
    const inExam = /\/exam\//.test(pathname);
    return (
      <div className={`${styles.shell} ${styles.shellBare} ${studentTabs ? styles.shellTabs : ""}`} data-skin={skin ?? undefined}>
        <div className={`${styles.main} ${styles.mainBare}`}>
          <header className={`${styles.header} ${ask && !inExam ? styles.headerCrowded : ""}`}>
            {/* قائمةٌ صريحة لا «كل ما خارج رحلته» — فلا يظهر الرجوع في الاختبار الموقوت (مراجعة الخطة ١). */}
            {!STUDENT_BACK_PAGES.has(pathname) ? (
              skin === "campaign-tint" ? (
                // طالب المسابقة (قرار الراعي ٢٧ أكتوبر): رمز سنن واسم المسابقة كواجهتها، والنقر يعيده إليها —
                // فلا يظنّ أنه انتقل إلى موقعٍ آخر. ويزول بإطفاء مفتاح الحملة كالجلد كله.
                <Link href="/" className={styles.headerBrand} aria-label="مسابقة سنن">
                  {/* eslint-disable-next-line @next/next/no-img-element -- شعارٌ ثابت في public */}
                  <img src="/brand/sunan-mark.png" alt="" className={styles.headerMark} />
                  <span className={styles.headerBrandText}>مسابقة سنن</span>
                </Link>
              ) : (
                <Link href="/journey" className={styles.headerBrand}>
                  <BookOpen size={ICON_SIZE} aria-hidden />
                  {brand}
                </Link>
              )
            ) : (
              // خارج رحلته («حسابي» مثلاً): الرأس يحمل الرجوع إليها — لا رابطٌ نصّيٌّ فوق العنوان
              // (ملاحظات الجوال ٢ · ٣).
              <Link href="/journey" className={styles.headerBack}>
                <ArrowRight size={ICON_SIZE} aria-hidden />
                رحلتي
              </Link>
            )}
            {studentTabs ? (
              // عائمٌ دون 1024px، وتبويباتٌ في الرأس فوقه (`adr/0049` · `adr/0050`).
              <nav className={styles.studentTabs} aria-label="رحلتي">
                {studentTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      aria-current={tab.current ? "page" : undefined}
                      className={styles.studentTab}
                    >
                      <Icon size={ICON_SIZE} aria-hidden />
                      {tab.label}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
            <div className={styles.headerEnd}>
              {onSwitchMode ? (
                <form action={onSwitchMode}>
                  <button type="submit" className={`${styles.switchMode} ${styles.switchModeBare}`}>
                    الإدارة
                  </button>
                </form>
              ) : null}
              {/* لا في الاختبار الموقوت: ضغطةٌ خاطئة تُخرجه من محاولته (مراجعة البناء ١٥). */}
              {!inExam ? (
              <Link
                href={`/voices?from=${encodeURIComponent(pathname)}`}
                className={`${styles.iconButton} ${styles.dotButton}`}
                aria-label={voicesUnseen > 0 ? "صوتك — وصلك رد" : "صوتك"}
                title="صوتك"
              >
                <MessageSquare size={ICON_SIZE} aria-hidden />
                {voicesUnseen > 0 ? <span className={styles.dot} aria-hidden /> : null}
              </Link>
              ) : null}
              {/* «تنبيهاتي» (adr/0055) — ويغيب في الاختبار الموقوت كـ«صوتك» (مراجعة الخطة م٦). */}
              {!/\/exam\//.test(pathname) ? (
              <Link
                href="/notifications"
                className={`${styles.iconButton} ${styles.dotButton}`}
                aria-label={notificationsUnseen ? "تنبيهاتي — جديد" : "تنبيهاتي"}
                title="تنبيهاتي"
              >
                <Bell size={ICON_SIZE} aria-hidden />
                {notificationsUnseen ? <span className={styles.dot} aria-hidden /> : null}
              </Link>
              ) : null}
              {ask && !inExam ? (
                <AskTrigger slug={ask.slug} className={`${styles.iconButton} ${styles.askButton}`} label="اسألني — مساعد المسابقة">
                  <MessageCircleQuestionMark size={ICON_SIZE} aria-hidden />
                </AskTrigger>
              ) : null}
              <ThemeToggle className={styles.iconButton} />
              <Link href="/account" className={styles.iconButton} aria-label="حسابي" title="حسابي">
                <UserRound size={ICON_SIZE} aria-hidden />
              </Link>
            </div>
          </header>
          <main className={`${styles.content} ${styles.contentBare}`}>{children}</main>
          <ActionNotice />
          {ask && !inExam ? askWidget : null}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <aside
        className={[
          styles.sidebar,
          collapsed ? styles.collapsed : "",
          drawerOpen ? styles.drawerOpen : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className={styles.brand}>
          <BookOpen size={ICON_SIZE} aria-hidden />
          <span className={styles.brandName}>{brand}</span>
        </div>
        <ul className={styles.navList}>
          {listed.map((item) => {
            const Icon = ICONS[item.icon];
            const current = isCurrent(item.href);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? item.title : undefined}
                  className={`${styles.navLink} ${current ? styles.navCurrent : ""}`}
                >
                  <Icon size={ICON_SIZE} aria-hidden />
                  <span className={styles.navLabel}>{item.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className={styles.sidebarFoot}>
          <ThemeToggle className={styles.iconButton} />
        </div>
      </aside>

      {drawerOpen ? (
        <button
          type="button"
          className={styles.scrim}
          aria-label="إغلاق القائمة"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      <div className={`${styles.main} ${collapsed ? styles.mainCollapsed : ""}`}>
        <header className={styles.header}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={collapsed ? "توسيع القائمة" : "طيّ القائمة"}
            aria-expanded={!collapsed}
            onClick={() => {
              if (window.matchMedia("(max-width: 1023px)").matches) {
                setDrawerOpen((v) => !v);
              } else {
                toggleCollapse();
              }
            }}
          >
            <Menu size={ICON_SIZE} aria-hidden />
          </button>
          {crumb ? <span className={styles.crumb}>{crumb}</span> : null}
          <div className={styles.headerEnd}>
            {onSwitchMode ? (
              <form action={onSwitchMode}>
                <button type="submit" className={styles.switchMode}>
                  {mode === "staff" ? "انتقل إلى تجربتي كمشارك" : "انتقل إلى الإدارة"}
                </button>
              </form>
            ) : null}
            <Link href="/account" className={styles.iconButton} aria-label="حسابي" title="حسابي">
              <UserRound size={ICON_SIZE} aria-hidden />
            </Link>
            {onSignOut ? (
              <form action={onSignOut}>
                <button type="submit" className={styles.iconButton} aria-label="تسجيل الخروج">
                  <LogOut size={ICON_SIZE} aria-hidden />
                </button>
              </form>
            ) : null}
          </div>
        </header>

        <main className={styles.content}>{children}</main>
        <ActionNotice />
      </div>

      <nav
        className={`${styles.bottomBar} ${barHidden ? styles.bottomHidden : ""}`}
        aria-label="التنقّل السريع"
      >
        {tabs.map((item) => {
          const Icon = ICONS[item.icon];
          const current = isCurrent(item.href);
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`${styles.tab} ${current ? styles.tabCurrent : ""}`}
            >
              <Icon size={ICON_SIZE} aria-hidden />
              {item.title}
            </Link>
          );
        })}
        {more.length > 0 ? (
          <button
            type="button"
            className={styles.tab}
            onClick={() => setDrawerOpen(true)}
            aria-label="المزيد من الأقسام"
          >
            <Menu size={ICON_SIZE} aria-hidden />
            المزيد
          </button>
        ) : null}
      </nav>
    </div>
  );
}

