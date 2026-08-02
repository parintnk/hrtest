'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

type Kind = 'success' | 'error' | 'info'
type Toast = { id: number; kind: Kind; title: string; detail?: string; action?: { label: string; onClick: () => void } }

const ToastContext = createContext<{
  toast: (kind: Kind, title: string, detail?: string, action?: Toast['action']) => void
} | null>(null)

/** อยู่ 4 วินาทีตามเกณฑ์ toast (3–5s) ยกเว้น error ที่ให้เวลาอ่านนานกว่า */
const LIFETIME: Record<Kind, number> = { success: 4000, info: 4000, error: 7000 }

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((item) => item.id !== id)), [])

  const toast = useCallback(
    (kind: Kind, title: string, detail?: string, action?: Toast['action']) => {
      const id = nextId.current++
      setItems((prev) => [...prev.slice(-3), { id, kind, title, detail, action }])
      setTimeout(() => dismiss(id), LIFETIME[kind])
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* aria-live=polite: screen reader อ่านให้เมื่อว่าง ไม่แย่ง focus จากสิ่งที่ผู้ใช้ทำอยู่ */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((item) => (
          <ToastCard key={item.id} toast={item} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

const STYLES: Record<Kind, { bar: string; icon: React.ReactNode }> = {
  success: {
    bar: 'bg-good',
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-good" strokeWidth="2.5">
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
    ),
  },
  error: {
    bar: 'bg-danger',
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-danger" strokeWidth="2.2">
        <path d="M12 3l9 16H3z" />
        <path d="M12 9v4" />
      </svg>
    ),
  },
  info: {
    bar: 'bg-accent',
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-accent" strokeWidth="2.2">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
    ),
  },
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const style = STYLES[toast.kind]
  return (
    <div
      className={`pointer-events-auto flex overflow-hidden rounded-lg border border-line bg-card shadow-[var(--shadow-pop)] transition duration-200 ease-out motion-reduce:transition-none ${
        shown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
      }`}
    >
      <span className={`w-1 flex-none ${style.bar}`} />
      <div className="flex flex-1 items-start gap-2 px-3 py-2.5">
        <span className="mt-px flex-none">{style.icon}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="text-[13px] font-semibold">{toast.title}</div>
          {toast.detail && <div className="text-[12px] text-muted text-pretty">{toast.detail}</div>}
          {toast.action && (
            <button
              type="button"
              onClick={() => (toast.action!.onClick(), onDismiss())}
              className="mt-1 cursor-pointer self-start text-[12px] font-semibold text-accent underline"
            >
              {toast.action.label}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="ปิดข้อความ"
          className="flex size-5 flex-none cursor-pointer items-center justify-center rounded text-faint hover:text-ink"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast ต้องอยู่ใต้ ToastProvider')
  return context.toast
}
