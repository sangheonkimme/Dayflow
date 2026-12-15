import { ReactNode } from "react";
import { useEscapeKey } from "@/lib/useEscapeKey";
import "@/components/Modal.css";

interface ModalProps {
  open?: boolean;
  onClose?: () => void;
  children?: ReactNode;
  className?: string;
  overlayClassName?: string;
}

/**
 * Generic modal wrapper used by TxnModal, EventModal, SubFormModal.
 *
 * - Uses existing `.modal-overlay` + `.modal` CSS classes so visuals stay identical.
 * - Esc key and overlay click both invoke `onClose`.
 * - Inner content is freeform — pages can render their own `.modal-head` / `.modal-foot`.
 */
export function Modal({
  open = true,
  onClose,
  children,
  className = "",
  overlayClassName = "",
}: ModalProps) {
  useEscapeKey(() => onClose?.(), !!open);

  if (!open) return null;

  return (
    <div
      role="presentation"
      className={("modal-overlay " + overlayClassName).trim()}
      // 바깥(overlay)을 직접 누른 경우에만 닫는다 — 안쪽 클릭은 target 이 달라 무시된다.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={("modal " + className).trim()}
      >
        {children}
      </div>
    </div>
  );
}
