import { useLayoutEffect, useRef, type ReactNode } from "react";
import { copy, type Lang } from "../lib/i18n";

export function Modal({
  title,
  titleId,
  lang,
  onClose,
  children,
  className = "",
  dismissible = true,
}: {
  title: string;
  titleId: string;
  lang: Lang;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
}) {
  const element = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = element.current!;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (!previous?.isConnected || previous === document.body)
        document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={element}
      className={`modal ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
    >
      <header className="modal-header">
        <button
          autoFocus
          className="close"
          disabled={!dismissible}
          onClick={onClose}
        >
          {copy[lang].close}
        </button>
      </header>
      <div className="modal-body">
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
