"use client";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import styles from "./ImageTools.module.css";

// ============================================================
// IMAGE TOOLS — Crop & PDF 진입점 (드롭존 → Editor)
// 실작동: react-easy-crop (Crop), pdf-lib (PDF). 100% client-side.
// ============================================================

const CropEditor = lazy(() => import("./CropEditor").then((m) => ({ default: m.CropEditor })));
const PdfEditor = lazy(() => import("./PdfEditor").then((m) => ({ default: m.PdfEditor })));

// 시안 placeholder. empty state 시각 일러스트로만 사용.
function SampleImg({
  aspect = "4 / 3",
  w = "100%",
  rotated = 0,
}: {
  aspect?: string;
  w?: string;
  rotated?: number;
}) {
  return (
    <div
      style={{
        width: w,
        aspectRatio: aspect,
        background:
          "repeating-linear-gradient(45deg, #cfb582 0 12px, #b89a64 12px 24px), linear-gradient(180deg, #d6bf85, #b89a64)",
        backgroundBlendMode: "multiply",
        border: "1px solid rgba(0,0,0,0.12)",
        borderRadius: 6,
        position: "relative",
        overflow: "hidden",
        transform: `rotate(${rotated}deg)`,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.18)",
      }}
    >
      <svg
        viewBox="0 0 200 150"
        preserveAspectRatio="none"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <circle cx="155" cy="35" r="14" fill="#fff5d6" opacity="0.85" />
        <path
          d="M0 110 L40 85 L70 95 L110 65 L140 80 L180 60 L200 75 L200 150 L0 150 Z"
          fill="rgba(40,35,25,0.55)"
        />
        <path
          d="M0 130 L50 110 L90 120 L130 100 L170 115 L200 105 L200 150 L0 150 Z"
          fill="rgba(20,15,10,0.7)"
        />
      </svg>
    </div>
  );
}

function ImageToolPage({ pdf }: { pdf: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragOver, setDragOver] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const pick = useCallback((selection: FileList) => {
    if (!selection.length) return;
    const images = Array.from(selection).filter((file) => file.type.startsWith("image/"));
    setInvalid(!images.length);
    if (images.length) setFiles(pdf ? images : images.slice(0, 1));
  }, [pdf]);

  useEffect(() => {
    if (files.length) return;
    const onPaste = (event: ClipboardEvent) => {
      if (event.clipboardData) pick(event.clipboardData.files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [files, pick]);

  const clear = () => setFiles([]);
  if (files.length) {
    return (
      <Suspense fallback={
        <EmptyState
          role="status"
          title="편집기를 불러오고 있어요"
          action={<Button onClick={clear}>선택 취소</Button>}
        />
      }>
        {pdf
          ? <PdfEditor initialFiles={files} onClear={clear} />
          : <CropEditor file={files[0]} onClear={clear} />}
      </Suspense>
    );
  }

  const tips = pdf
    ? ["여러 이미지를 한꺼번에 끌어다 놓아요", "페이지 순서를 바꿀 수 있어요", "용지 크기를 선택한 후 내보내요"]
    : ["드래그로 자를 영역을 선택해요", "원하는 비율을 골라 정렬해요", "원하는 포맷·크기로 내보내요"];

  return (
    <div className={styles.toolPage}>
      <PageHeader
        className={styles.head}
        title={pdf ? "이미지를 PDF로" : "이미지 자르기"}
        sub={`JPG · PNG · WebP · GIF 지원 · ${pdf ? "여러 장 한꺼번에" : "한 번에 한 장씩"}`}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={pdf}
        hidden
        onChange={({ currentTarget }) => {
          if (currentTarget.files) pick(currentTarget.files);
          currentTarget.value = "";
        }}
      />
      {invalid && <p role="alert" className={styles.error}>이미지 파일을 선택해 주세요.</p>}
      {/* 영역 클릭은 마우스 편의 — 키보드 접근은 내부 '파일 선택' 버튼이 담당 */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
      <div
        className={styles.dropzone}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragOver) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          pick(e.dataTransfer.files);
        }}
        data-dragover={isDragOver || undefined}
      >
        <div className={styles.dzPile}>
          {pdf ? [-7, 3, -2].map((angle) => (
            <SampleImg key={angle} aspect="3/4" w="120px" rotated={angle} />
          )) : <SampleImg aspect="4/3" w="160px" rotated={-3} />}
        </div>
        <h2>여기로 이미지를 끌어다 놓으세요</h2>
        <p>
          또는{" "}
          <button
            className={styles.dzLink}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            type="button"
          >
            파일 선택
          </button>{" "}
          · 클립보드 붙여넣기 (Ctrl/⌘ + V)도 지원해요
        </p>

        <div className={styles.dzFormats}>
          <span>JPG</span>
          <span>PNG</span>
          <span>WebP</span>
          <span>GIF</span>
        </div>

        <div className={styles.dzTips}>
          {tips.map((tip, index) => (
            <div key={tip} className={styles.tip}>
              <b>{index + 1}.</b>
              <span>{tip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CropCanvasPage() {
  return <ImageToolPage pdf={false} />;
}

export function PdfCanvasPage() {
  return <ImageToolPage pdf />;
}
