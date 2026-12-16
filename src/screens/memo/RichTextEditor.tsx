"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Markdown } from "tiptap-markdown";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import { Icon } from "@/components/Icon";
import { Button, IconButton } from "@/components/ui";
import { memoFolderLabel, MEMO_REAL_FOLDERS, useMemos, memoUpdatedLabel } from "@/data/memos";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import { getDataSource } from "@/data/source";
import { createMemoEdits } from "./memoEdits";
import styles from "./MemoEditor.module.css";

import type { MemoEditorProps } from "./MemoEditor";

export default function RichTextEditor({
  memo,
  onClose,
  onDeleted,
  onSaved,
  flushBeforeLeave,
  onPendingChange,
  className,
}: MemoEditorProps) {
  const { all, upsert, remove } = useMemos();
  const stored = all.find((m) => m.id === memo.id) ?? memo;
  const onSavedRef = useRef(onSaved);
  const deletedRef = useRef(false);
  const deleting = useRef(false);
  const mounted = useRef(true);
  const [deleteError, setDeleteError] = useState("");
  const [deletePending, setDeletePending] = useState(false);
  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  // MemoEditor가 메모 ID별로 마운트한다. 이전 계정의 작업은 처음 연결한 저장소에만 남긴다.
  const [edits] = useState(() => {
    const { store } = getDataSource().memos;
    return createMemoEdits(async (patch) => {
      const latest = store.getSnapshot().find((row) => row.id === memo.id);
      if (!latest) throw new Error("저장할 메모를 찾을 수 없어요.");
      const saved = await upsert({ ...latest, ...patch });
      if (mounted.current) onSavedRef.current?.(saved);
    });
  });
  const { patch, dirty, status: saveStatus } = useSyncExternalStore(
    edits.subscribe, edits.getSnapshot, edits.getSnapshot,
  );
  const active = { ...stored, ...patch };
  const save = (change: Parameters<typeof edits.save>[0]) => {
    if (!deletedRef.current && !deleting.current) void edits.save(change);
  };

  // ── 태그 ──
  const [tagInputOpen, setTagInputOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const tagInputRef = useRef<HTMLInputElement | null>(null);
  const commitTag = () => {
    const next = tagDraft.trim().replace(/^#+/, "");
    setTagDraft("");
    setTagInputOpen(false);
    const tags = edits.getSnapshot().patch.tags ?? stored.tags;
    if (!next || tags.includes(next)) return;
    save({ tags: [...tags, next] });
  };
  const removeTag = (t: string) => {
    save({ tags: (edits.getSnapshot().patch.tags ?? stored.tags).filter((x) => x !== t) });
  };
  const openTagInput = () => {
    setTagInputOpen(true);
    setTagDraft("");
    requestAnimationFrame(() => tagInputRef.current?.focus());
  };

  // ── 본문 (TipTap) ──
  // 한국어 IME 는 ProseMirror 가 자체 처리한다. 본문은 HTML 로 저장한다(getHTML).
  // markdown 은 빈 문단을 표현하지 못해 자동저장 왕복에서 빈 줄이 사라졌었다.
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushEdits = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (deletedRef.current || deleting.current) return Promise.resolve(false);
    return edits.flush();
  }, [edits]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Image,
      TaskList,
      TaskItem.configure({ nested: true }),
      // html:true → 예전에 markdown 으로 저장된 본문도 그대로 읽고, 첫 저장 때 HTML 로 바뀐다.
      // breaks:true → 레거시 markdown 의 단일 개행을 <br> 로 보여 준다.
      Markdown.configure({ html: true, breaks: true }),
      CharacterCount,
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading"
            ? "제목을 입력하세요…"
            : "여기에 적어보세요. 떠오르는 대로, 부담없이.",
        showOnlyWhenEditable: true,
        showOnlyCurrent: false,
      }),
    ],
    content: active.body,
    editorProps: {
      attributes: {
        class: styles.body,
        spellcheck: "false",
        "aria-label": "메모 본문",
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (deleting.current || deletedRef.current) return;
      edits.stage("body", ed.getHTML());
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => edits.commit("body"), 800);
    },
  });

  // 언마운트(메모 전환 포함) 때 남은 제목과 본문을 저장한다.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flushEdits();
    };
  }, [flushEdits]);
  useEffect(() => {
    if (!flushBeforeLeave) return;
    flushBeforeLeave.current = flushEdits;
    return () => {
      flushBeforeLeave.current = null;
    };
  }, [flushBeforeLeave, flushEdits]);

  const pending = dirty || saveStatus === "saving" || saveStatus === "error";
  useEffect(() => {
    onPendingChange?.(pending ? memo.id : null);
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") void flushEdits();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", saveWhenHidden);
    };
  }, [pending, onPendingChange, memo.id, flushEdits]);

  // 툴바 눌림 상태를 위해 선택·트랜잭션마다 다시 그린다.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const rerender = () => setTick((n) => n + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
    };
  }, [editor]);

  const isActive = (name: string, attrs?: Record<string, unknown>) =>
    editor ? editor.isActive(name, attrs) : false;

  const cmdImage = () => {
    if (!editor) return;
    const src = window.prompt("이미지 URL을 입력하세요");
    if (!src) return;
    editor.chain().focus().setImage({ src }).run();
  };
  const cmdLink = () => {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const href = window.prompt("링크 URL을 입력하세요", previous ?? "https://");
    if (href === null) return;
    if (href === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const tools: Array<
    | { sep: true; key: string }
    | {
        sep?: false;
        key: string;
        label: string;
        icon: string;
        on: boolean;
        run: () => void;
      }
  > = [
    {
      key: "h",
      label: "제목",
      icon: "h1",
      on: isActive("heading", { level: 2 }),
      run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      key: "b",
      label: "굵게",
      icon: "bold",
      on: isActive("bold"),
      run: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      key: "i",
      label: "기울임",
      icon: "italic",
      on: isActive("italic"),
      run: () => editor?.chain().focus().toggleItalic().run(),
    },
    { sep: true, key: "s1" },
    {
      key: "ul",
      label: "목록",
      icon: "list",
      on: isActive("bulletList"),
      run: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      key: "task",
      label: "체크리스트",
      icon: "check",
      on: isActive("taskList"),
      run: () => editor?.chain().focus().toggleTaskList().run(),
    },
    {
      key: "quote",
      label: "인용",
      icon: "quote",
      on: isActive("blockquote"),
      run: () => editor?.chain().focus().toggleBlockquote().run(),
    },
    { sep: true, key: "s2" },
    { key: "img", label: "이미지", icon: "image", on: false, run: cmdImage },
    {
      key: "link",
      label: "링크",
      icon: "link",
      on: isActive("link"),
      run: cmdLink,
    },
  ];

  // ── 메모 링크 ── (나만 열 수 있는 바로가기. MemoPage 가 ?id= 를 읽어 이 메모를 연다)
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyShareLink = async () => {
    const url = new URL("/dashboard/memo", window.location.origin);
    url.searchParams.set("id", String(active.id));
    try {
      await navigator.clipboard.writeText(url.href);
    } catch {
      window.prompt("아래 링크를 복사해 주세요", url.href);
      return;
    }
    setCopied(true);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopied(false), 1800);
  };
  useEffect(
    () => () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const deleteMemo = async () => {
    if (deleting.current || !window.confirm(`"${active.title}" 메모를 삭제할까요?`)) return;
    deleting.current = true;
    setDeleteError("");
    setDeletePending(true);
    try {
      if (!(await edits.removeAfterSave(() => remove(active.id)))) return;
      deletedRef.current = true;
      onDeleted?.(active.id);
    } catch {
      setDeleteError(DELETE_FAILED);
    } finally {
      deleting.current = false;
      setDeletePending(false);
    }
  };

  // ── 정보 팝오버 ──
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  const folderSelectId = useId();

  // 통계는 editor 의 보이는 글자 기준 (마크업 제외).
  const ccStorage = editor?.storage as
    | { characterCount?: { characters: () => number; words: () => number } }
    | undefined;
  const charCount = ccStorage?.characterCount?.characters() ?? 0;
  const wordCount = ccStorage?.characterCount?.words() ?? 0;
  const readMinutes = Math.max(1, Math.round(charCount / 400));

  const folderOptions = MEMO_REAL_FOLDERS.some((f) => f.id === active.folder)
    ? MEMO_REAL_FOLDERS
    : [
        ...MEMO_REAL_FOLDERS,
        { id: active.folder, label: memoFolderLabel(active.folder), icon: "folder" },
      ];

  return (
    <div inert={deletePending} className={`${styles.editor}${className ? ` ${className}` : ""}`}>
      <div className={styles.head}>
        <div className={styles.meta}>
          <label htmlFor={folderSelectId} className={styles.srOnly}>
            폴더
          </label>
          <span className={styles.folderSelect}>
            <Icon name="folder" size={14} />
            <select
              id={folderSelectId}
              value={active.folder}
              onChange={(e) => save({ folder: e.target.value })}
            >
              {folderOptions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size={14} />
          </span>
          <span className={styles.metaText}>
            최종 편집 {memoUpdatedLabel(active)}
          </span>
        </div>
        <div className={styles.actions}>
          <IconButton
            size="sm"
            variant="ghost"
            className={active.pinned ? styles.filled : undefined}
            aria-label={active.pinned ? "고정 해제" : "고정"}
            title={active.pinned ? "고정 해제" : "고정"}
            aria-pressed={active.pinned}
            onClick={() => save({ pinned: !active.pinned })}
          >
            <Icon name={active.pinned ? "pinFilled" : "pin"} size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            className={active.starred ? styles.filled : undefined}
            aria-label={active.starred ? "즐겨찾기 해제" : "즐겨찾기"}
            title={active.starred ? "즐겨찾기 해제" : "즐겨찾기"}
            aria-pressed={active.starred}
            onClick={() => save({ starred: !active.starred })}
          >
            <Icon name={active.starred ? "starFilled" : "star"} size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            aria-label="메모 정보"
            title="메모 정보"
            aria-expanded={infoOpen}
            aria-controls={infoOpen ? infoId : undefined}
            onClick={() => setInfoOpen((v) => !v)}
          >
            <Icon name="history" size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={copied ? "링크를 복사했어요" : "이 메모 링크 복사"}
            title={copied ? "복사했어요" : "이 메모로 바로 오는 링크 복사 (로그인한 나만 열 수 있어요)"}
            onClick={copyShareLink}
          >
            <Icon name={copied ? "check" : "link"} size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            className={styles.danger}
            aria-label="메모 삭제"
            title="삭제"
            onClick={deleteMemo}
            disabled={deletePending}
          >
            <Icon name="trash" size={16} />
          </IconButton>
          {onClose && (
            <IconButton
              size="sm"
              variant="ghost"
              aria-label="메모 닫기"
              title="닫기"
              disabled={deletePending}
              onClick={async () => {
                if (await flushEdits()) onClose();
              }}
            >
              <Icon name="close" size={16} />
            </IconButton>
          )}
        </div>

        {infoOpen && (
          <>
            <button
              type="button"
              className={styles.infoScrim}
              aria-label="메모 정보 닫기"
              onClick={() => setInfoOpen(false)}
            />
            <div id={infoId} className={styles.info} role="dialog" aria-label="메모 정보">
              <p className={styles.infoTitle}>이 메모 정보</p>
              <dl className={styles.infoList}>
                <dt>마지막 편집</dt>
                <dd>{memoUpdatedLabel(active)}</dd>
                <dt>분량</dt>
                <dd>
                  {charCount}자 · {wordCount}단어
                </dd>
                <dt>읽는 시간</dt>
                <dd>약 {readMinutes}분</dd>
                <dt>폴더</dt>
                <dd>{memoFolderLabel(active.folder)}</dd>
                <dt>태그</dt>
                <dd>
                  {active.tags.length === 0
                    ? "—"
                    : active.tags.map((t) => `#${t}`).join(" ")}
                </dd>
              </dl>
            </div>
          </>
        )}
      </div>

      <div className={styles.toolbar} role="toolbar" aria-label="서식">
        {tools.map((t) =>
          t.sep ? (
            <span key={t.key} className={styles.tbSep} aria-hidden="true" />
          ) : (
            <button
              key={t.key}
              type="button"
              className={styles.tool}
              title={t.label}
              aria-label={t.label}
              aria-pressed={t.key === "img" ? undefined : t.on}
              onClick={t.run}
            >
              <Icon name={t.icon} size={16} />
            </button>
          ),
        )}
        <span className={styles.saveStatus} role="status">
          {saveStatus === "error" ? "저장 실패" : pending
            ? "저장 중…" : saveStatus === "saved" ? "저장했어요" : "자동 저장"}
        </span>
      </div>
      {saveStatus === "error" && (
        <div className={styles.saveError}>
          <span role="alert">{SAVE_FAILED}</span>
          <Button size="sm" variant="secondary" onClick={() => void flushEdits()}>
            다시 저장
          </Button>
        </div>
      )}
      {deleteError && <p className={styles.saveError} role="alert">{deleteError}</p>}

      <div className={styles.paper}>
        <input
          className={styles.titleInput}
          value={active.title}
          onChange={(e) => edits.stage("title", e.target.value)}
          onBlur={() => edits.commit("title")}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              edits.commit("title");
              editor?.commands.focus("start");
            }
          }}
          placeholder="제목을 입력하세요…"
          aria-label="메모 제목"
        />
        <div className={styles.tags}>
          {active.tags.map((t) => (
            <span key={t} className={styles.tagChip}>
              #{t}
              <button
                type="button"
                onClick={() => removeTag(t)}
                aria-label={`${t} 태그 빼기`}
              >
                <Icon name="x" size={12} />
              </button>
            </span>
          ))}
          {tagInputOpen ? (
            <input
              ref={tagInputRef}
              className={styles.tagInput}
              value={tagDraft}
              aria-label="새 태그"
              onChange={(e) => setTagDraft(e.target.value)}
              onBlur={commitTag}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  commitTag();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setTagDraft("");
                  setTagInputOpen(false);
                } else if (
                  e.key === "Backspace" &&
                  tagDraft === "" &&
                  active.tags.length > 0
                ) {
                  e.preventDefault();
                  removeTag(active.tags[active.tags.length - 1]);
                }
              }}
              placeholder="태그 입력 후 Enter"
            />
          ) : (
            <button type="button" className={styles.tagAdd} onClick={openTagInput}>
              <Icon name="plus" size={12} />
              태그
            </button>
          )}
        </div>
        <EditorContent editor={editor} className={styles.bodyHost} />
      </div>

      <div className={styles.foot}>
        <span>
          <b>{charCount}</b>자
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b>{wordCount}</b>단어
        </span>
        <span aria-hidden="true">·</span>
        <span>
          읽는 시간 <b>{readMinutes}</b>분
        </span>
      </div>
    </div>
  );
}
