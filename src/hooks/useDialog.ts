import { useEffect, useMemo, useRef } from "react";

const FOCUSABLE = [
  "a[href]", "button", "input", "textarea", "select", "[tabindex]", "[contenteditable=true]",
].join(",");

/** 공용 모달과 전역 검색에서 탭 이동을 패널 안에 유지하고 닫을 때 포커스를 돌려준다. */
export function useDialog(
  open: boolean,
  onClose?: () => void,
  initialFocus: "input" | "panel" = "input",
) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  // Record the opener before React mounts any input with autoFocus.
  const previous = useMemo(
    () => open && typeof document !== "undefined" ? document.activeElement : null,
    [open],
  );

  useEffect(() => {
    const element = panel.current;
    if (!open || !element) return;
    const controls = () => Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((node) => (
        node.tabIndex >= 0 &&
        !node.matches(":disabled") &&
        !node.closest("[inert]") &&
        node.getClientRects().length > 0 &&
        getComputedStyle(node).visibility === "visible"
      ));
    if (!element.contains(document.activeElement)) {
      if (initialFocus === "panel") {
        element.focus({ preventScroll: true });
      } else {
        const nodes = controls();
        (nodes.find((node) => node.matches("input,textarea")) ?? nodes[0] ?? element).focus();
      }
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current?.();
      }
      if (event.key !== "Tab") return;
      const nodes = controls();
      const first = nodes[0] ?? element;
      const last = nodes.at(-1) ?? element;
      const active = document.activeElement;
      if (active === (event.shiftKey ? first : last) || active === element || !element.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      if (previous instanceof HTMLElement && previous.isConnected &&
          (document.activeElement === document.body || element.contains(document.activeElement))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, initialFocus, previous]);
  return panel;
}
