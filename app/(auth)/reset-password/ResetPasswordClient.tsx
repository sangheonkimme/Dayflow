"use client";

import { PCForgot } from "@/screens/auth/PcForgot";
import { ForgotScreen } from "@/screens/auth/MobileForgot";
import { useAuthScreen } from "@/screens/auth/authRoute";

// 3·4단계: 재설정 메일 링크 → /auth/callback(세션 생성) → 여기서 새 비밀번호 저장 → 대시보드.
// 확인된 복구 세션으로 새 비밀번호를 설정한다.
export function ResetPasswordClient({ recoveryEmail, next }: { recoveryEmail: string | null; next: string }) {
  const { router, hydrated, isMobile, dark, onSwitch } = useAuthScreen();
  const onDone = () => router.replace(next);

  if (!hydrated) return null;
  if (isMobile) {
    return (
      <ForgotScreen mode="reset" lang="ko" dark={dark} onSwitch={onSwitch} onDone={onDone} recoveryEmail={recoveryEmail} />
    );
  }
  return <PCForgot mode="reset" lang="ko" dark={dark} onSwitch={onSwitch} onDone={onDone} recoveryEmail={recoveryEmail} />;
}
