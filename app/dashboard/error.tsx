"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button, EmptyState } from "@/components/ui";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <EmptyState
      role="alert"
      title="이 화면을 표시하지 못했어요"
      description="다시 시도하거나 페이지를 새로고침해 주세요."
      action={
        <>
          <Button variant="primary" onClick={reset}>다시 시도</Button>
          <Button variant="ghost" onClick={() => window.location.reload()}>새로고침</Button>
        </>
      }
    />
  );
}
