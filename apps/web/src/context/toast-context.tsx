'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, X, Info } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismiss = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg transition-all"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor:
                t.type === 'error'
                  ? 'var(--accent-danger)'
                  : t.type === 'success'
                    ? 'var(--accent-primary)'
                    : 'var(--border-strong)',
            }}
          >
            {t.type === 'success' && (
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
            )}
            {t.type === 'error' && (
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-danger)' }} />
            )}
            {t.type === 'info' && (
              <Info className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-warm)' }} />
            )}
            <p className="text-sm flex-1 leading-snug">{t.message}</p>
            <button
              onClick={() => dismiss(t.id)}
              className="opacity-60 hover:opacity-100 transition-opacity"
              aria-label="Close notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
