"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PDFDocument, PageSizes } from "pdf-lib";
import { Icon } from "@/components/Icon";
import { Button, PageHeader } from "@/components/ui";
import styles from "./ImageTools.module.css";

interface PdfItem {
  id: string;
  file: File;
  url: string;
  w: number;
  h: number;
}

interface Props {
  /** 빈 화면에서 고른 첫 이미지들. 이후 추가·삭제·순서는 편집기 안에서 관리한다 */
  initialFiles: File[];
  /** 전체 삭제 — 빈 화면으로 돌아간다 */
  onClear: () => void;
}

const PAPERS = [
  { id: "a4", label: "A4", sub: "210 × 297 mm", ratio: "210/297" },
  { id: "lt", label: "Letter", sub: "8.5 × 11 in", ratio: "8.5/11" },
  { id: "or", label: "원본", sub: "이미지 그대로", ratio: "4/3" },
] as const;

type PaperId = (typeof PAPERS)[number]["id"];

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

  // 처음 고른 파일들 (빈 화면에서 넘어올 때 한 번)
  useEffect(() => {
    let cancelled = false;
    void loadItems(initialFiles).then(({ items: loaded, failed }) => {
      if (cancelled) {
        loaded.forEach((it) => URL.revokeObjectURL(it.url));
        return;
      }
      loaded.forEach((it) => urlsRef.current.add(it.url));
      setItems(loaded);
      setError(failedMessage(failed));
    });
    return () => {
      cancelled = true;
    };
  }, [initialFiles]);

  // 화면을 떠날 때 남은 URL 정리
  useEffect(() => {
    const urls = urlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  // 더 추가 — 지금 목록(순서·삭제 반영) 뒤에 붙인다
  const addFiles = useCallback(async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    const skipped = files.filter((f) => !f.type.startsWith("image/")).map((f) => f.name);
    const { items: loaded, failed } = await loadItems(images);
    loaded.forEach((it) => urlsRef.current.add(it.url));
    setItems((prev) => [...prev, ...loaded]);
    setError(failedMessage([...skipped, ...failed]));
  }, []);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
        urlsRef.current.delete(target.url);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const onDragStart = (i: number) => setDragIdx(i);
  const onDragOver = (e: React.DragEvent) => e.preventDefault();
  const onDropOnCard = (i: number) => {
    if (dragIdx === null || dragIdx === i) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(i, 0, moved);
      return next;
    });
    setDragIdx(null);
  };

  const handleGenerate = async () => {
    if (items.length === 0) return;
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
            <Button onClick={onClear}>전체 삭제</Button>
            <Button onClick={pickMore}>
              <Icon name="plus" size={16} />더 추가
            </Button>
            <Button
              variant="primary"
              onClick={handleGenerate}
              disabled={items.length === 0 || generating}
            >
              <Icon name="download" size={16} />
              {generating ? "만드는 중…" : "PDF 만들기"}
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
                draggable
                onDragStart={() => onDragStart(i)}
                onDragOver={onDragOver}
                onDrop={() => onDropOnCard(i)}
                style={{ cursor: "grab" }}
              >
                <span className={styles.stripNum}>{i + 1}</span>
                <span className={styles.stripGrip} aria-hidden="true">
                  ⋮⋮
                </span>
                <button
                  className={styles.stripX}
                  onClick={() => removeItem(it.id)}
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
                  <small>
                    {fmtSize(it.file.size)} · {it.w}×{it.h}
                  </small>
                </div>
              </div>
            ))}
            <button
              type="button"
              className={`${styles.stripCard} ${styles.add}`}
              onClick={pickMore}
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
                    aspectRatio: pagePreviewAspect(paper, orient, it),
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

// ─── helpers ─────────────────────────────────────────────────

function pagePreviewAspect(paper: PaperId, orient: "portrait" | "landscape", it: PdfItem) {
  if (paper === "or") return it.w > it.h ? "4/3" : "3/4";
  const base = paper === "lt" ? "8.5/11" : "210/297";
  if (orient === "landscape") return base.split("/").reverse().join("/");
  return base;
}

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pageSizeFor(
  paper: PaperId,
  orient: "portrait" | "landscape",
  it: PdfItem,
): [number, number] {
  if (paper === "or") return [it.w, it.h];
  const [w, h] = paper === "lt" ? PageSizes.Letter : PageSizes.A4;
  return orient === "landscape" ? [h, w] : [w, h];
}

// pdf-lib 가 받는 raw bytes 와 embed 함수를 반환. WebP/HEIC/GIF 등은 JPEG 로 재인코딩.
async function prepareEmbed(
  file: File,
): Promise<{ bytes: ArrayBuffer; embedAs: "jpg" | "png" }> {
  const lowerType = file.type.toLowerCase();
  if (lowerType === "image/jpeg" || lowerType === "image/jpg") {
    return { bytes: await file.arrayBuffer(), embedAs: "jpg" };
  }
  if (lowerType === "image/png") {
    return { bytes: await file.arrayBuffer(), embedAs: "png" };
  }
  // WebP / GIF / HEIC / 기타 — canvas 로 JPEG 재인코딩.
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`이미지 디코딩 실패: ${file.name}`));
      i.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas context unavailable");
    ctx.drawImage(img, 0, 0);
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))),
        "image/jpeg",
        0.92,
      ),
    );
    return { bytes: await blob.arrayBuffer(), embedAs: "jpg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function buildPdf(
  items: PdfItem[],
  paper: PaperId,
  orient: "portrait" | "landscape",
): Promise<Blob> {
  const doc = await PDFDocument.create();
  for (const it of items) {
    const { bytes, embedAs } = await prepareEmbed(it.file);
    const img = embedAs === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const [pw, ph] = pageSizeFor(paper, orient, it);
    const page = doc.addPage([pw, ph]);
    const scale = Math.min(pw / img.width, ph / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, {
      x: (pw - w) / 2,
      y: (ph - h) / 2,
      width: w,
      height: h,
    });
  }
  const bytes = await doc.save();
  // 정확한 Blob 시그니처를 위해 ArrayBuffer 로 옮긴 사본 사용
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
