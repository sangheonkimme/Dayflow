"use client";
import { Suspense, lazy, useState, type ReactNode } from "react";

import styles from "@/screens/mobile/mobile.module.css";
import { useAuth } from "@/data/auth";
import { useTransactions } from "@/data/transactions";
import { toLocalYmd } from "@/lib/date";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/ui";

import { MobileHome } from "@/screens/mobile/tabs/Home";
import { MobileLedger } from "@/screens/mobile/tabs/Ledger";
import { MobileCalendar } from "@/screens/mobile/tabs/Calendar";
import { MobileMemo } from "@/screens/mobile/tabs/Memo";
import { MobileMenu } from "@/screens/mobile/tabs/Menu";
import type { MobileTab } from "@/screens/mobile/navigation";
import { useMobileNavigation } from "@/screens/mobile/useMobileNavigation";

import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import { ToastHost } from "@/screens/mobile/shared/Toast";
import {
  BUDGET_HEADLINE,
  useMonthBudget,
} from "@/screens/mobile/shared/budget";
import { SubscriptionsScreen } from "@/screens/mobile/screens/Subscriptions";
import { ProfileScreen } from "@/screens/mobile/screens/Profile";
import { ThemeScreen } from "@/screens/mobile/screens/Theme";
import { MemoDetailScreen } from "@/screens/mobile/screens/MemoDetail";
import { MobileSheets, useMobileSheets } from "@/screens/mobile/sheets/MobileSheets";
import type { SearchPick } from "@/screens/mobile/sheets/SearchSheet";

// 계산기는 메뉴에서 들어갈 때만 내려받는다.
const SalaryCalcPage = lazy(() =>
  import("@/screens/salary/SalaryCalcPage").then((m) => ({ default: m.SalaryCalcPage })),
);
const LoanCalcPage = lazy(() =>
  import("@/screens/loan/LoanSearch").then((m) => ({ default: m.LoanCalcPage })),
);

// ============================================================
// Dayflow Mobile 셸 — 탭: 홈 / 거래 / ＋ / 캘린더 / 메모 (명세 §5.6)
// 메뉴(구독·알림·프로필·테마·도구)는 상단 오른쪽 프로필 버튼으로 연다.
// ============================================================

const TAB_ITEMS: Record<MobileTab, { label: string; icon: string }> = {
  home: { label: "홈", icon: "home" },
  ledger: { label: "거래", icon: "receipt" },
  calendar: { label: "캘린더", icon: "cal" },
  memo: { label: "메모", icon: "note" },
};

const TABS_BEFORE_ADD: readonly MobileTab[] = ["home", "ledger"];
const TABS_AFTER_ADD: readonly MobileTab[] = ["calendar", "memo"];

const todayLabel = () =>
  new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });

