"use client";
import { useId, type CSSProperties, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/ui";
import { useSheet } from "@/screens/mobile/sheets/useSheet";
import { useSheetViewport } from "./useSheetViewport";
import styles from "./Sheet.module.css";

// ============================================================
// 모바일 바텀시트 공용 틀 — 모든 시트가 같은 머리·본문·하단 버튼 줄을 쓴다.
// - 하단 버튼 줄(footer)은 본문 스크롤과 따로 고정되고, 키보드가 뜨면 키보드 바로 위로 올라온다.
// - 시트는 MobileApp 의 SheetSlot 으로 열릴 때만 마운트된다(open = 진입 트랜지션 상태).
// ============================================================

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** 머리 제목 (h2). 대화상자 이름으로도 쓰인다. */
  title: ReactNode;
  /** 제목 아래 한 줄 설명 */
  description?: ReactNode;
  /** auto: 내용만큼(최대 92%), full: 92% 고정(검색·업그레이드처럼 긴 화면) */
  size?: "auto" | "full";
  /** 하단 고정 버튼 줄 */
  footer?: ReactNode;
  /** 하단 버튼 줄 위에 보이는 저장 실패 같은 오류 문구 */
  error?: ReactNode;
  children: ReactNode;
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  size = "auto",
  footer,
  error,
  children,
}: SheetProps) {
  const { sheetRef, gripHandlers, sheetStyle } = useSheet({ open, onClose });
  const { bodyRef, insets } = useSheetViewport(open, sheetRef);
  const titleId = useId();
  const descId = useId();
  const hasFoot = footer != null || (error != null && error !== "");

  const style = {
    ...sheetStyle,
    "--sheet-inset-bottom": `${insets.bottom}px`,
    "--sheet-inset-top": `${insets.top}px`,
  } as CSSProperties;

  return (
    <>
      <div
        role="presentation"
        className={`${styles.scrim} ${open ? styles.on : ""}`}
        onClick={onClose}
      />
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        data-keyboard={insets.top + insets.bottom > 0 ? "" : undefined}
        className={[
          styles.sheet,
          size === "full" ? styles.full : "",
          open ? styles.on : "",
        ].join(" ")}
        style={style}
      >
        <div className={styles.grip} aria-hidden="true" {...gripHandlers} />
        <div className={styles.head} {...gripHandlers}>
          <div className={styles.headText}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description && (
              <p id={descId} className={styles.desc}>
                {description}
              </p>
            )}
          </div>
          <IconButton aria-label="닫기" variant="ghost" onClick={onClose}>
            <Icon name="x" size={20} />
          </IconButton>
        </div>
        <div ref={bodyRef} className={`${styles.body} ${hasFoot ? "" : styles.bodyLast}`}>
          {children}
        </div>
        {hasFoot && (
          <div className={styles.foot}>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {footer && <div className={styles.actions}>{footer}</div>}
          </div>
        )}
      </div>
    </>
  );
}
