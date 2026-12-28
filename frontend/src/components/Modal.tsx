import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-xl",
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto print:static print:overflow-visible print:z-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity print:hidden"
        onClick={onClose}
      />

      <div className="flex min-h-full items-end md:items-center justify-center p-0 md:p-6 print:p-0 print:block">
        <div
          className={`mobile-sheet-enter relative w-full ${maxWidth} max-h-[92dvh] md:max-h-none flex flex-col md:block transform overflow-hidden rounded-t-3xl md:rounded-2xl bg-white p-4 pt-2 md:p-8 text-left shadow-2xl transition-all border border-slate-100 z-10 print:transform-none print:shadow-none print:border-none print:p-0 print:max-w-none print:max-h-none print:w-full print:rounded-none print:block print:overflow-visible`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile Bottom Sheet Grab Handle */}
          <div className="md:hidden flex justify-center pt-1 pb-2.5 shrink-0 print:hidden">
            <div className="w-11 h-1.5 rounded-full bg-slate-300" />
          </div>

          <div className="flex items-start justify-between pb-3.5 md:pb-4 border-b border-slate-100 mb-4 md:mb-5 shrink-0 print:hidden">
            <div className="min-w-0 pr-2">
              <h3 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                {title}
              </h3>
              {subtitle && (
                <p className="text-sm text-slate-500 mt-0.5 md:hidden">{subtitle}</p>
              )}
            </div>
            <button
              onClick={onClose}
              className="rounded-full md:rounded-xl p-2 bg-slate-100 md:bg-transparent text-slate-500 md:text-slate-400 hover:text-slate-700 hover:bg-slate-200 md:hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5 md:w-6 md:h-6" />
            </button>
          </div>

          <div className="overflow-y-auto md:overflow-visible flex-1 pb-2 md:pb-0 safe-area-pb print:overflow-visible print:pb-0">
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
