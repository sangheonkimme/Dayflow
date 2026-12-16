"use client";
// 체크아웃 시작 + 진행/오류 상태 관리 훅. UpgradeSheet(모바일)·Account(설정) 공용.
import { useCallback, useEffect, useRef, useState } from "react";
import { startCheckout } from "./checkout-client";
import type { CheckoutBilling } from "./types";

function messageFor(status: number, reason: string): string {
  if (reason === "already_pro") return "이미 Pro 플랜을 이용 중이에요.";
  if (reason === "plan_unavailable") return "플랜을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.";
  if (reason === "checkout_in_progress") return "다른 결제 요청을 처리하고 있어요.";
  if (status === 401) return "로그인 후 이용할 수 있어요.";
  if (status === 501) return "결제 준비 중이에요. 곧 열릴 예정이에요.";
  return "잠시 후 다시 시도해 주세요.";
}

export function useCheckout(refreshPlan: () => void) {
  const pending = useRef(false);
  const mounted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const start = useCallback(
    async (billing: CheckoutBilling) => {
      if (pending.current) return;
      pending.current = true;
      setBusy(true);
      setNotice(null);
      const result = await startCheckout(billing);
      // 계정 전환 등으로 결제 화면을 떠났다면 늦게 도착한 URL로 이동하지 않는다.
      if (!mounted.current) return;
      if (result.ok) {
        // 결제사 hosted checkout 로 이동 — busy 유지한 채 페이지 떠남.
        window.location.href = result.url;
        return;
      }
      pending.current = false;
      setBusy(false);
      setNotice(messageFor(result.status, result.reason));
      if (result.reason === "already_pro") refreshPlan();
    },
    [refreshPlan],
  );

  useEffect(() => {
    mounted.current = true;
    // 결제사 화면에서 브라우저 뒤로 가기로 돌아온 경우에도 다시 선택할 수 있게 한다.
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      pending.current = false;
      setBusy(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      mounted.current = false;
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  const reset = useCallback(() => {
    if (pending.current) return;
    setBusy(false);
    setNotice(null);
  }, []);

  return { busy, notice, start, reset };
}
