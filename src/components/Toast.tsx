import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

interface Toast {
  id: number
  text: string
  tone: 'ok' | 'error' | 'info'
  action?: { label: string; run: () => void }
}

const ToastCtx = createContext<(t: Omit<Toast, 'id'>, ms?: number) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const push = useCallback((t: Omit<Toast, 'id'>, ms = 4000) => {
    const id = ++seq.current
    setToasts((prev) => [...prev.slice(-2), { ...t, id }])
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), ms)
  }, [])
  const dismiss = (id: number) => setToasts((prev) => prev.filter((x) => x.id !== id))

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`anim-up pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur ${
              t.tone === 'error'
                ? 'border-danger/50 bg-surface text-danger-ink'
                : t.tone === 'ok'
                  ? 'border-ready/50 bg-surface text-ready-ink'
                  : 'border-line bg-surface text-ink'
            }`}
          >
            <span className="flex-1 text-sm font-medium">{t.text}</span>
            {t.action && (
              <button
                className="rounded-lg bg-ink/10 px-3 py-1.5 text-sm font-bold uppercase tracking-wide hover:bg-ink/20"
                onClick={() => {
                  t.action!.run()
                  dismiss(t.id)
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
