"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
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
import { FOLDERS, MEMO_REAL_FOLDERS, useMemos, memoUpdatedLabel } from "@/data/memos";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import { useDraftField } from "@/lib/useDraftField";
import type { MemoDoc } from "@/types";
import { createSaveQueue, type SaveStatus } from "@/lib/saveQueue";
import styles from "./MemoEditor.module.css";

// ============================================================
// MemoEditor — 메모 하나를 받아 편집·저장하는 자립 컴포넌트.
// 목록 보기(MemoPage), 보드 보기, 모바일 메모 탭이 함께 쓴다.
//
// - 저장은 내부에서 useMemos().upsert / remove 로 직접 한다.
// - 제목·태그는 blur/Enter 때, 본문(TipTap, HTML)은 입력 후 800ms 디바운스로 저장한다.
// - 다른 메모를 넘기면 내부에서 memo.id 를 key 로 다시 마운트한다(부모가 key 를 줄 필요 없음).
// - 높이·테두리는 부모가 정한다. 루트는 부모 높이를 채우는 세로 flex 다.
// ============================================================

export function memoFolderLabel(id: string): string {
  return FOLDERS.find((f) => f.id === id)?.label ?? id;
}

export interface MemoEditorProps {
  /** 편집할 메모. 최신 값은 메모 캐시에서 같은 id 로 다시 찾아 쓴다. */
  memo: MemoDoc;
  /** 주면 머리 오른쪽 끝에 닫기 버튼이 생긴다(보드 패널, 모바일 화면). */
  onClose?: () => void;
  /** 삭제 확인 후 remove 가 끝나면 호출된다. 부모는 여기서 선택을 비우거나 화면을 닫는다. */
  onDeleted?: (id: MemoDoc["id"]) => void;
  /** 저장(upsert)이 끝날 때마다 저장된 메모로 호출된다. */
  onSaved?: (memo: MemoDoc) => void;
  flushBeforeLeave?: RefObject<(() => Promise<boolean>) | null>;
  className?: string;
}

export function MemoEditor(props: MemoEditorProps) {
  return <MemoEditorInner key={props.memo.id} {...props} />;
}

function MemoEditorInner({
  memo,
  onClose,
  onDeleted,
  onSaved,
  flushBeforeLeave,
  className,
}: MemoEditorProps) {
  const { all, upsert, remove } = useMemos();
  const active = all.find((m) => m.id === memo.id) ?? memo;

  // 디바운스·언마운트 flush 에서 오래된 값으로 덮어쓰지 않도록 최신 메모와 콜백을 ref 로 든다.
  const latestRef = useRef<MemoDoc>(active);
  const onSavedRef = useRef(onSaved);
  const deletedRef = useRef(false);
  const deleting = useRef(false);
  const mounted = useRef(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [bodyPending, setBodyPending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deletePending, setDeletePending] = useState(false);
  useEffect(() => {
    latestRef.current = active;
  }, [active]);
  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  const upsertRef = useRef(upsert);
  useEffect(() => {
    upsertRef.current = upsert;
  }, [upsert]);
  const [writeQueue] = useState(() => createSaveQueue<Partial<MemoDoc>>(
    async (patch) => {
      const saved = await upsertRef.current({ ...latestRef.current, ...patch });
      latestRef.current = saved;
      if (mounted.current) onSavedRef.current?.(saved);
    },
    (status) => {
      if (mounted.current) setSaveStatus(status);
    },
  ));
  const save = (patch: Partial<MemoDoc>) => {
    if (!deletedRef.current && !deleting.current) void writeQueue.save(patch);
  };

  const titleField = useDraftField<string>({
    value: active.title,
    onCommit: (title) => save({ title }),
  });

  // ── 태그 ──
  const [tagInputOpen, setTagInputOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const tagInputRef = useRef<HTMLInputElement | null>(null);
  const commitTag = () => {
    const next = tagDraft.trim().replace(/^#+/, "");
    setTagDraft("");
    setTagInputOpen(false);
    const tags = latestRef.current.tags;
    if (!next || tags.includes(next)) return;
    save({ tags: [...tags, next] });
  };
  const removeTag = (t: string) => {
    save({ tags: latestRef.current.tags.filter((x) => x !== t) });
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
  const pendingBodyRef = useRef<string | null>(null);
  const flushBody = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (deletedRef.current) return Promise.resolve(false);
    if (pendingBodyRef.current !== null) {
      const body = pendingBodyRef.current;
      pendingBodyRef.current = null;
      if (mounted.current) setBodyPending(false);
      return writeQueue.save({ body });
    }
    return writeQueue.flush();
  }, [writeQueue]);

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
      pendingBodyRef.current = ed.getHTML();
      setBodyPending(true);
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(flushBody, 800);
    },
  });

  // 언마운트(메모 전환 포함) 때 남은 본문을 저장한다.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flushBody();
    };
  }, [flushBody]);
  useEffect(() => {
    if (!flushBeforeLeave) return;
    flushBeforeLeave.current = flushBody;
    return () => {
      flushBeforeLeave.current = null;
    };
  }, [flushBeforeLeave, flushBody]);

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
      await flushBody();
      await remove(active.id);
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
    <div className={`${styles.editor}${className ? ` ${className}` : ""}`}>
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
                if (await flushBody()) onClose();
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
          {saveStatus === "error" ? "저장 실패" : bodyPending || saveStatus === "saving"
            ? "저장 중…" : saveStatus === "saved" ? "저장했어요" : "자동 저장"}
        </span>
      </div>
      {saveStatus === "error" && (
        <div className={styles.saveError}>
          <span role="alert">{SAVE_FAILED}</span>
          <Button size="sm" variant="secondary" onClick={() => void flushBody()}>
            다시 저장
          </Button>
        </div>
      )}
      {deleteError && <p className={styles.saveError} role="alert">{deleteError}</p>}

      <div className={styles.paper}>
        <input
          className={styles.titleInput}
          value={titleField.value}
          onChange={(e) => titleField.setDraft(e.target.value)}
          onBlur={titleField.commit}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              titleField.commit();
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
