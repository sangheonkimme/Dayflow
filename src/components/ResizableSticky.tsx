import { useId, useRef, useState, type ReactNode, type PointerEvent } from "react";
import { usePreferencesStore } from "@/store/preferences";
import type { StickyNote } from "@/types";
import styles from "./ResizableSticky.module.css";

type Size = { width?: number; height: number };
type Drag = { pointer: number; x: number; y: number; width: number; height: number; limit: number; moved: boolean };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

export function ResizableSticky({ note, mobile = false, className, children }: {
  note: StickyNote;
  mobile?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const hintId = useId();
  const key = (mobile ? "mobile-" : "desktop-") + note.id;
  const saved = usePreferencesStore((state) => state.tweaks.stickySizes?.[key]);
  const [preview, setPreview] = useState<Size>();
  const size = preview ?? saved;
  const card = useRef<HTMLLIElement>(null);
  const drag = useRef<Drag | null>(null);
  const lastTap = useRef(0);

  function commit(next?: Size) {
    const { tweaks, setTweak } = usePreferencesStore.getState();
    const sizes = { ...tweaks.stickySizes };
    if (next) sizes[key] = next;
    else delete sizes[key];
    setTweak("stickySizes", sizes);
    cancel();
  }

  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }

  function measure() {
    const el = card.current!;
    return { width: el.offsetWidth, height: el.offsetHeight, limit: Math.min(480, el.parentElement!.clientWidth) };
  }

  function resize(start: ReturnType<typeof measure>, dx: number, dy: number): Size {
    const height = clamp(start.height + dy, 140, 420);
    return mobile ? { height } : { height, width: clamp(start.width + dx, 180, start.limit) };
  }

  function move(event: PointerEvent<HTMLButtonElement>, finish: boolean) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointer) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dy) >= 3 || (!mobile && Math.abs(dx) >= 3)) start.moved = true;
    if (start.moved) {
      lastTap.current = 0;
      const next = resize(start, dx, dy);
      if (finish) commit(next);
      else setPreview(next);
    } else if (finish) {
      cancel();
      const now = Date.now();
      if (lastTap.current && now - lastTap.current < 450) {
        lastTap.current = 0;
        commit();
      } else lastTap.current = now;
    }
  }

  const hint = mobile ? "위아래로 드래그 · 두 번 탭하면 초기화" : "드래그 또는 방향키로 조절 · 더블클릭하면 초기화";
  return (
    <li ref={card} className={className} id={mobile ? undefined : "sticky-" + note.id}
      tabIndex={mobile ? undefined : -1} data-sized={size ? "true" : undefined}
      style={size ? { height: clamp(size.height, 140, 420), width: mobile ? undefined : clamp(size.width ?? 200, 180, 480) } : undefined}>
      {children}
      <button type="button" className={styles.grip} data-mobile={mobile}
        title={hint} aria-label={`${note.title || "제목 없음"} 스티커 크기 조절`}
        aria-describedby={hintId}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { ...measure(), pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        }}
        onPointerMove={(event) => move(event, false)}
        onPointerUp={(event) => move(event, true)}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClick={(event) => { if (event.detail === 0) commit(); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") { cancel(); return; }
          const dx = mobile ? 0 : Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
          const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
          if (!dx && !dy) return;
          event.preventDefault();
          commit(resize(measure(), dx * 10, dy * 10));
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d={mobile ? "M3 6h10M3 10h10" : "M3 13 13 3M9 13l4-4"} />
        </svg>
      </button>
      <span id={hintId} hidden>{hint} · Enter로 초기화</span>
    </li>
  );
}
