"use client";
import { useEffect, useState, type ReactNode } from "react";

import styles from "@/screens/mobile/mobile.module.css";
import { useAuth } from "@/data/auth";
import { useTransactions } from "@/data/transactions";
import type { MemoDoc } from "@/types";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/ui";

import { MobileHome } from "@/screens/mobile/tabs/Home";
import { MobileLedger } from "@/screens/mobile/tabs/Ledger";
import { MobileCalendar } from "@/screens/mobile/tabs/Calendar";
import { MobileMemo } from "@/screens/mobile/tabs/Memo";
import { MobileMenu } from "@/screens/mobile/tabs/Menu";

import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import { setOpenTxnRef } from "@/screens/mobile/shared/TxnDetailBridge";
import {
  BUDGET_HEADLINE,
  useMonthBudget,
} from "@/screens/mobile/shared/budget";
import { SubscriptionsScreen } from "@/screens/mobile/screens/Subscriptions";
import { NotificationsScreen } from "@/screens/mobile/screens/Notifications";
import { ProfileScreen } from "@/screens/mobile/screens/Profile";
import { ThemeScreen } from "@/screens/mobile/screens/Theme";
import { MemoDetailScreen } from "@/screens/mobile/screens/MemoDetail";
import { useSheetPresence } from "@/screens/mobile/sheets/useSheet";
import { ReceiptSheet } from "@/screens/mobile/sheets/ReceiptSheet";
import { TimerSettingsSheet } from "@/screens/mobile/sheets/TimerSettingsSheet";
import { AddTxnSheet } from "@/screens/mobile/sheets/AddTxnSheet";
import { AddEventSheet } from "@/screens/mobile/sheets/AddEventSheet";
import { AddSubSheet } from "@/screens/mobile/sheets/AddSubSheet";
import { SearchSheet } from "@/screens/mobile/sheets/SearchSheet";
import { UpgradeSheet } from "@/screens/mobile/sheets/UpgradeSheet";

// ============================================================
// Dayflow Mobile 셸 — 탭: 홈 / 거래 / ＋ / 캘린더 / 메모 (명세 §5.6)
// 메뉴(구독·알림·프로필·테마·도구)는 상단 오른쪽 프로필 버튼으로 연다.
// ============================================================

type MobileTab = "home" | "ledger" | "calendar" | "memo";
/** 프로필 버튼으로 들어가는 스택 화면. "menu" 가 스택의 뿌리. */
type StackRoute = "menu" | "subs" | "notif" | "profile" | "theme";
type MobileRoute = MobileTab | StackRoute;

const TABS: readonly MobileTab[] = ["home", "ledger", "calendar", "memo"];
const isTab = (r: string): r is MobileTab =>
  (TABS as readonly string[]).includes(r);

/**
 * 시트는 열릴 때만 마운트한다(닫힌 시트로 Tab 포커스가 새던 문제 A3).
 * children 에는 진입/퇴장 트랜지션용 shown 이 넘어가며, 시트의 open prop 에 그대로 쓴다.
 */
const SheetSlot = ({
  open,
  children,
}: {
  open: boolean;
  children: (shown: boolean) => ReactNode;
}) => {
  const { mounted, shown } = useSheetPresence(open);
  return mounted ? <>{children(shown)}</> : null;
};

const TAB_ITEMS: { key: MobileTab; label: string; icon: string }[] = [
  { key: "home", label: "홈", icon: "home" },
  { key: "ledger", label: "거래", icon: "receipt" },
  { key: "calendar", label: "캘린더", icon: "cal" },
  { key: "memo", label: "메모", icon: "note" },
];

const TAB_TITLE: Record<Exclude<MobileTab, "home">, string> = {
  ledger: "거래",
  calendar: "캘린더",
  memo: "메모",
};

const todayLabel = () =>
  new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });

