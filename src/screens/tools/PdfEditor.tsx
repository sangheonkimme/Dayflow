"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildPdf, pageSizeFor, PAPERS, type PaperId, type PdfItem } from "./pdf";
import { downloadBlob } from "@/lib/download";
import { fmtSize } from "./image-files";
import { Icon } from "@/components/Icon";
import { Button, IconButton, PageHeader } from "@/components/ui";
import styles from "./ImageTools.module.css";

interface Props {
  /** 빈 화면에서 고른 첫 이미지들. 이후 추가·삭제·순서는 편집기 안에서 관리한다 */
  initialFiles: File[];
  /** 전체 삭제 — 빈 화면으로 돌아간다 */
  onClear: () => void;
}

/** 파일 하나를 미리보기 URL + 원본 크기로. 이미지로 읽지 못하면 reject */
function loadItem(file: File): Promise<PdfItem> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url,
        w: img.naturalWidth,
        h: img.naturalHeight,
      });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(file.name));
    };
    img.src = url;
  });
}

/** 읽은 것과 읽지 못한 파일 이름을 나눠 돌려준다 (하나가 깨져도 나머지는 쓴다) */
async function loadItems(files: File[]): Promise<{ items: PdfItem[]; failed: string[] }> {
  const results = await Promise.allSettled(files.map(loadItem));
  const items: PdfItem[] = [];
  const failed: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") items.push(r.value);
    else failed.push(files[i].name);
  });
  return { items, failed };
}

const failedMessage = (names: string[]) =>
  names.length === 0
    ? null
    : `${names.join(", ")} — 이미지로 읽지 못해 목록에서 뺐어요.`;

