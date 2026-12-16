"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  mobileBackHref,
  mobileLocation,
  mobileMemoHref,
  mobileMemoListHref,
  mobileRouteHref,
  type MobileRoute,
  type MobileTab,
} from "./navigation";

export function useMobileNavigation(initialTab: MobileTab) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { tab, stackTop, memoId } = mobileLocation(pathname, searchParams, initialTab);
  const pendingHref = useRef<string | null>(null);
  const [newMemoOpen, setNewMemoOpen] = useState(false);
  const memoDetailsOpen = !!memoId || (tab === "memo" && !stackTop && newMemoOpen);

  useEffect(() => {
    if (tab !== "memo" || stackTop || memoId) setNewMemoOpen(false);
  }, [tab, stackTop, memoId]);

  // 앱에서 진입한 화면만 브라우저 방문 기록으로 되돌아간다.
  useLayoutEffect(() => {
    if (pendingHref.current !== window.location.pathname + window.location.search) return;
    pendingHref.current = null;
    window.history.replaceState({ ...window.history.state, dayflowMobileVisit: true }, "");
  }, [pathname, searchParams]);

  const push = (href: string) => {
    if (href === window.location.pathname + window.location.search) return;
    pendingHref.current = href;
    router.push(href, { scroll: false });
  };

  const backOrReplace = (fallback: string) => {
    if (window.history.state?.dayflowMobileVisit) router.back();
    else router.replace(fallback, { scroll: false });
  };

  const navigate = (route: MobileRoute) => {
    if (route !== (stackTop ?? tab)) push(mobileRouteHref(route, tab));
  };

  const popStack = () => {
    if (stackTop) backOrReplace(mobileBackHref(tab, stackTop));
  };

  const openMemo = ({ id }: { id: string | number }) => push(mobileMemoHref(id));
  const closeMemo = () => {
    if (!memoId) {
      setNewMemoOpen(false);
      return;
    }
    const { search, hash } = window.location;
    backOrReplace(mobileMemoListHref(search, hash));
  };

  return {
    tab,
    stackTop,
    memoId,
    memoDetailsOpen,
    navigate,
    popStack,
    openMemo,
    closeMemo,
    openNewMemo: () => setNewMemoOpen(true),
  };
}
