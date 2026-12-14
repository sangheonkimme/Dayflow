"use client";

import { useEffect, useRef, useState } from "react";
import type { MemoDoc } from "@/types";
import { useMemos } from "@/data/memos";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { MemoEditor } from "@/screens/memo/MemoEditor";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import styles from "./MemoDetail.module.css";

interface MemoDetailScreenProps {
  /** 열 메모. "new" 면 빈 메모를 하나 만들어 바로 편집한다. */
  target: MemoDoc | "new";
  onClose: () => void;
}

/** 모바일 메모 편집 화면 — PC 와 같은 MemoEditor 를 전체 화면으로 띄운다. */
export const MemoDetailScreen = ({ target, onClose }: MemoDetailScreenProps) => {
  const { upsert } = useMemos();
  const [memo, setMemo] = useState<MemoDoc | null>(
    target === "new" ? null : target,
  );
  // StrictMode 의 effect 이중 실행에서 메모가 두 개 생기지 않게 막는다.
  const created = useRef(false);

  useEffect(() => {
    if (target !== "new" || created.current) return;
    created.current = true;
    const fresh: MemoDoc = {
      id: Date.now(),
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
    void upsert(fresh);
    setMemo(fresh);
  }, [target, upsert]);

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
        {memo && <MemoEditor memo={memo} onDeleted={onClose} />}
      </div>
    </div>
  );
};