export function PdfEditor({ initialFiles, onClear }: Props) {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [paper, setPaper] = useState<PaperId>("a4");
  const [orient, setOrient] = useState<"portrait" | "landscape">("portrait");
  const [filename, setFilename] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `document_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.pdf`;
  });
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 만든 미리보기 URL — 지우거나 화면을 떠날 때 정리한다
  const urlsRef = useRef(new Set<string>());

  const [loading, setLoading] = useState(true);
  const busy = loading || generating;

  // 초기 선택과 추가 선택을 직렬화하고, 화면을 떠난 뒤 완료된 URL도 해제한다.
  const pending = useRef<AbortController | null>(null);
  const addFiles = useCallback(async (files: File[]) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    const { items: loaded, failed } = await loadItems(files);
    if (controller.signal.aborted) {
      loaded.forEach((it) => URL.revokeObjectURL(it.url));
      return;
    }
    pending.current = null;
    loaded.forEach((it) => urlsRef.current.add(it.url));
    setItems((prev) => [...prev, ...loaded]);
    setError(failedMessage(failed));
    setLoading(false);
  }, []);

  useEffect(() => {
    const urls = urlsRef.current;
    void addFiles(initialFiles);
    return () => {
      pending.current?.abort();
      pending.current = null;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [initialFiles, addFiles]);

  const removeItem = (item: PdfItem) => {
    URL.revokeObjectURL(item.url);
    urlsRef.current.delete(item.url);
    setItems((prev) => prev.filter((entry) => entry.id !== item.id));
    setDragIdx(null);
  };

  const moveItem = (from: number | null, to: number) => {
    setDragIdx(null);
    if (generating || from === null || from === to || !items[from] || !items[to]) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setItems(next);
  };

  const handleGenerate = async () => {
    if (busy || items.length === 0) return;
    setGenerating(true);
    setError(null);
    try {
      const blob = await buildPdf(items, paper, orient);
      const safeName = filename.trim() || "document.pdf";
      const finalName = /\.pdf$/i.test(safeName) ? safeName : `${safeName}.pdf`;
      downloadBlob(blob, finalName);
    } catch (e) {
      console.error("[PdfEditor] generate failed", e);
      setError("PDF 를 만들지 못했어요. 깨진 이미지가 없는지 확인하고 다시 해 보세요.");
    } finally {
      setGenerating(false);
    }
  };

  const totalBytes = items.reduce((acc, it) => acc + it.file.size, 0);
  const pickMore = () => fileInputRef.current?.click();

  return (
    <div className={styles.toolPage}>
      <PageHeader
        className={styles.head}
        title="이미지를 PDF로"
        sub={`${items.length}장 · 원본 ${fmtSize(totalBytes)}`}
        actions={
          <>
            <Button disabled={generating} onClick={onClear}>전체 삭제</Button>
            <Button disabled={busy} onClick={pickMore}>
              <Icon name="plus" size={16} />더 추가
            </Button>
            <Button
              variant="primary"
              onClick={handleGenerate}
              disabled={items.length === 0 || busy}
            >
              <Icon name="download" size={16} />
              {loading ? "불러오는 중…" : generating ? "만드는 중…" : "PDF 만들기"}
            </Button>
          </>
        }
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []);
          if (fs.length) void addFiles(fs);
          e.currentTarget.value = "";
        }}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.pdfUploaded}>
        <section className={styles.upStrip} aria-labelledby="pdf-strip-title">
          <div className={styles.stripH}>
            <h2 id="pdf-strip-title" className={styles.railH} style={{ marginBottom: 0 }}>
              업로드된 이미지
            </h2>
            <small className="muted">드래그로 순서 변경 · × 로 제거</small>
          </div>
          <div className={styles.stripRow}>
            {items.map((it, i) => (
              <div
                key={it.id}
                className={styles.stripCard}
                draggable={!generating}
                onDragEnd={() => setDragIdx(null)}
                onDragStart={() => setDragIdx(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => moveItem(dragIdx, i)}
                style={{ cursor: "grab" }}
              >
                <span className={styles.stripNum}>{i + 1}</span>
                <span className={styles.stripGrip} aria-hidden="true">
                  ⋮⋮
                </span>
                <button
                  className={styles.stripX}
                  disabled={generating}
                  onClick={() => removeItem(it)}
                  aria-label={`${it.file.name} 빼기`}
                  title="빼기"
                  type="button"
                >
                  ×
                </button>
                <img
                  src={it.url}
                  alt={it.file.name}
                  className={styles.stripImg}
                  style={{ aspectRatio: it.w > it.h ? "3/2" : "3/4" }}
                />
                <div className={styles.stripMeta}>
                  <b>{it.file.name}</b>
                  {items.length > 1 && (
                    <div>
                      <IconButton
                        disabled={generating || !i}
                        aria-label={`${i + 1}페이지 앞으로`}
                        onClick={() => moveItem(i, i - 1)}
                      >
                        <Icon name="chevronLeft" size={16} />
                      </IconButton>
                      <IconButton
                        disabled={generating || i === items.length - 1}
                        aria-label={`${i + 1}페이지 뒤로`}
                        onClick={() => moveItem(i, i + 1)}
                      >
                        <Icon name="chevronRight" size={16} />
                      </IconButton>
                    </div>
                  )}
                  <small>
                    {fmtSize(it.file.size)} · {it.w}×{it.h}
                  </small>
                </div>
              </div>
            ))}
            <button
              type="button"
              className={`${styles.stripCard} ${styles.add}`}
              disabled={busy} onClick={pickMore}
            >
              <span className={styles.addPlus} aria-hidden="true">
                +
              </span>
              <small>이미지 추가</small>
            </button>
          </div>
        </section>

        <section className={styles.upBottom}>
          <div className={styles.upSettings}>
            <h2 className={styles.railH}>PDF 설정</h2>

            <div className={styles.setBlock}>
              <div className={styles.setLabel} id="pdf-paper-label">
                용지 크기
              </div>
              <div className={styles.paperRow} role="group" aria-labelledby="pdf-paper-label">
                {PAPERS.map((p) => (
                  <button
                    key={p.id}
                    className={
                      paper === p.id ? `${styles.paperCard} ${styles.on}` : styles.paperCard
                    }
                    aria-pressed={paper === p.id}
                    onClick={() => setPaper(p.id)}
                    type="button"
                  >
                    <span className={styles.paperGlyph} style={{ aspectRatio: p.ratio }} />
                    <b>{p.label}</b>
                    <small>{p.sub}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.setBlock}>
              <div className={styles.setLabel} id="pdf-orient-label">
                방향
              </div>
              <div className={styles.orientRow} role="group" aria-labelledby="pdf-orient-label">
                <button
                  className={orient === "portrait" ? styles.on : ""}
                  aria-pressed={orient === "portrait"}
                  onClick={() => setOrient("portrait")}
                  type="button"
                  disabled={paper === "or"}
                >
                  세로
                </button>
                <button
                  className={orient === "landscape" ? styles.on : ""}
                  aria-pressed={orient === "landscape"}
                  onClick={() => setOrient("landscape")}
                  type="button"
                  disabled={paper === "or"}
                >
                  가로
                </button>
              </div>
            </div>

            <div className={styles.setBlock}>
              <label className={styles.setLabel} htmlFor="pdf-filename">
                파일명
              </label>
              <input
                id="pdf-filename"
                className={styles.railInput}
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.upPreview}>
            <div className={styles.prevH}>
              미리보기{" "}
              <small>
                · {paper === "or" ? "원본" : paper === "lt" ? "Letter" : "A4"}{" "}
                {paper === "or" ? "" : orient === "portrait" ? "세로" : "가로"}
              </small>
            </div>
            <div className={styles.prevStack}>
              {items.slice(0, 3).map((it, i) => (
                <div
                  key={it.id}
                  className={styles.prevPage}
                  style={{
                    aspectRatio: pageSizeFor(paper, orient, it).join("/"),
                    transform: `translate(${i * 8}px, ${i * 8}px) rotate(${(i - 1) * 1.5}deg)`,
                    zIndex: items.length - i,
                  }}
                >
                  <span className={styles.prevNo}>{i + 1}</span>
                  <div className={styles.prevPad}>
                    <img src={it.url} alt="" className={styles.prevImg} />
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.prevFoot}>
              <span>총 {items.length}쪽</span>
              <span className="muted">
                {items.length === 0 ? "이미지를 추가해 주세요" : "내보내기 준비됐어요"}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
