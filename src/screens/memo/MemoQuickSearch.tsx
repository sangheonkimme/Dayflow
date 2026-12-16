import { useMemo, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/Icon";
import { memoExcerpt, memoFolderLabel } from "@/data/memos";
import { useDialog } from "@/hooks/useDialog";
import type { MemoDoc } from "@/types";
import { quickMemoResults } from "./memoSearch";
import styles from "./MemoQuickSearch.module.css";

interface MemoQuickSearchProps {
  memos: readonly MemoDoc[];
  onClose: () => void;
  onPick: (id: MemoDoc["id"]) => void;
}

export function MemoQuickSearch({ memos, onClose, onPick }: MemoQuickSearchProps) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const panel = useDialog(true, onClose);
  const results = useMemo(() => quickMemoResults(memos, q), [memos, q]);
  const lastIndex = Math.max(0, results.length - 1);
  const selected = Math.min(cursor, lastIndex);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor(Math.min(selected + 1, lastIndex));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor(Math.max(selected - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = results[selected];
      if (picked) onPick(picked.id);
    }
  };

  return (
    <div
      className={styles.quickBackdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className={styles.quickPanel}
        role="dialog"
        aria-label="메모 빠른 검색"
        aria-modal="true"
      >
        <div className={styles.quickInputRow}>
          <Icon name="search" size={16} />
          <input
            className={styles.quickInput}
            placeholder="제목·태그·본문 검색…"
            aria-label="메모 빠른 검색"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
          />
          <kbd className={styles.quickKbd}>Esc</kbd>
        </div>
        <div className={styles.quickResults}>
          {results.length === 0 && (
            <p className={styles.quickEmpty}>일치하는 메모가 없어요.</p>
          )}
          {results.map((m, i) => (
            <button
              key={m.id}
              type="button"
              className={`${styles.quickItem}${i === selected ? ` ${styles.on}` : ""}`}
              onMouseEnter={() => setCursor(i)}
              onClick={() => onPick(m.id)}
            >
              <span className={styles.quickItemTitle}>{m.title}</span>
              <span className={styles.quickItemMeta}>
                {memoFolderLabel(m.folder)}
                {m.tags.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    {m.tags.slice(0, 3).map((t) => (
                      <span key={t} className={styles.quickItemTag}>
                        #{t}
                      </span>
                    ))}
                  </>
                )}
              </span>
              <span className={styles.quickItemExcerpt}>
                {memoExcerpt(m, 80)}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.quickFoot}>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> 이동
          </span>
          <span>
            <kbd>Enter</kbd> 열기
          </span>
          <span>
            <kbd>⌘K</kbd> 열고 닫기
          </span>
        </div>
      </div>
    </div>
  );
}
