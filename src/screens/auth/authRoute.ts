"use client";

// 인증 라우트(app/(auth)/*/page.tsx) 공통 배선.
//
// PC·모바일 화면 선택(matchMedia)과 다크 모드(localStorage 환경설정)는 서버가 알 수 없어,
// 서버 HTML 과 첫 클라이언트 렌더가 어긋나 하이드레이션 오류가 났다. 그래서 인증 화면은
// 하이드레이션이 끝난 뒤(hydrated)에만 그린다. 로그인 폼은 JS 없이는 어차피 동작하지 않는다.

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { usePreferences } from "@/data/preferences";
import { authNextFromSearch, authPathWithNext } from "@/lib/auth/flow";
import type { AuthLang } from "@/screens/auth/authText";

export type AuthView = "login" | "signup" | "forgot";

export const AUTH_ROUTES: Record<AuthView, string> = {
  login: "/login",
  signup: "/signup",
  forgot: "/forgot",
};

/** PC·모바일 인증 화면이 공통으로 받는 props. */
export interface AuthScreenProps {
  lang?: AuthLang;
  dark?: boolean;
  onSwitch?: (view: AuthView) => void;
}

const noopSubscribe = () => () => {};

export function useAuthScreen() {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [tweaks] = usePreferences();
  const dark = !!tweaks.dark;
  useLayoutEffect(() => {
    if (!hydrated || isMobile) return;
    document.body.classList.toggle("dark", dark);
    return () => document.body.classList.remove("dark");
  }, [dark, hydrated, isMobile]);
  const onSwitch = useCallback(
    (view: AuthView) => router.push(authPathWithNext(AUTH_ROUTES[view], authNextFromSearch(window.location.search))),
    [router],
  );
  return { router, hydrated, isMobile, dark, onSwitch };
}
