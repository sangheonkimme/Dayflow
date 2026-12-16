"use client";

import { lazy, Suspense, type RefObject } from "react";
import { EmptyState } from "@/components/ui";
import type { MemoDoc } from "@/types";

const RichTextEditor = lazy(() => import("./RichTextEditor"));

export interface MemoEditorProps {
  /** 편집할 메모. 최신 값은 메모 캐시에서 같은 id 로 다시 찾아 쓴다. */
  memo: MemoDoc;
  /** 주면 머리 오른쪽 끝에 닫기 버튼이 생긴다(보드 패널, 모바일 화면). */
  onClose?: () => void;
  /** 삭제 확인 후 remove 가 끝나면 호출된다. 부모는 여기서 선택을 비우거나 화면을 닫는다. */
  onDeleted?: (id: MemoDoc["id"]) => void;
  /** 저장(upsert)이 끝날 때마다 저장된 메모로 호출된다. */
  onSaved?: (memo: MemoDoc) => void;
  /** 필터가 바뀌어도 저장 대기 중인 편집기를 유지한다. */
  onPendingChange?: (id: MemoDoc["id"] | null) => void;
  flushBeforeLeave?: RefObject<(() => Promise<boolean>) | null>;
  className?: string;
}

// PC와 모바일 모두 메모를 실제로 열 때만 편집기 확장을 가져온다.
export function MemoEditor(props: MemoEditorProps) {
  return (
    <Suspense fallback={<EmptyState compact role="status" title="메모 편집기를 불러오고 있어요" />}>
      <RichTextEditor key={props.memo.id} {...props} />
    </Suspense>
  );
}