const MobileApp = ({ initialTab = "home" }: { initialTab?: MobileTab }) => {
  const { tab, stackTop, memoId, memoDetailsOpen, navigate, popStack, openMemo, closeMemo, openNewMemo } =
    useMobileNavigation(initialTab);
  const sheets = useMobileSheets();
  const { user } = useAuth();
  const userName = user?.displayName || user?.email?.split("@")[0] || "";
  const avatarChar = (userName[0] ?? "나").toUpperCase();
  const { all: txnsAll } = useTransactions();
  const budget = useMonthBudget(txnsAll);

  // 캘린더 탭에서 고른 날 — ＋ 버튼의 "일정 추가" 날짜로도 쓴다.
  const [calDate, setCalDate] = useState(() => toLocalYmd(new Date()));

  // FAB(＋) — 보고 있는 화면에 맞는 추가 시트.
  const fabAction: { label: string; run: () => void } =
    !stackTop && tab === "calendar"
      ? { label: "일정 추가", run: () => sheets.openEvent(undefined, calDate) }
      : stackTop === "subs"
        ? { label: "구독 추가", run: () => sheets.subscription.show(undefined) }
        : { label: "거래 기록하기", run: () => sheets.addTxn.show("out") };

  // 검색 결과 → 그 항목의 편집 시트/화면으로.
  const onSearchPick = (pick: SearchPick) => {
    sheets.search.hide();
    switch (pick.kind) {
      case "txn":
        sheets.txnDetail.show(pick.txn);
        break;
      case "event":
        setCalDate(pick.event.date);
        sheets.openEvent(pick.event);
        break;
      case "sub":
        sheets.subscription.show(pick.sub);
        break;
      case "memo":
        openMemo(pick.memo);
        break;
      case "sticky":
        sheets.sticky.show(pick.note);
        break;
      case "todo":
        navigate("home");
        break;
      case "route":
        navigate(pick.route);
        break;
    }
  };

  let page: ReactNode;
  if (stackTop === "subs") {
    page = (
      <SubscriptionsScreen
        onBack={popStack}
        onAdd={() => sheets.subscription.show(undefined)}
        onEdit={sheets.subscription.show}
      />
    );
  } else if (stackTop === "profile") {
    page = (
      <ProfileScreen
        onBack={popStack}
        onUpgrade={sheets.upgrade.show}
        onEditProfile={sheets.editProfile.show}
        onChangePassword={sheets.password.show}
      />
    );
  } else if (stackTop === "theme") {
    page = <ThemeScreen onBack={popStack} />;
  } else if (stackTop === "salary" || stackTop === "loan") {
    // 계산기는 PC 화면을 그대로 쓴다(자체 제목·반응형 배치를 갖고 있다).
    page = (
      <>
        <SubHeader title="도구" onBack={popStack} />
        <div className={styles.dfmToolPage}>
          <Suspense fallback={null}>
            {stackTop === "salary" ? <SalaryCalcPage /> : <LoanCalcPage />}
          </Suspense>
        </div>
      </>
    );
  } else if (stackTop === "menu") {
    page = (
      <>
        <SubHeader title="내 메뉴" onBack={popStack} />
        <MobileMenu
          onNavigate={navigate}
          onProfile={() => navigate("profile")}
        />
      </>
    );
  } else if (tab === "home") {
    page = (
      <MobileHome
        budget={budget}
        onNavigate={navigate}
        onOpenTxn={sheets.txnDetail.show}
        onOpenEvent={sheets.openEvent}
        onOpenSub={sheets.subscription.show}
        onAddTxn={sheets.addTxn.show}
      />
    );
  } else if (tab === "ledger") {
    page = (
      <MobileLedger budget={budget} onOpenTxn={sheets.txnDetail.show} onAddTxn={sheets.addTxn.show} />
    );
  } else if (tab === "calendar") {
    page = (
      <MobileCalendar
        date={calDate}
        onDateChange={setCalDate}
        onAddEvent={(date) => sheets.openEvent(undefined, date)}
        onEditEvent={sheets.openEvent}
      />
    );
  } else {
    page = (
      <MobileMemo
        onOpenMemo={openMemo}
        onNewMemo={openNewMemo}
        onOpenSticky={sheets.sticky.show}
      />
    );
  }

  const headline = BUDGET_HEADLINE[budget.tone];
  const title =
    tab === "home"
      ? userName
        ? `${userName}님, ${headline}`
        : headline
      : TAB_ITEMS[tab].label;
  const viewKey = stackTop ? `stack-${stackTop}` : `tab-${tab}`;

  return (
    <div className={styles.dfm}>
      {!stackTop && (
        <header className={styles.dfmTop} inert={memoDetailsOpen}>
          <div className={styles.dfmTitleBlock}>
            <p className={styles.dfmDate}>{todayLabel()}</p>
            <h1 className={styles.dfmTitle}>{title}</h1>
          </div>
          <div className={styles.dfmTopActions}>
            <IconButton aria-label="검색" onClick={sheets.search.show}>
              <Icon name="search" />
            </IconButton>
            <button
              type="button"
              className={styles.dfmAvatarBtn}
              onClick={() => navigate("menu")}
              aria-label="내 메뉴 (구독·프로필·테마·도구)"
            >
              <span aria-hidden="true">{avatarChar}</span>
            </button>
          </div>
        </header>
      )}

      <main
        key={viewKey}
        className={`${styles.dfmBody} ${stackTop ? styles.dfmBodyStack : ""}`}
        inert={memoDetailsOpen}
      >
        {page}
      </main>

      <div className={styles.dfmBottom}>
        <nav className={styles.dfmTabbar} aria-label="탭" inert={memoDetailsOpen}>
          {TABS_BEFORE_ADD.map((item) => (
            <TabButton
              key={item}
              tab={item}
              active={!stackTop && tab === item}
              onSelect={navigate}
            />
          ))}
          <div className={styles.dfmFabCell}>
            <button
              type="button"
              className={styles.dfmFab}
              onClick={fabAction.run}
              aria-label={fabAction.label}
            >
              <Icon name="plus" size={24} />
            </button>
          </div>
          {TABS_AFTER_ADD.map((item) => (
            <TabButton
              key={item}
              tab={item}
              active={!stackTop && tab === item}
              onSelect={navigate}
            />
          ))}
        </nav>
        <ToastHost />
      </div>

      <MobileSheets sheets={sheets} onSearchPick={onSearchPick} onSavedEventDate={setCalDate} />

      {memoDetailsOpen && (
        <MemoDetailScreen
          key={memoId ? `memo-${memoId}` : "new"}
          memoId={memoId}
          onClose={closeMemo}
        />
      )}
    </div>
  );
};

const TabButton = ({
  tab,
  active,
  onSelect,
}: {
  tab: MobileTab;
  active: boolean;
  onSelect: (t: MobileTab) => void;
}) => (
  <button
    type="button"
    className={`${styles.dfmTab} ${active ? styles.active : ""}`}
    onClick={() => onSelect(tab)}
    aria-current={active ? "page" : undefined}
  >
    <Icon name={TAB_ITEMS[tab].icon} size={22} />
    <span className={styles.label}>{TAB_ITEMS[tab].label}</span>
  </button>
);

export { MobileApp };
