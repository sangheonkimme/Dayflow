"use client";

import { useEffect } from "react";
import { PCSignup } from "@/screens/auth/PcSignup";
import { SignupScreen } from "@/screens/auth/MobileSignup";
import { useAuthScreen } from "@/screens/auth/authRoute";
import { useAuth } from "@/data/auth";
import { authNextFromSearch, DEFAULT_AFTER_AUTH } from "@/lib/auth/flow";

export default function SignupPage() {
  const { router, hydrated, isMobile, dark, onSwitch } = useAuthScreen();
  const auth = useAuth();

  // 이메일 인증 없이 바로 세션이 생기는 설정이거나 이미 로그인한 경우 → 대시보드.
  useEffect(() => {
    if (auth.status === "authed") {
      router.replace(authNextFromSearch(window.location.search) ?? DEFAULT_AFTER_AUTH);
    }
  }, [auth.status, router]);

  if (!hydrated) return null;
  if (isMobile) {
    return <SignupScreen lang="ko" dark={dark} onSwitch={onSwitch} />;
  }
  return <PCSignup lang="ko" dark={dark} onSwitch={onSwitch} />;
}
