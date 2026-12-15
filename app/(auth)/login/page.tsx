"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { PCLogin } from "@/screens/auth/PcLogin";
import { LoginScreen } from "@/screens/auth/MobileLogin";
import { useAuthScreen } from "@/screens/auth/authRoute";
import { useAuth } from "@/data/auth";
import { safeNextPath } from "@/lib/auth/flow";

export default function LoginPage() {
  // useSearchParams 가 prerender 시 CSR bailout 을 트리거하므로 Suspense 로 감쌈.
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const searchParams = useSearchParams();
  const { router, hydrated, isMobile, dark, onSwitch } = useAuthScreen();
  const auth = useAuth();
  const rawNext = searchParams.get("next");
  // 외부 주소는 버린다 (open redirect 방지). 구글 로그인에도 같은 값을 넘긴다.
  const next = rawNext ? safeNextPath(rawNext) : undefined;

  useEffect(() => {
    if (auth.status === "authed") router.replace(next ?? safeNextPath(null));
  }, [auth.status, router, next]);

  if (!hydrated) return null;
  if (isMobile) {
    return <LoginScreen lang="ko" dark={dark} onSwitch={onSwitch} next={next} />;
  }
  return <PCLogin lang="ko" dark={dark} onSwitch={onSwitch} next={next} />;
}
