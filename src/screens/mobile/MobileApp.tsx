"use client";
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import styles from "@/screens/mobile/mobile.module.css";
import { useAuth } from "@/data/auth";
import { useTransactions } from "@/data/transactions";
import { toLocalYmd } from "@/lib/date";
import type {
  CalendarEvent,
  MemoDoc,
  StickyNote,
  Subscription,
  Txn,
  TxnType,
} from "@/types";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/ui";

import { MobileHome } from "@/screens/mobile/tabs/Home";
import { MobileLedger } from "@/screens/mobile/tabs/Ledger";
import { MobileCalendar } from "@/screens/mobile/tabs/Calendar";
import { MobileMemo } from "@/screens/mobile/tabs/Memo";
import { MobileMenu } from "@/screens/mobile/tabs/Menu";
import {
  mobileBackHref,
  mobileLocation,
  mobileMemoHref,
  mobileMemoListHref,
  mobileRouteHref,
  type MobileRoute,
  type MobileTab,
} from "@/screens/mobile/navigation";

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

// 계산기는 메뉴에서 들어갈 때만 내려받는다.
const SalaryCalcPage = lazy(() =>
  import("@/screens/salary/SalaryCalcPage").then((m) => ({ default: m.SalaryCalcPage })),
);
const LoanCalcPage = lazy(() =>
  import("@/screens/loan/LoanSearch").then((m) => ({ default: m.LoanCalcPage })),
);
import { useSheetPresence } from "@/screens/mobile/sheets/useSheet";
import { TxnDetailSheet } from "@/screens/mobile/sheets/TxnDetailSheet";
import { AddTxnSheet } from "@/screens/mobile/sheets/AddTxnSheet";
import { AddEventSheet } from "@/screens/mobile/sheets/AddEventSheet";
import { AddSubSheet } from "@/screens/mobile/sheets/AddSubSheet";
import { StickySheet } from "@/screens/mobile/sheets/StickySheet";
import { SearchSheet, type SearchPick } from "@/screens/mobile/sheets/SearchSheet";
import { UpgradeSheet } from "@/screens/mobile/sheets/UpgradeSheet";
import { EditProfileSheet } from "@/screens/mobile/sheets/EditProfileSheet";
import { ChangePasswordSheet } from "@/screens/mobile/sheets/ChangePasswordSheet";

// ============================================================
// Dayflow Mobile 셸 — 탭: 홈 / 거래 / ＋ / 캘린더 / 메모 (명세 §5.6)
// 메뉴(구독·알림·프로필·테마·도구)는 상단 오른쪽 프로필 버튼으로 연다.
// ============================================================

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

/**
 * 대상이 있는 시트의 상태. 닫혀도 value 를 남겨 퇴장 애니메이션 동안 내용이 비지 않게 하고,
 * 열 때마다 seq 를 올려 시트를 새로 마운트(key)한다 — 이전 입력값이 남지 않는다.
 */
interface SheetTarget<T> {
  open: boolean;
  value: T;
  seq: number;
}

function useSheetTarget<T>(initial: T) {
  const [state, setState] = useState<SheetTarget<T>>({
    open: false,
    value: initial,
    seq: 0,
  });
  const show = useCallback(
    (value: T) => setState((s) => ({ open: true, value, seq: s.seq + 1 })),
    [],
  );
  const hide = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  return [state, show, hide] as const;
}

