import { useEffect, useState, type ReactNode } from 'react'

export function Modal({ children, onClose, title }: { children: ReactNode; onClose: () => void; title: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2 style={{ marginBottom: 12 }}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function Toast({ msg, action, onAction, onDone }: { msg: string; action?: string; onAction?: () => void; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 4500); return () => clearTimeout(t) }, [msg, onDone])
  return (
    <div className="toast" role="status">
      <span>{msg}</span>
      {action && <button onClick={() => { onAction?.(); onDone() }}>{action}</button>}
    </div>
  )
}

export function useToast() {
  const [t, set] = useState<{ msg: string; action?: string; onAction?: () => void } | null>(null)
  const node = t ? <Toast {...t} onDone={() => set(null)} /> : null
  return { show: (msg: string, action?: string, onAction?: () => void) => set({ msg, action, onAction }), node }
}

export function CatDot({ color, icon }: { color: string; icon: string }) {
  return <span className="dot" style={{ background: color + '26' }} aria-hidden>{icon}</span>
}

export function ChartTip({ active, payload, label, fmt }: { active?: boolean; payload?: { name?: string; value?: number }[]; label?: string; fmt: (n: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <b>{label ?? payload[0].name}</b>
      <div className="num">{fmt(payload[0].value ?? 0)}</div>
    </div>
  )
}
