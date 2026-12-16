"use client";

import { useState, useMemo, useRef, useEffect, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import {
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Segmented,
} from "@/components/ui";
import {
  FOLDERS,
  createMemoDraft,
  useMemos,
  useMemoFacets,
  memoExcerpt,
  memoFolderLabel,
  memoUpdatedLabel,
  memoPlainText,
} from "@/data/memos";
import { matchesMemo } from "@/data/recordSearch";
import { getDataSource } from "@/data/source";
import type { MemoDoc } from "@/types";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import { MemoEditor } from "./MemoEditor";
import styles from "./MemoPage.module.css";

// ============================================================
// MEMO PAGE — 장문 메모
// 보기 방식: 목록(폴더 · 목록 · 에디터 3단). 보드 보기는 다음 단계에서 붙는다
// (docs/redesign-2026-12.md §5.4). 에디터는 ./MemoEditor 로 분리돼 있다.
// ============================================================

/** 보기 방식. 보드는 아직 없어서 세그먼트를 그리지 않는다. */
export type MemoViewMode = "board" | "list";

type SortKey = "updated" | "title";
const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "updated", label: "최근순" },
  { value: "title", label: "가나다" },
];

// 휴지통 폴더는 삭제가 바로 지워지는 지금 구조에서 늘 비어 있어 목록에 두지 않는다.
const VISIBLE_FOLDERS = FOLDERS.filter((f) => f.id !== "trash");

function MemoPage() {
  // 보드 보기가 생기면 setView 와 PageHeader actions 의 세그먼트(보드 | 목록)를 연결한다.
  const [view] = useState<MemoViewMode>("list");
  const [folder, setFolder] = useState("all");
  const searchParams = useSearchParams();
  const linkedId = searchParams.get("id");
  const [activeId, setActiveId] = useState(linkedId);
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
  const [sort, setSort] = useState<SortKey>("updated");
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

  const filtered = useMemo(() => {
    let list: readonly MemoDoc[] = memos;
    if (folder === "starred") list = list.filter((m) => m.starred);
    else if (folder !== "all") list = list.filter((m) => m.folder === folder);
    const q = search.trim().toLowerCase();
    if (q.startsWith("#") && q.length > 1) {
      // 태그 검색 — 왼쪽 태그 버튼이 "#태그" 를 넣는다.
      const tag = q.slice(1);
      list = list.filter((m) => m.tags.some((t) => t.toLowerCase() === tag));
    } else if (q) {
      list = list.filter((m) => matchesMemo(q, m));
    }
    return [...list].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title, "ko");
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return 0;
    });
  }, [memos, folder, search, sort]);

  const active = activeId == null
    ? filtered[0]
    : memos.find((m) => String(m.id) === activeId);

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

  // 보기 세그먼트(보드 | 목록)는 보드 보기가 생기면 이 자리 맨 앞에 들어간다.
  const viewSwitch: ReactNode = null;

  return (
    <div className={styles.page} data-screen-label="05 메모">
      <PageHeader
        title="메모"
        sub={sub}
        actions={
          <>
            {viewSwitch}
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

      {view === "list" && (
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

          {/* 2열 — 메모 목록 */}
          <Card as="section" padding="none" className={styles.listCol} aria-label="메모 목록">
            <div className={styles.listHead}>
              <Field
                label="메모 검색"
                hideLabel
                className={styles.search}
                leading={<Icon name="search" size={16} />}
              >
                <input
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
                title="비어 있어요"
                description={
                  search
                    ? "검색과 맞는 메모가 없어요."
                    : "이 폴더엔 아직 메모가 없어요."
                }
              />
            ) : (
              <ul className={styles.list}>
                {filtered.map((m) => {
                  const on = active?.id === m.id;
                  return (
                    <li
                      key={m.id}
                      className={`${styles.memoCard}${on ? ` ${styles.on}` : ""}`}
                    >
                      <button
                        type="button"
                        className={styles.memoMain}
                        aria-current={on ? "true" : undefined}
                        onClick={async () => {
                          if (await (flushEditor.current?.() ?? true)) selectMemo(String(m.id));
                        }}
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
                        onClick={() => toggleStar(m)}
                        disabled={busy}
                      >
                        <Icon name={m.starred ? "starFilled" : "star"} size={16} />
                      </button>
                      <button
                        type="button"
                        className={styles.memoTrash}
                        aria-label={`${m.title} 메모 삭제`}
                        title="삭제"
                        onClick={() => removeMemo(m)}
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

          {/* 3열 — 에디터 */}
          <section className={styles.editorCol} aria-label="메모 편집">
            {active ? (
              <MemoEditor memo={active} onDeleted={onDeleted} flushBeforeLeave={flushEditor} />
            ) : (
              <EmptyState
                className={styles.editorEmpty}
                title={activeId == null ? "메모를 골라 주세요" : "메모를 찾을 수 없어요"}
                description="왼쪽 목록에서 메모를 고르거나 새로 만들어요."
                action={
                  <Button variant="primary" size="sm" onClick={newMemo} disabled={busy}>
                    <Icon name="plus" size={16} />새 메모
                  </Button>
                }
              />
            )}
          </section>
        </div>
      )}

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

// ============================================================
// MemoQuickSearch — Cmd/Ctrl+K 빠른 검색
// 제목/태그/본문에서 찾는다. ↑↓ 이동, Enter 열기, Esc 닫기.
// ============================================================
interface MemoQuickSearchProps {
  memos: readonly MemoDoc[];
  onClose: () => void;
  onPick: (id: MemoDoc["id"]) => void;
}

function MemoQuickSearch({ memos, onClose, onPick }: MemoQuickSearchProps) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) {
      // 비어 있을 땐 즐겨찾기·고정 먼저 8개
      return [...memos]
        .sort((a, b) => {
          if (a.starred !== b.starred) return a.starred ? -1 : 1;
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return 0;
        })
        .slice(0, 8);
    }
    // 점수: 제목 > 태그 > 본문
    return memos
      .map((m) => {
        const title = m.title.toLowerCase();
        const body = memoPlainText(m.body).toLowerCase();
        const tagHit = m.tags.some((t) => t.toLowerCase().includes(query));
        let score = 0;
        if (title.includes(query)) score += title.startsWith(query) ? 30 : 20;
        if (tagHit) score += 10;
        if (body.includes(query)) score += 5;
        return { m, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.m);
  }, [memos, q]);

  useEffect(() => {
    setCursor(0);
  }, [q]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = results[cursor];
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
      <div className={styles.quickPanel} role="dialog" aria-label="메모 빠른 검색">
        <div className={styles.quickInputRow}>
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            className={styles.quickInput}
            placeholder="제목·태그·본문 검색…"
            aria-label="메모 빠른 검색"
            value={q}
            onChange={(e) => setQ(e.target.value)}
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
              className={`${styles.quickItem}${i === cursor ? ` ${styles.on}` : ""}`}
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

export { MemoPage };
