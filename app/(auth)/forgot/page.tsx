"use client";

import { PCForgot } from "@/screens/auth/PcForgot";
import { ForgotScreen } from "@/screens/auth/MobileForgot";
import { useAuthScreen } from "@/screens/auth/authRoute";

// 1·2단계: 재설정 메일 요청 → 메일 확인. 메일 링크는 /auth/callback 을 거쳐 /reset-password 로 온다.
export default function ForgotPage() {
  const { hydrated, isMobile, dark, onSwitch } = useAuthScreen();

  if (!hydrated) return null;
  if (isMobile) {
    return <ForgotScreen mode="request" lang="ko" dark={dark} onSwitch={onSwitch} />;
  }
  return <PCForgot mode="request" lang="ko" dark={dark} onSwitch={onSwitch} />;
}
