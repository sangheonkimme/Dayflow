import { useRef } from "react";
import { Icon } from "@/components/Icon";
import { Button, Card, EmptyState, Field, Segmented } from "@/components/ui";
import { memoExcerpt, memoUpdatedLabel } from "@/data/memos";
import type { MemoDoc } from "@/types";
import type { MemoSort } from "./memoSearch";
import styles from "./MemoPage.module.css";

const SORT_OPTIONS: ReadonlyArray<{ value: MemoSort; label: string }> = [
  { value: "updated", label: "최근순" },
  { value: "title", label: "가나다" },
];

interface MemoListPaneProps {
  filtered: readonly MemoDoc[];
  selectedId?: MemoDoc["id"];
  search: string;
  setSearch: (search: string) => void;
  sort: MemoSort;
  setSort: (sort: MemoSort) => void;
  busy: boolean;
  onSelect: (id: MemoDoc["id"]) => void;
  onToggleStar: (memo: MemoDoc) => void;
  onDelete: (memo: MemoDoc) => void;
}

export function MemoListPane({
  filtered,
  selectedId,
  search,
  setSearch,
  sort,
  setSort,
  busy,
  onSelect,
  onToggleStar,
  onDelete,
}: MemoListPaneProps) {
  const searchInput = useRef<HTMLInputElement>(null);
  const searching = Boolean(search.trim());
  return (
    <Card as="section" padding="none" className={styles.listCol} aria-label="메모 목록">
      <div className={styles.listHead}>
        <Field
          label="메모 검색"
          hideLabel
          className={styles.search}
          leading={<Icon name="search" size={16} />}
        >
          <input
            ref={searchInput}
            type="search"
            placeholder="메모 검색…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Field>
        <Segmented
          aria-label="정렬"
          size="sm"
          value={sort}
          onChange={setSort}
          options={SORT_OPTIONS}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          compact
          title={searching ? "검색과 맞는 메모가 없어요" : "이 폴더엔 아직 메모가 없어요"}
          action={searching ? (
            <Button
              size="sm"
              onClick={() => {
                setSearch("");
                searchInput.current?.focus();
              }}
            >
              검색어 지우기
            </Button>
          ) : undefined}
        />
      ) : (
        <ul className={styles.list}>
          {filtered.map((m) => {
            const on = selectedId === m.id;
            return (
              <li
                key={m.id}
                className={`${styles.memoCard}${on ? ` ${styles.on}` : ""}`}
              >
                <button
                  type="button"
                  className={styles.memoMain}
                  aria-current={on ? "true" : undefined}
                  onClick={() => onSelect(m.id)}
                >
                  <span className={styles.memoTitle}>
                    {m.pinned && (
                      <span className={styles.pinMark} title="고정됨">
                        <Icon name="pinFilled" size={14} />
                        <span className={styles.srOnly}>고정됨 · </span>
                      </span>
                    )}
                    {m.title}
                  </span>
                  <span className={styles.memoExcerpt}>
                    {memoExcerpt(m)}
                  </span>
                  <span className={styles.memoMeta}>
                    <span>{memoUpdatedLabel(m)}</span>
                    <span className={styles.memoTagRow}>
                      {m.tags.slice(0, 2).map((t) => (
                        <span key={t} className={styles.memoMiniTag}>
                          #{t}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className={`${styles.memoStar}${m.starred ? ` ${styles.starred}` : ""}`}
                  aria-pressed={m.starred}
                  aria-label={`${m.title} 즐겨찾기`}
                  title={m.starred ? "즐겨찾기 해제" : "즐겨찾기"}
                  onClick={() => onToggleStar(m)}
                  disabled={busy}
                >
                  <Icon name={m.starred ? "starFilled" : "star"} size={16} />
                </button>
                <button
                  type="button"
                  className={styles.memoTrash}
                  aria-label={`${m.title} 메모 삭제`}
                  title="삭제"
                  onClick={() => onDelete(m)}
                  disabled={busy}
                >
                  <Icon name="trash" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
