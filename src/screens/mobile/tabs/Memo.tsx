import { ResizableSticky } from "@/components/ResizableSticky";
import { useMemo, useState } from "react";
import {
  FOLDERS,
  memoExcerpt,
  memoUpdatedLabel,
  useMemoFacets,
  useMemos,
} from "@/data/memos";
import { useStickyNotes, stickyDateLabel } from "@/data/sticky-notes";
import { Icon } from "@/components/Icon";
import { Button, Chip } from "@/components/ui";
import { MobileListState } from "@/screens/mobile/shared/MobileScreenState";
import type { MemoDoc, StickyNote } from "@/types";
import styles from "./Memo.module.css";

// 휴지통은 목록이 항상 비어 있어(useMemos 가 [] 반환) 모바일 칩에서 뺀다.
const FOLDER_CHIPS = FOLDERS.filter((f) => f.id !== "trash");

export interface MobileMemoProps {
  /** 메모 항목을 눌렀을 때. 편집 화면(MemoEditor)은 MobileApp 이 붙인다. */
  onOpenMemo: (memo: MemoDoc) => void;
  /** "새 메모" 를 눌렀을 때. */
  onNewMemo: () => void;
  /** 스티커를 누르거나(수정) 빈 칸을 눌렀을 때(undefined = 새 스티커). */
  onOpenSticky: (note?: StickyNote) => void;
}

export const MobileMemo = ({ onOpenMemo, onNewMemo, onOpenSticky }: MobileMemoProps) => {
  const [folder, setFolder] = useState("all");
  const { data: memos, status } = useMemos(folder);
  const facets = useMemoFacets();
  const { data: stickies, quota } = useStickyNotes();

  // 고정한 메모가 먼저, 나머지는 원래 순서 유지.
  const sorted = useMemo(
    () => [
      ...memos.filter((m) => m.pinned),
      ...memos.filter((m) => !m.pinned),
    ],
    [memos],
  );

  const countOf = (id: string) =>
    id === "all"
      ? facets.totalCount
      : id === "starred"
        ? facets.starredCount
        : (facets.folderCount[id] ?? 0);

  return (
    <div className={styles.wrap}>
      <section aria-labelledby="m-sticky-h">
        <h2 id="m-sticky-h" className={styles.sectionTitle}>
          스티커 <span className={styles.count}>{stickies.length} / {quota.limit}</span>
        </h2>
        {stickies.length > quota.limit && <p role="status">{quota.message}</p>}
        <ul className={styles.stickyRail}>
          {stickies.map((n) => (
            <ResizableSticky key={n.id} note={n} mobile>
              <button
                type="button"
                className={`${styles.sticky} ${styles[n.color] ?? styles.yellow}`}
                onClick={() => onOpenSticky(n)}
              >
                {n.title && <span className={styles.stickyTitle}>{n.title}</span>}
                <span className={styles.stickyBody}>{n.text}</span>
                <span className={styles.stickyFoot}>{stickyDateLabel(n)}</span>
              </button>
            </ResizableSticky>
          ))}
          {quota.canAdd && (
            <li>
              <button
                type="button"
                className={`${styles.sticky} ${styles.stickyAdd}`}
                onClick={() => onOpenSticky()}
              >
                <Icon name="plus" size={20} />
                스티커 붙이기
              </button>
            </li>
          )}
        </ul>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="폴더">
          {FOLDER_CHIPS.map((f) => (
            <Chip
              key={f.id}
              selected={folder === f.id}
              onClick={() => setFolder(f.id)}
            >
              {f.label}
              <span className={styles.count}>{countOf(f.id)}</span>
            </Chip>
          ))}
        </div>
      </div>

      <div className={styles.listHead}>
        <h2 className={styles.sectionTitle}>
          {FOLDER_CHIPS.find((f) => f.id === folder)?.label ?? "메모"}
        </h2>
        <Button variant="primary" size="md" onClick={onNewMemo}>
          <Icon name="plus" size={16} />새 메모
        </Button>
      </div>

      {sorted.length === 0 ? (
        <MobileListState
          status={status}
          loading="메모를 불러오고 있어요…"
          error="메모를 불러오지 못했어요"
          empty={{ title: "메모가 없어요", description: "떠오른 생각을 바로 적어두세요." }}
        />
      ) : (
        <ul className={styles.list}>
          {sorted.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={styles.item}
                onClick={() => onOpenMemo(m)}
              >
                <span className={styles.itemHead}>
                  {m.pinned && (
                    <span className={styles.pin}>
                      <Icon name="pinFilled" size={14} />
                      <span className={styles.srOnly}>고정됨</span>
                    </span>
                  )}
                  <span className={styles.itemTitle}>
                    {m.title || "제목 없음"}
                  </span>
                  {m.starred && (
                    <span className={styles.star}>
                      <Icon name="starFilled" size={14} />
                      <span className={styles.srOnly}>즐겨찾기</span>
                    </span>
                  )}
                </span>
                <span className={styles.excerpt}>{memoExcerpt(m, 90)}</span>
                <span className={styles.meta}>{memoUpdatedLabel(m)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