const MobileApp = ({ initialTab = "home" }: { initialTab?: MobileTab }) => {
  const { user } = useAuth();
  const userName = user?.displayName ?? user?.email?.split("@")[0] ?? "나비";
  const avatarChar = (userName[0] ?? "나").toUpperCase();
  const { all: txnsAll } = useTransactions();
  const budget = useMonthBudget(txnsAll);

  const [tab, setTab] = useState<MobileTab>(initialTab);
  const [stack, setStack] = useState<StackRoute[]>([]);
  const [openTxn, setOpenTxn] = useState<unknown>(null);
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [addEventOpen, setAddEventOpen] = useState(false);
  const [addSubOpen, setAddSubOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [timerSetOpen, setTimerSetOpen] = useState(false);
  const [timerSettings, setTimerSettings] = useState({
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    sets: 4,
    sound: "차임",
    autoStart: false,
    vibrate: true,
  });
  // 메모 편집 화면. MemoDoc = 기존 메모 열기, "new" = 새 메모, null = 닫힘.
  const [memoTarget, setMemoTarget] = useState<MemoDoc | "new" | null>(null);

  useEffect(() => {
    setOpenTxnRef(setOpenTxn);
    return () => setOpenTxnRef(null);
  }, []);

  const stackTop = stack[stack.length - 1];

  const goTab = (t: MobileTab) => {
    setTab(t);
    setStack([]);
  };
  const pushStack = (route: StackRoute) => setStack((s) => [...s, route]);
  const popStack = () => setStack((s) => s.slice(0, -1));

  // 탭 경로는 탭으로, 그 밖(subs/notif/…)은 메뉴 스택 위에 쌓는다.
  const navigate = (route: MobileRoute) => {
    if (isTab(route)) {
      goTab(route);
      return;
    }
    setStack(route === "menu" ? ["menu"] : ["menu", route]);
  };

  // FAB(＋) — 보고 있는 화면에 맞는 추가 시트.
  const fabAction: { label: string; run: () => void } =
    !stackTop && tab === "calendar"
      ? { label: "일정 추가", run: () => setAddEventOpen(true) }
      : stackTop === "subs"
        ? { label: "구독 추가", run: () => setAddSubOpen(true) }
        : { label: "거래 기록하기", run: () => setAddTxnOpen(true) };

  let page: ReactNode;
  if (stackTop === "subs") {
    page = (
      <SubscriptionsScreen onBack={popStack} onAdd={() => setAddSubOpen(true)} />
    );
  } else if (stackTop === "notif") {
    page = <NotificationsScreen onBack={popStack} />;
  } else if (stackTop === "profile") {
    page = (
      <ProfileScreen onBack={popStack} onUpgrade={() => setUpgradeOpen(true)} />
    );
  } else if (stackTop === "theme") {
    page = <ThemeScreen onBack={popStack} />;
  } else if (stackTop === "menu") {
    page = (
      <>
        <SubHeader title="내 메뉴" onBack={popStack} />
        <MobileMenu
          onNavigate={navigate}
          onProfile={() => pushStack("profile")}
        />
      </>
    );
  } else if (tab === "home") {
    page = (
      <MobileHome
        budget={budget}
        onNavigate={navigate}
        onOpenTxn={setOpenTxn}
      />
    );
  } else if (tab === "ledger") {
    page = <MobileLedger budget={budget} />;
  } else if (tab === "calendar") {
    page = <MobileCalendar onAddEvent={() => setAddEventOpen(true)} />;
  } else {
    page = (
      <MobileMemo
        onOpenMemo={(memo) => setMemoTarget(memo)}
        onNewMemo={() => setMemoTarget("new")}
      />
    );
  }

  const title =
    tab === "home"
      ? `${userName}님, ${BUDGET_HEADLINE[budget.tone]}`
      : TAB_TITLE[tab];
  const viewKey = stackTop ? `stack-${stackTop}` : `tab-${tab}`;

  return (
    <div className={styles.dfm}>
      {!stackTop && (
        <header className={styles.dfmTop}>
          <div className={styles.dfmTitleBlock}>
            <p className={styles.dfmDate}>{todayLabel()}</p>
            <h1 className={styles.dfmTitle}>{title}</h1>
          </div>
          <div className={styles.dfmTopActions}>
            <IconButton aria-label="검색" onClick={() => setSearchOpen(true)}>
              <Icon name="search" />
            </IconButton>
            <button
              type="button"
              className={styles.dfmAvatarBtn}
              onClick={() => navigate("menu")}
              aria-label="내 메뉴 (구독·알림·프로필·테마·도구)"
            >
              <span aria-hidden="true">{avatarChar}</span>
            </button>
          </div>
        </header>
      )}

      <main
        key={viewKey}
        className={`${styles.dfmBody} ${stackTop ? styles.dfmBodyStack : ""}`}
      >
        {page}
      </main>

      <nav className={styles.dfmTabbar} aria-label="탭">
        {TAB_ITEMS.slice(0, 2).map((t) => (
          <TabButton
            key={t.key}
            item={t}
            active={!stackTop && tab === t.key}
            onSelect={goTab}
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
        {TAB_ITEMS.slice(2).map((t) => (
          <TabButton
            key={t.key}
            item={t}
            active={!stackTop && tab === t.key}
            onSelect={goTab}
          />
        ))}
      </nav>

      <SheetSlot open={openTxn != null}>
        {(shown) => (
          <ReceiptSheet
            txn={shown ? openTxn : null}
            onClose={() => setOpenTxn(null)}
          />
        )}
      </SheetSlot>
      <SheetSlot open={addTxnOpen}>
        {(shown) => (
          <AddTxnSheet open={shown} onClose={() => setAddTxnOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={addEventOpen}>
        {(shown) => (
          <AddEventSheet open={shown} onClose={() => setAddEventOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={addSubOpen}>
        {(shown) => (
          <AddSubSheet open={shown} onClose={() => setAddSubOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={searchOpen}>
        {(shown) => (
          <SearchSheet
            open={shown}
            onClose={() => setSearchOpen(false)}
            onJump={(target: MobileRoute) => {
              setSearchOpen(false);
              navigate(target);
            }}
          />
        )}
      </SheetSlot>
      <SheetSlot open={upgradeOpen}>
        {(shown) => (
          <UpgradeSheet open={shown} onClose={() => setUpgradeOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={timerSetOpen}>
        {(shown) => (
          <TimerSettingsSheet
            open={shown}
            onClose={() => setTimerSetOpen(false)}
            settings={timerSettings}
            onChange={setTimerSettings}
          />
        )}
      </SheetSlot>

      {memoTarget && (
        <MemoDetailScreen
          key={memoTarget === "new" ? "new" : memoTarget.id}
          target={memoTarget}
          onClose={() => setMemoTarget(null)}
        />
      )}
    </div>
  );
};

const TabButton = ({
  item,
  active,
  onSelect,
}: {
  item: { key: MobileTab; label: string; icon: string };
  active: boolean;
  onSelect: (t: MobileTab) => void;
}) => (
  <button
    type="button"
    className={`${styles.dfmTab} ${active ? styles.active : ""}`}
    onClick={() => onSelect(item.key)}
    aria-current={active ? "page" : undefined}
  >
    <Icon name={item.icon} size={22} />
    <span className={styles.label}>{item.label}</span>
  </button>
);

export { MobileApp };
