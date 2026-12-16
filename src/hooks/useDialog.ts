import { useEffect, useMemo, useRef } from "react";

const FOCUSABLE = [
  "a[href]", "button", "input", "textarea", "select", "[tabindex]", "[contenteditable=true]",
].join(",");

const activeDialogs = new WeakMap<Document, Array<{
  element: HTMLDivElement;
  previous: Element | null;
}>>();

export function activateDialog(
  element: HTMLDivElement,
  previous: Element | null,
  onClose: () => void,
  initialFocus: "input" | "panel" = "input",
): () => void {
  const { ownerDocument } = element;
  const view = ownerDocument.defaultView;
  const stack = activeDialogs.get(ownerDocument) ?? [];
  activeDialogs.set(ownerDocument, stack);
  const entry = { element, previous };
  // A nested child can register before its parent when both mount together.
  const firstChild = stack.findIndex(({ element: open }) => element.contains(open));
  if (firstChild < 0) stack.push(entry);
  else stack.splice(firstChild, 0, entry);
  const isTop = () => stack.at(-1) === entry;

  const controls = () => Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((node) => (
      node.tabIndex >= 0 &&
      !node.matches(":disabled") &&
      !node.closest("[inert]") &&
      node.getClientRects().length > 0 &&
      view?.getComputedStyle(node).visibility === "visible"
    ));
  if (isTop() && !element.contains(ownerDocument.activeElement)) {
    if (initialFocus === "panel") {
      element.focus({ preventScroll: true });
    } else {
      const nodes = controls();
      (nodes.find((node) => node.matches("input,textarea")) ?? nodes[0] ?? element).focus();
    }
  }

  const handleKey = (event: KeyboardEvent) => {
    if (!isTop() || event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const nodes = controls();
    const first = nodes[0] ?? element;
    const last = nodes.at(-1) ?? element;
    const active = ownerDocument.activeElement;
    if (active === (event.shiftKey ? first : last) || active === element || !element.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  ownerDocument.addEventListener("keydown", handleKey);
  return () => {
    ownerDocument.removeEventListener("keydown", handleKey);
    const position = stack.indexOf(entry);
    if (position < 0) return;
    const wasTop = isTop();
    for (const above of stack.slice(position + 1)) {
      if (element.contains(above.previous)) above.previous = entry.previous;
    }
    stack.splice(position, 1);
    const active = ownerDocument.activeElement;
    if (!wasTop || (active !== ownerDocument.body && !element.contains(active))) return;

    const next = stack.at(-1)?.element;
    const opener = entry.previous;
    if (view && opener instanceof view.HTMLElement && opener.isConnected && (!next || next.contains(opener))) {
      opener.focus({ preventScroll: true });
    } else {
      next?.focus({ preventScroll: true });
    }
  };
}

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
    return activateDialog(element, previous, () => close.current?.(), initialFocus);
  }, [open, initialFocus, previous]);
  return panel;
}
