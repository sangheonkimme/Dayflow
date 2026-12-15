"use client";

import { Suspense } from "react";
import { MemoPage } from "@/screens/memo/MemoPage";

// MemoPage 가 ?id= (메모 바로가기 링크)를 useSearchParams 로 읽으므로 Suspense 로 감싼다.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <MemoPage />
    </Suspense>
  );
}
