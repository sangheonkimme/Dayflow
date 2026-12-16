"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import {
  FOLDERS,
  createMemoDraft,
  useMemos,
  useMemoFacets,
  memoUpdatedLabel,
} from "@/data/memos";
import { getDataSource } from "@/data/source";
import type { MemoDoc } from "@/types";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import { MemoEditor } from "./MemoEditor";
import { MemoListPane } from "./MemoListPane";
import { MemoQuickSearch } from "./MemoQuickSearch";
import { filterMemos, type MemoSort } from "./memoSearch";
import styles from "./MemoPage.module.css";

// 휴지통 폴더는 삭제가 바로 지워지는 지금 구조에서 늘 비어 있어 목록에 두지 않는다.
const VISIBLE_FOLDERS = FOLDERS.filter((f) => f.id !== "trash");

function MemoPage() {
  const [folder, setFolder] = useState("all");
  const searchParams = useSearchParams();
  const linkedId = searchParams.get("id");
  const [activeId, setActiveId] = useState(linkedId);
  const [pendingId, setPendingId] = useState<MemoDoc["id"] | null>(null);
  const selectMemo = (id: string | null) => {
    setActiveId(id);
    const url = new URL(window.location.href);
    if (id === null) url.searchParams.delete("id");
    else url.searchParams.set("id", id);
    window.history.replaceState(null, "", url);
  };
  const flushEditor = useRef<(() => Promise<boolean>) | null>(null);
  useEffect(() => {
    if (linkedId === activeId || linkedId !== new URL(window.location.href).searchParams.get("id")) return;
    let current = true;
    async function selectLink() {
      if (await (flushEditor.current?.() ?? true) && current) setActiveId(linkedId);
    }
    void selectLink();
    return () => { current = false; };
  }, [linkedId, activeId]);
  const { all: memos, upsert, remove } = useMemos();
  const facets = useMemoFacets();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<MemoSort>("updated");
  const [quickOpen, setQuickOpen] = useState(false);
  const actionPending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<unknown>, failure: string) => {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    try {
      if (await (flushEditor.current?.() ?? true)) await work();
    } catch {
      setError(failure);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  };

  // Cmd/Ctrl+K — 메모 빠른 검색 토글.
  // dashboard/layout 도 같은 단축키로 전역 SearchOverlay 를 띄우기 때문에
  // capture phase + stopImmediatePropagation 으로 메모 화면에서는 메모 검색만 열리게 한다.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (e.defaultPrevented || e.isComposing || e.repeat) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setQuickOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const openMemoFromQuick = async (id: MemoDoc["id"]) => {
    if (!(await (flushEditor.current?.() ?? true))) {
      setQuickOpen(false);
      return;
    }
    selectMemo(String(id));
    setFolder("all"); // 다른 폴더에 있던 메모도 목록에 보이도록
    setSearch("");
    setQuickOpen(false);
  };

  const folderCount = (id: string): number => {
    if (id === "all") return facets.totalCount;
    if (id === "starred") return facets.starredCount;
    return facets.folderCount[id] ?? 0;
  };

  const filtered = useMemo(() => filterMemos(memos, folder, search, sort), [memos, folder, search, sort]);

  // 자동 선택한 첫 행도 저장에 실패하면 검색·정렬 중 재시도할 수 있어야 한다.
  const active = activeId == null
    ? (pendingId == null ? undefined : memos.find((m) => m.id === pendingId)) ?? filtered[0]
    : memos.find((m) => String(m.id) === activeId);

  const selectFromList = async (id: MemoDoc["id"]) => {
    if (await (flushEditor.current?.() ?? true)) selectMemo(String(id));
  };

  const toggleStar = (m: MemoDoc) => void run(
    async () => {
      const latest = getDataSource().memos.store.getSnapshot().find(({ id }) => id === m.id);
      if (latest) await upsert({ ...latest, starred: !latest.starred });
    },
    SAVE_FAILED,
  );

  const removeMemo = (m: MemoDoc) => {
    if (!window.confirm(`"${m.title}" 메모를 삭제할까요?`)) return;
    void run(async () => {
      await remove(m.id);
      onDeleted(m.id);
    }, DELETE_FAILED);
  };

  const newMemo = () => void run(async () => {
    const saved = await upsert(createMemoDraft(folder));
    setSearch("");
    if (folder === "starred") setFolder("all");
    selectMemo(String(saved.id));
  }, SAVE_FAILED);

  function onDeleted(id: MemoDoc["id"]) {
    if (activeId === String(id)) selectMemo(null);
  }

  const sub = `메모 ${memos.length}개 · 마지막 편집 ${
    active ? memoUpdatedLabel(active) : "—"
  }`;

  return (
    <div className={styles.page} data-screen-label="05 메모">
      <PageHeader
        title="메모"
        sub={sub}
        actions={
          <>
            <Button
              size="sm"
              onClick={() => setQuickOpen(true)}
              aria-keyshortcuts="Meta+K Control+K"
              title="빠른 검색 (⌘K)"
            >
              <Icon name="search" size={16} />
              빠른 검색
            </Button>
            <Button variant="primary" size="sm" onClick={newMemo} disabled={busy}>
              <Icon name="plus" size={16} />새 메모
            </Button>
          </>
        }
      />
      {error && <p role="alert">{error}</p>}

      <div className={styles.layout}>
        {/* 1열 — 폴더 · 태그 */}
        <Card as="aside" padding="sm" className={styles.folders} aria-label="폴더와 태그">
          <h2 className={styles.sideH}>폴더</h2>
          <ul className={styles.folderList}>
            {VISIBLE_FOLDERS.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className={`${styles.folderItem}${folder === f.id ? ` ${styles.on}` : ""}`}
                  aria-pressed={folder === f.id}
                  onClick={async () => {
                    if (!(await (flushEditor.current?.() ?? true))) return;
                    setFolder(f.id);
                    selectMemo(null);
                  }}
                >
                  <span
                    className={styles.folderIco}
                    style={f.color ? { color: f.color } : undefined}
                  >
                    <Icon name={f.icon} size={16} />
                  </span>
                  <span className={styles.folderLabel}>{f.label}</span>
                  <span className={styles.folderCount}>
                    {folderCount(f.id)}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <h2 className={`${styles.sideH} ${styles.sideHGap}`}>태그</h2>
          <div className={styles.tagCloud}>
            {facets.tags.length === 0 && (
              <span className={styles.tagEmpty}>아직 태그가 없어요</span>
            )}
            {facets.tags.map((t) => (
              <button
                key={t}
                type="button"
                className={`${styles.tagPill}${search === `#${t}` ? ` ${styles.on}` : ""}`}
                aria-pressed={search === `#${t}`}
                onClick={() => setSearch((s) => (s === `#${t}` ? "" : `#${t}`))}
              >
                #{t}
              </button>
            ))}
          </div>
        </Card>

        <MemoListPane
          filtered={filtered}
          selectedId={active?.id}
          search={search}
          setSearch={setSearch}
          sort={sort}
          setSort={setSort}
          busy={busy}
          onSelect={selectFromList}
          onToggleStar={toggleStar}
          onDelete={removeMemo}
        />

        {/* 3열 — 에디터 */}
        <section className={styles.editorCol} aria-label="메모 편집">
          {active ? (
            <MemoEditor
              memo={active}
              onDeleted={onDeleted}
              flushBeforeLeave={flushEditor}
              onPendingChange={setPendingId}
            />
          ) : (
            <EmptyState
              className={styles.editorEmpty}
              title={activeId != null ? "메모를 찾을 수 없어요" : "새 메모를 작성해 보세요"}
              description={
                filtered.length > 0
                  ? "목록에서 메모를 고르거나 새로 만들어요."
                  : search.trim() ? "검색어를 지우거나 새 메모를 만들어요." : undefined
              }
              action={
                <Button variant="primary" size="sm" onClick={newMemo} disabled={busy}>
                  <Icon name="plus" size={16} />새 메모
                </Button>
              }
            />
          )}
        </section>
      </div>

      {quickOpen && (
        <MemoQuickSearch
          memos={memos}
          onClose={() => setQuickOpen(false)}
          onPick={openMemoFromQuick}
        />
      )}
    </div>
  );
}

export { MemoPage };
