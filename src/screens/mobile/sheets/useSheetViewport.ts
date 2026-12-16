import { useLayoutEffect, useRef, useState, type RefObject } from "react";

const KEYBOARD_THRESHOLD = 40;
const FOCUS_MARGIN = 4;
const FULL_VIEWPORT = { top: 0, bottom: 0 };

export function useSheetViewport(
  open: boolean,
  sheetRef: RefObject<HTMLDivElement | null>,
) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [insets, setInsets] = useState(FULL_VIEWPORT);

  useLayoutEffect(() => {
    const shell = sheetRef.current?.parentElement;
    const body = bodyRef.current;
    const viewport = window.visualViewport;
    if (!open || !shell || !body) return;

    let frame = 0;
    const revealFocus = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || active === body || !body.contains(active)) return;

      const bounds = body.getBoundingClientRect();
      const field = active.getBoundingClientRect();
      const above = field.top - bounds.top - FOCUS_MARGIN;
      const below = field.bottom - bounds.bottom + FOCUS_MARGIN;
      if (above < 0) body.scrollTop += above;
      else if (below > 0) body.scrollTop += below;
    };
    const scheduleReveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(revealFocus);
    };
    const update = () => {
      let next = FULL_VIEWPORT;
      if (viewport && Math.abs(viewport.scale - 1) < 0.01) {
        // Android may already resize the shell. Measure what the visual viewport
        // actually covers to avoid subtracting the keyboard height twice.
        const bounds = shell.getBoundingClientRect();
        const top = Math.max(0, Math.round(viewport.offsetTop - bounds.top));
        const bottom = Math.max(0, Math.round(bounds.bottom - viewport.offsetTop - viewport.height));
        if (top + bottom > KEYBOARD_THRESHOLD) next = { top, bottom };
      }
      setInsets((prev) => prev.top === next.top && prev.bottom === next.bottom ? prev : next);
      scheduleReveal();
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(shell);
    observer.observe(body);
    body.addEventListener("focusin", scheduleReveal);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      body.removeEventListener("focusin", scheduleReveal);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      cancelAnimationFrame(frame);
    };
  }, [open, sheetRef]);

  return { bodyRef, insets };
}
