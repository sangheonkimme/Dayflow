"use client";
// 인증 확인과 데이터 소스 초기화가 끝난 뒤 대시보드 화면을 마운트한다.

import { LedgerProvider } from "@/data/LedgerProvider";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  AppFrame,
  LoadingScreen,
  PageSkeleton,
  Sidebar,
} from "@/components/Shell";
import { DemoBanner } from "@/components/DemoBanner";
import { UpgradeReturnWatcher } from "@/components/UpgradeReturnWatcher";
import { Button, EmptyState } from "@/components/ui";
import styles from "./layout.module.css";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { usePreferences, usePreferencesSync } from "@/data/preferences";
import { useAuth } from "@/data/auth";
import { useTransactions } from "@/data/transactions";
import { useEvents } from "@/data/events";
import { useDataModeStore } from "@/store/dataMode";
import { useModalStore } from "@/store/modal";
import { useSearchStore } from "@/store/search";
import {
  configureDataSource,
  getCurrentMode,
  invalidateLiveSession,
  isDataSourceReady,
  resetDataSource,
  retryDataSource,
} from "@/data/source";
import { queryClient } from "@/lib/query-client";
import { authLoginUrl } from "@/lib/auth/flow";
import { navKeyToHref, pathToNavKey } from "@/lib/nav";
import type { AccentColor, ModalState } from "@/types";

import type { SearchEntry } from "@/components/SearchOverlay/SearchOverlay";

const DashboardTweaks = lazy(() => import("./DashboardTweaks"));
const TxnModal = lazy(() =>
  import("@/screens/ledger/TxnModal").then((m) => ({ default: m.TxnModal })),
);
const EventModal = lazy(() =>
  import("@/screens/calendar/EventModal").then((m) => ({ default: m.EventModal })),
);
const SearchOverlay = lazy(() =>
  import("@/components/SearchOverlay/SearchOverlay").then((m) => ({
    default: m.SearchOverlay,
  })),
);
const MobileApp = lazy(() =>
  import("@/screens/mobile/MobileApp").then((m) => ({ default: m.MobileApp })),
);


