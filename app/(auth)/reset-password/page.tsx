"use client";

import { PCForgot } from "@/screens/auth/PcForgot";
import { ForgotScreen } from "@/screens/auth/MobileForgot";
import { useAuthScreen } from "@/screens/auth/authRoute";
import { DEFAULT_AFTER_AUTH } from "@/lib/auth/flow";

// 3·4단계: 재설정 메일 링크 → /auth/callback(세션 생성) → 여기서 새 비밀번호 저장 → 대시보드.
// 세션이 없으면(만료·다른 브라우저·직접 접속) 새 링크를 받으라고 안내한다.
export default function ResetPasswordPage() {
  const { router, hydrated, isMobile, dark, onSwitch } = useAuthScreen();
  const onDone = () => router.replace(DEFAULT_AFTER_AUTH);

  if (!hydrated) return null;
  if (isMobile) {
    return (
      <ForgotScreen mode="reset" lang="ko" dark={dark} onSwitch={onSwitch} onDone={onDone} />
    );
  }
  return <PCForgot mode="reset" lang="ko" dark={dark} onSwitch={onSwitch} onDone={onDone} />;
}
