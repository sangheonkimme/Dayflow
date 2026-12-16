import { ReactNode } from "react";
import { useDialog } from "@/hooks/useDialog";
import "@/components/Modal.css";

interface ModalProps {
  label: string;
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
  label,
  open = true,
  onClose,
  children,
  className = "",
  overlayClassName = "",
}: ModalProps) {
  const panel = useDialog(open, onClose);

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
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={label}
        aria-modal="true"
        className={("modal " + className).trim()}
      >
        {children}
      </div>
    </div>
  );
}
