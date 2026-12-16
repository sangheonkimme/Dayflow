"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MemoDoc } from "@/types";
import { createMemoDraft, useMemos } from "@/data/memos";
import { useDialog } from "@/hooks/useDialog";
import { Button, EmptyState } from "@/components/ui";
import { MemoEditor } from "@/screens/memo/MemoEditor";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import styles from "./MemoDetail.module.css";

interface MemoDetailScreenProps {
  /** 열 메모. 없으면 빈 메모를 하나 만들어 편집한다. */
  memoId?: string;
  onClose: () => void;
}

/** 모바일 메모 편집 화면 — PC 와 같은 MemoEditor 를 전체 화면으로 띄운다. */
export const MemoDetailScreen = ({ memoId, onClose }: MemoDetailScreenProps) => {
  const { all, status, upsert } = useMemos();
  const [newMemo, setNewMemo] = useState<MemoDoc | null>(null);
  const [failed, setFailed] = useState(false);
  const creating = useRef(false);
  const flushEditor = useRef<(() => Promise<boolean>) | null>(null);
  const closing = useRef(false);
  const close = async () => {
    if (closing.current) return;
    closing.current = true;
    // 키보드로 닫는 경우에도 제목의 blur 저장을 먼저 실행한다.
    dialog.current?.focus({ preventScroll: true });
    const flush = flushEditor.current;
    const saved = await (flush?.() ?? true);
    closing.current = false;
    if (saved && flush === flushEditor.current && dialog.current) onClose();
  };
  const dialog = useDialog(true, close, "panel");
  // StrictMode 의 effect 이중 실행에서 메모가 두 개 생기지 않게 막는다.
  const created = useRef(false);
  const memo = memoId ? all.find(({ id }) => String(id) === memoId) : newMemo;

  // 저장된 메모(발급된 id 포함)로 편집을 시작해야 이후 저장이 같은 행을 고친다.
  const create = useCallback(async () => {
    if (creating.current) return;
    creating.current = true;
    setFailed(false);
    try {
      setNewMemo(await upsert(createMemoDraft()));
    } catch {
      setFailed(true);
    } finally {
      creating.current = false;
    }
  }, [upsert]);

  useEffect(() => {
    if (memoId || created.current) return;
    created.current = true;
    void create();
  }, [memoId, create]);

  return (
    <div
      ref={dialog}
      className={styles.screen}
      role="dialog"
      aria-modal="true"
      aria-label="메모 편집"
      tabIndex={-1}
    >
      <SubHeader title={memoId ? "메모" : "새 메모"} onBack={close} />
      <div className={styles.body}>
        {memo ? (
          <MemoEditor memo={memo} onDeleted={onClose} flushBeforeLeave={flushEditor} />
        ) : memoId && status === "success" ? (
          <EmptyState
            title="메모를 찾을 수 없어요"
            description="삭제되었거나 이 계정에서 볼 수 없는 메모예요."
          />
        ) : memoId && status === "error" ? (
          <EmptyState title="메모를 불러오지 못했어요" />
        ) : failed ? (
          <EmptyState
            title="새 메모를 만들지 못했어요"
            description="연결을 확인하고 다시 시도해 주세요."
            action={
              <Button variant="primary" size="md" onClick={() => void create()}>
                다시 시도
              </Button>
            }
          />
        ) : (
          <p className={styles.status} role="status">
            {memoId ? "메모를 불러오고 있어요…" : "새 메모를 준비하고 있어요…"}
          </p>
        )}
      </div>
    </div>
  );
};