interface EventSheetTarget {
  editing?: CalendarEvent;
  date?: string;
}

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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { tab, stackTop, memoId } = mobileLocation(pathname, searchParams, initialTab);
  const pendingHref = useRef<string | null>(null);
  const { user } = useAuth();
  const userName = user?.displayName || user?.email?.split("@")[0] || "";
  const avatarChar = (userName[0] ?? "나").toUpperCase();
  const { all: txnsAll } = useTransactions();
  const budget = useMonthBudget(txnsAll);

  // 캘린더 탭에서 고른 날 — ＋ 버튼의 "일정 추가" 날짜로도 쓴다.
  const [calDate, setCalDate] = useState(() => toLocalYmd(new Date()));

  const [addTxn, openAddTxn, closeAddTxn] = useSheetTarget<TxnType>("out");
  const [txnDetail, openTxnDetail, closeTxnDetail] = useSheetTarget<Txn | null>(null);
  const [eventSheet, openEventSheet, closeEventSheet] = useSheetTarget<EventSheetTarget>({});
  const [subSheet, openSubSheet, closeSubSheet] = useSheetTarget<Subscription | undefined>(
    undefined,
  );
  const [stickySheet, openStickySheet, closeStickySheet] = useSheetTarget<
    StickyNote | undefined
  >(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  // 기존 메모는 복사한 링크와 브라우저 뒤로가기에서도 같은 화면을 연다.
  const [newMemoOpen, setNewMemoOpen] = useState(false);
  const memoDetailsOpen = !!memoId || (tab === "memo" && !stackTop && newMemoOpen);

  useEffect(() => {
    if (tab !== "memo" || stackTop || memoId) setNewMemoOpen(false);
  }, [tab, stackTop, memoId]);

  // 앱에서 진입한 화면은 이전 방문으로 돌아간다. 주소를 직접 연 경우엔 상위 화면으로 이동한다.
  useLayoutEffect(() => {
    if (pendingHref.current !== window.location.pathname + window.location.search) return;
    pendingHref.current = null;
    window.history.replaceState({ ...window.history.state, dayflowMobileVisit: true }, "");
  }, [pathname, searchParams]);

  const pushMobileHref = (href: string) => {
    if (href === window.location.pathname + window.location.search) return;
    pendingHref.current = href;
    router.push(href, { scroll: false });
  };

  const navigate = (route: MobileRoute) => {
    if (route === (stackTop ?? tab)) return;
    pushMobileHref(mobileRouteHref(route, tab));
  };

  const popStack = () => {
    if (!stackTop) return;
    if (window.history.state?.dayflowMobileVisit) {
      router.back();
      return;
    }
    router.replace(mobileBackHref(tab, stackTop), { scroll: false });
  };

  const openMemo = (memo: MemoDoc) => pushMobileHref(mobileMemoHref(memo.id));
  const closeMemo = () => {
    if (!memoId) {
      setNewMemoOpen(false);
    } else if (window.history.state?.dayflowMobileVisit) {
      router.back();
    } else {
      const { search, hash } = window.location;
      router.replace(mobileMemoListHref(search, hash), { scroll: false });
    }
  };

  const openEvent = (editing?: CalendarEvent, date?: string) =>
    openEventSheet({ editing, date });

  // FAB(＋) — 보고 있는 화면에 맞는 추가 시트.
  const fabAction: { label: string; run: () => void } =
    !stackTop && tab === "calendar"
      ? { label: "일정 추가", run: () => openEvent(undefined, calDate) }
      : stackTop === "subs"
        ? { label: "구독 추가", run: () => openSubSheet(undefined) }
        : { label: "거래 기록하기", run: () => openAddTxn("out") };

  // 검색 결과 → 그 항목의 편집 시트/화면으로.
  const onSearchPick = (pick: SearchPick) => {
    setSearchOpen(false);
    switch (pick.kind) {
      case "txn":
        openTxnDetail(pick.txn);
        break;
      case "event":
        setCalDate(pick.event.date);
        openEvent(pick.event);
        break;
      case "sub":
        openSubSheet(pick.sub);
        break;
      case "memo":
        openMemo(pick.memo);
        break;
      case "sticky":
        openStickySheet(pick.note);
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
        onAdd={() => openSubSheet(undefined)}
        onEdit={openSubSheet}
      />
    );
  } else if (stackTop === "profile") {
    page = (
      <ProfileScreen
        onBack={popStack}
        onUpgrade={() => setUpgradeOpen(true)}
        onEditProfile={() => setEditProfileOpen(true)}
        onChangePassword={() => setPasswordOpen(true)}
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
        onOpenTxn={openTxnDetail}
        onOpenEvent={(ev) => openEvent(ev)}
        onOpenSub={openSubSheet}
        onAddTxn={openAddTxn}
      />
    );
  } else if (tab === "ledger") {
    page = (
      <MobileLedger budget={budget} onOpenTxn={openTxnDetail} onAddTxn={openAddTxn} />
    );
  } else if (tab === "calendar") {
    page = (
      <MobileCalendar
        date={calDate}
        onDateChange={setCalDate}
        onAddEvent={(date) => openEvent(undefined, date)}
        onEditEvent={(ev) => openEvent(ev)}
      />
    );
  } else {
    page = (
      <MobileMemo
        onOpenMemo={openMemo}
        onNewMemo={() => setNewMemoOpen(true)}
        onOpenSticky={openStickySheet}
      />
    );
  }

  const headline = BUDGET_HEADLINE[budget.tone];
  const title =
    tab === "home"
      ? userName
        ? `${userName}님, ${headline}`
        : headline
      : TAB_TITLE[tab];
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
            <IconButton aria-label="검색" onClick={() => setSearchOpen(true)}>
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
          {TAB_ITEMS.slice(0, 2).map((t) => (
            <TabButton
              key={t.key}
              item={t}
              active={!stackTop && tab === t.key}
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
          {TAB_ITEMS.slice(2).map((t) => (
            <TabButton
              key={t.key}
              item={t}
              active={!stackTop && tab === t.key}
              onSelect={navigate}
            />
          ))}
        </nav>
        <ToastHost />
      </div>

      <SheetSlot open={txnDetail.open}>
        {(shown) =>
          txnDetail.value && (
            <TxnDetailSheet
              key={txnDetail.seq}
              open={shown}
              txn={txnDetail.value}
              onClose={closeTxnDetail}
            />
          )
        }
      </SheetSlot>
      <SheetSlot open={addTxn.open}>
        {(shown) => (
          <AddTxnSheet
            key={addTxn.seq}
            open={shown}
            initialType={addTxn.value}
            onClose={closeAddTxn}
          />
        )}
      </SheetSlot>
      <SheetSlot open={eventSheet.open}>
        {(shown) => (
          <AddEventSheet
            key={eventSheet.seq}
            open={shown}
            editing={eventSheet.value.editing}
            initialDate={eventSheet.value.date}
            onClose={closeEventSheet}
            onSavedDate={setCalDate}
          />
        )}
      </SheetSlot>
      <SheetSlot open={subSheet.open}>
        {(shown) => (
          <AddSubSheet
            key={subSheet.seq}
            open={shown}
            editing={subSheet.value}
            onClose={closeSubSheet}
          />
        )}
      </SheetSlot>
      <SheetSlot open={stickySheet.open}>
        {(shown) => (
          <StickySheet
            key={stickySheet.seq}
            open={shown}
            editing={stickySheet.value}
            onClose={closeStickySheet}
          />
        )}
      </SheetSlot>
      <SheetSlot open={searchOpen}>
        {(shown) => (
          <SearchSheet
            open={shown}
            onClose={() => setSearchOpen(false)}
            onPick={onSearchPick}
          />
        )}
      </SheetSlot>
      <SheetSlot open={upgradeOpen}>
        {(shown) => (
          <UpgradeSheet open={shown} onClose={() => setUpgradeOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={editProfileOpen}>
        {(shown) => (
          <EditProfileSheet open={shown} onClose={() => setEditProfileOpen(false)} />
        )}
      </SheetSlot>
      <SheetSlot open={passwordOpen}>
        {(shown) => (
          <ChangePasswordSheet open={shown} onClose={() => setPasswordOpen(false)} />
        )}
      </SheetSlot>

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
