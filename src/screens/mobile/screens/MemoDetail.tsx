"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MemoDoc } from "@/types";
import { useMemos } from "@/data/memos";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { Button, EmptyState } from "@/components/ui";
import { MemoEditor } from "@/screens/memo/MemoEditor";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import styles from "./MemoDetail.module.css";

interface MemoDetailScreenProps {
  /** 열 메모. "new" 면 빈 메모를 하나 만들어 바로 편집한다. */
  target: MemoDoc | "new";
  onClose: () => void;
}

/** 새 메모의 처음 모양 — id 는 넘기지 않는다(데이터 소스가 발급). */
const NEW_MEMO: Omit<MemoDoc, "id"> = {
  title: "제목 없는 메모",
  folder: "personal",
  tags: [],
  starred: false,
  pinned: false,
  updated: "방금",
  word: 0,
  excerpt: "",
  body: "# 제목 없는 메모\n\n",
};

/** 모바일 메모 편집 화면 — PC 와 같은 MemoEditor 를 전체 화면으로 띄운다. */
export const MemoDetailScreen = ({ target, onClose }: MemoDetailScreenProps) => {
  const { upsert } = useMemos();
  const [memo, setMemo] = useState<MemoDoc | null>(
    target === "new" ? null : target,
  );
  const [failed, setFailed] = useState(false);
  // StrictMode 의 effect 이중 실행에서 메모가 두 개 생기지 않게 막는다.
  const created = useRef(false);

  // 저장된 메모(발급된 id 포함)로 편집을 시작해야 이후 저장이 같은 행을 고친다.
  const create = useCallback(async () => {
    setFailed(false);
    try {
      setMemo(await upsert(NEW_MEMO));
    } catch {
      setFailed(true);
    }
  }, [upsert]);

  useEffect(() => {
    if (target !== "new" || created.current) return;
    created.current = true;
    void create();
  }, [target, create]);

  useEscapeKey(onClose);

  return (
    <div
      className={styles.screen}
      role="dialog"
      aria-modal="true"
      aria-label="메모 편집"
    >
      <SubHeader title={target === "new" ? "새 메모" : "메모"} onBack={onClose} />
      <div className={styles.body}>
        {memo ? (
          <MemoEditor memo={memo} onDeleted={onClose} />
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
            새 메모를 준비하고 있어요…
          </p>
        )}
      </div>
    </div>
  );
};