export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // 사이드바 현재 항목. /dashboard/ledger 는 "txns" 로 보인다 (lib/nav).
  const active = pathToNavKey(pathname);

  const [tweaks, setTweak] = usePreferences();
  // 로그아웃과 같은 계정의 재로그인이 한 렌더로 합쳐져도 저장소를 다시 연다.
  const [sessionRevision, setSessionRevision] = useState(0);
  const onSessionUser = useCallback((id: string | null) => {
    if (invalidateLiveSession(id)) setSessionRevision((revision) => revision + 1);
  }, []);
  const auth = useAuth(onSessionUser);
  const mode = useDataModeStore((s) => s.mode);
  const userId = auth.status === "authed" ? (auth.user?.id ?? null) : null;
  const sourceKey = `${mode}:${userId ?? "guest"}:${sessionRevision}`;

  // 데모에서는 게스트 설정을 사용해 로그인 계정의 환경설정에 쓰지 않는다.
  usePreferencesSync(mode === "live" ? userId : null);
  const [sourceState, setSourceState] = useState<{
    key: string;
    status: "loading" | "ready" | "error";
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const closeModal = useModalStore((s) => s.close);
  const searchOpen = useSearchStore((s) => s.open);
  const setSearchOpen = useSearchStore((s) => s.setOpen);
  const closeSearch = useCallback(() => setSearchOpen(false), [setSearchOpen]);
  const navigateFromSearch = useCallback(
    (entry: SearchEntry) => {
      if (entry.type === "txn") return useModalStore.getState().openTxn(entry.txn);
      if (entry.type === "event") return useModalStore.getState().openEvent(entry.event);
      const path = navKeyToHref(entry.id);
      if ("anchor" in entry) return router.push(path + "#" + encodeURIComponent(entry.anchor));
      router.push(entry.type === "memo" ? `${path}?id=${encodeURIComponent(entry.memoId)}` : path);
    },
    [router],
  );

  const isNarrowViewport = useMediaQuery("(max-width: 768px)");
  const isMobile = tweaks.forceMobile || isNarrowViewport;

  // TweaksPanel 은 디자인/프로토타입용 개발 도구. 데이터모드·모바일강제 같은
  // 개발 전용 토글이 들어 있고, 사용자용 항목(다크/액센트/달력)은 Settings 로
  // 일원화됐다. production 빌드에선 mount 하지 않는다(중복 진입점 제거).
  // 예외: NEXT_PUBLIC_SHOW_TWEAKS=1 로 빌드하면 production 빌드에서도 띄운다
  // (로그인 없이 데모 데이터로 화면을 확인하는 QA·미리보기 빌드용).
  const showDevTweaks =
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PUBLIC_SHOW_TWEAKS === "1";
  const devPanel = showDevTweaks && (
    <Suspense fallback={null}>
      <DashboardTweaks tweaks={tweaks} setTweak={setTweak} />
    </Suspense>
  );

  useEffect(() => () => {
    if (getCurrentMode() === "live") {
      resetDataSource();
      queryClient.clear();
    }
    closeModal();
    setSearchOpen(false);
    document.body.classList.remove("dark");
    document.documentElement.style.removeProperty("--yellow");
  }, [closeModal, setSearchOpen]);

  // 데이터 소스 mode + userId 갱신.
  useEffect(() => {
    if (auth.status === "unknown") return;
    const changed = configureDataSource({ mode, userId });
    if (changed) {
      queryClient.clear();
      closeModal();
      setSearchOpen(false);
    }
    if (auth.status === "guest" && mode === "live") {
      setSourceState(null);
      return;
    }

    let cancelled = false;
    setSourceState({ key: sourceKey, status: "loading" });
    retryDataSource().then(
      () => {
        if (!cancelled) setSourceState({ key: sourceKey, status: "ready" });
      },
      () => {
        if (!cancelled) setSourceState({ key: sourceKey, status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [mode, userId, auth.status, sourceKey, retryCount, closeModal, setSearchOpen]);

  // 다크 모드 + 액센트 컬러
  useEffect(() => {
    document.body.classList.toggle("dark", !!tweaks.dark);
  }, [tweaks.dark]);
  useEffect(() => {
    const map: Record<AccentColor, string> = {
      yellow: "#ffe27a",
      coral: "#ffb38a",
      mint: "#b9e7c9",
      lilac: "#d4c1f0",
    };
    document.documentElement.style.setProperty(
      "--yellow",
      map[tweaks.accent] || "#ffe27a",
    );
  }, [tweaks.accent]);

  // ⌘K 검색
  useEffect(() => {
    if (isMobile) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (e.isComposing || e.repeat) return;
        if (useSearchStore.getState().open) return setSearchOpen(false);
        if (!document.querySelector('[role="dialog"][aria-modal="true"]')) setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isMobile, setSearchOpen]);

  // 인증 게이트: 비로그인 + live 모드면 /login. mock 모드는 데모로 통과.
  useEffect(() => {
    if (auth.status !== "guest" || mode !== "live") return;
    const { origin, pathname, search, hash } = window.location;
    const loginUrl = authLoginUrl(origin, pathname + search + hash);
    router.replace(loginUrl.pathname + loginUrl.search);
  }, [auth.status, mode, router]);

  // 초기 세션 복원 / 데이터 소스 init 중 splash (로고 + 뼈대)
  if (
    auth.status === "unknown" ||
    (auth.status === "guest" && mode === "live") ||
    sourceState?.key !== sourceKey ||
    sourceState.status === "loading"
  ) {
    return <LoadingScreen />;
  }

  if (sourceState.status === "error") {
    return (
      <main
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeContent: "center",
        }}
      >
        <EmptyState
          role="alert"
          title="데이터를 불러오지 못했어요"
          description="연결을 확인하고 다시 시도해 주세요."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setSourceState({ key: sourceKey, status: "loading" });
                setRetryCount((count) => count + 1);
              }}
            >
              다시 시도
            </Button>
          }
        />
      </main>
    );
  }

  if (!isDataSourceReady({ mode, userId })) return <LoadingScreen />;

  // 모바일 — MobileApp 단일 진입. 라우트 분기는 내부 탭으로.
  // 동적 뷰포트 높이(100dvh) flex 컬럼: DemoBanner(있으면) 가 자기 높이를
  // 차지하고 MobileApp 셸(.dfm flex:1)이 나머지를 채운다 → 탭바가 항상 화면
  // 하단에 고정. iOS Safari 주소창 토글에도 튀지 않음.
  if (isMobile) {
    return (
      <LedgerProvider key={sourceKey} live={mode === "live" && !!userId}>
        <Suspense fallback={<LoadingScreen />}>
          <UpgradeReturnWatcher />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              height: "100dvh",
            }}
          >
            <DemoBanner />
            <MobileApp initialTab="home" />
          </div>
          {devPanel}
        </Suspense>
      </LedgerProvider>
    );
  }

  return (
    <LedgerProvider key={sourceKey} live={mode === "live" && !!userId}>
      <UpgradeReturnWatcher />
      <AppFrame sidebar={<Sidebar active={active} />} top={<DemoBanner />}>
        <main className={styles.main} data-screen-label={active ?? undefined}>
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </main>
      </AppFrame>

      <DashboardDialogs />

      {searchOpen && (
        <Suspense fallback={null}>
          <SearchOverlay
            open={searchOpen}
            onClose={closeSearch}
            onNavigate={navigateFromSearch}
          />
        </Suspense>
      )}

      {devPanel}
    </LedgerProvider>
  );
}

function DashboardDialogs() {
  const modal = useModalStore((s) => s.modal);
  const closeModal = useModalStore((s) => s.close);
  if (!modal) return null;
  return (
    <Suspense fallback={<DialogLoading onClose={closeModal} />}>
      {modal.type === "txn"
        ? <TransactionDialog modal={modal} onClose={closeModal} />
        : <EventDialog modal={modal} onClose={closeModal} />}
    </Suspense>
  );
}

// 입력창이 열리기 전에는 실행 버튼에 포커스를 남겨 둔다.
function DialogLoading({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [onClose]);
  return <div role="status" className={styles.loading}>입력창을 불러오고 있어요.</div>;
}

type DialogProps<Kind extends "txn" | "event"> = {
  modal: Extract<ModalState, { type: Kind }>;
  onClose: () => void;
};

function TransactionDialog({ modal, onClose }: DialogProps<"txn">) {
  const { upsert, remove } = useTransactions();
  const id = modal.editing?.id;
  return (
    <TxnModal
      onClose={onClose}
      editing={modal.editing}
      initialQuickText={modal.quickText}
      onDelete={id == null ? undefined : () => remove(id)}
      onSave={upsert}
    />
  );
}

function EventDialog({ modal, onClose }: DialogProps<"event">) {
  const { upsert, remove } = useEvents();
  const id = modal.editing?.id;
  return (
    <EventModal
      onClose={onClose}
      editing={modal.editing}
      onDelete={id == null ? undefined : () => remove(id)}
      onSave={upsert}
    />
  );
}
