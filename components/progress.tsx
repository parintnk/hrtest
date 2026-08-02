'use client'

import { useEffect, useState } from 'react'

/**
 * งาน AI ใช้เวลา 15–30 วิ ซึ่งนานเกินกว่าจะโชว์แค่ spinner
 * บอกเป็นขั้นตอน + เวลาที่ผ่านไป ผู้ใช้จะรู้ว่าระบบยังทำงานอยู่และเหลืออีกกี่ขั้น
 */
export function StepProgress({
  steps,
  current,
  startedAt,
  note,
}: {
  steps: string[]
  current: number
  startedAt?: number
  note?: string
}) {
  const elapsed = useElapsed(startedAt)
  const done = Math.min(current, steps.length)
  const percent = Math.round((done / steps.length) * 100)

  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent bg-accent-soft px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Spinner />
        <span className="text-[11.5px] font-semibold text-accent">{steps[Math.min(current, steps.length - 1)]}</span>
        <div className="flex-1" />
        <span className="font-mono text-[10.5px] text-accent tabular-nums">
          {done}/{steps.length}
          {startedAt ? ` · ${elapsed}s` : ''}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="ความคืบหน้า"
        className="h-1.5 overflow-hidden rounded-full bg-white/70"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.max(6, percent)}%` }}
        />
      </div>

      {note && <div className="text-[10.5px] text-accent/80 text-pretty">{note}</div>}
    </div>
  )
}

/** ใช้ตอนไม่รู้ว่าจะเสร็จเมื่อไหร่จริงๆ เช่นรอ actor ภายนอก */
export function IndeterminateBar({ label, startedAt }: { label: string; startedAt?: number }) {
  const elapsed = useElapsed(startedAt)
  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent bg-accent-soft px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Spinner />
        <span className="text-[11.5px] font-semibold text-accent text-pretty">{label}</span>
        <div className="flex-1" />
        {startedAt && <span className="font-mono text-[10.5px] text-accent tabular-nums">{elapsed}s</span>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/70">
        <div className="h-full w-1/3 animate-[slide_1.4s_ease-in-out_infinite] rounded-full bg-accent motion-reduce:w-full motion-reduce:animate-none" />
      </div>
    </div>
  )
}

export function Spinner({ className = 'size-3.5 text-accent' }: { className?: string }) {
  return (
    <svg className={`animate-spin motion-reduce:animate-none ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function useElapsed(startedAt?: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!startedAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [startedAt])
  return startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0
}
