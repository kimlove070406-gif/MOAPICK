import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useMoapick } from '../context/MoapickContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useMoapick();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => {
        const tone =
          toast.type === 'success'
            ? 'bg-[#263247] text-white border-[#263247]'
            : toast.type === 'error'
              ? 'bg-[#FFF5F5] text-[#B91C1C] border-[#FF6B6B]/40'
              : 'bg-white text-[#263247] border-[#263247]/15';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm ${tone}`}
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#FFD166] shrink-0 mt-0.5" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="w-4 h-4 text-[#FF6B6B] shrink-0 mt-0.5" />
            )}
            {toast.type === 'info' && (
              <Info className="w-4 h-4 text-[#263247] shrink-0 mt-0.5" />
            )}
            <p className="flex-1 leading-snug font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="알림 닫기"
              className="opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
