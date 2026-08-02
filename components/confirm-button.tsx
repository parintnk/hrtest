'use client'

import { useState, useTransition } from 'react'

type Props = {
  onConfirm: () => Promise<void>
  title: string
  body?: string
  /** รายการผลกระทบที่จะเกิดขึ้น — ต้องบอกให้ครบก่อนให้กดยืนยัน */
  consequences?: string[]
  confirmLabel?: string
  /** ต้องพิมพ์ข้อความนี้ให้ตรงก่อนถึงจะกดยืนยันได้ ใช้กับของที่ลบแล้วกู้ไม่ได้ */
  typeToConfirm?: string
  children: React.ReactNode
  className?: string
  danger?: boolean
}

export function ConfirmButton({
  onConfirm,
  title,
  body,
  consequences,
  confirmLabel = 'ยืนยัน',
  typeToConfirm,
  children,
  className = '',
  danger = true,
}: Props) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const blocked = Boolean(typeToConfirm && typed.trim() !== typeToConfirm)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer ${className}`}>
        {children}
      </button>

      {open && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <div className="flex w-full max-w-md flex-col gap-3 rounded-lg border border-line bg-card p-4">
            <div className="text-[14px] font-semibold">{title}</div>
            {body && <div className="text-[12.5px] text-muted text-pretty">{body}</div>}

            {consequences && consequences.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-md bg-warn-soft px-3 py-2">
                {consequences.map((item) => (
                  <li key={item} className="text-[12.5px] text-warn">
                    • {item}
                  </li>
                ))}
              </ul>
            )}

            {typeToConfirm && (
              <label className="flex flex-col gap-1">
                <span className="text-[12px] text-muted">
                  พิมพ์ <b className="font-mono">{typeToConfirm}</b> เพื่อยืนยัน
                </span>
                <input
                  autoFocus
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className="h-8 rounded-md border border-line-strong px-2 text-[13px] outline-none focus:border-accent"
                />
              </label>
            )}

            {error && <div className="rounded-md bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger">{error}</div>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => (setOpen(false), setTyped(''), setError(null))}
                className="h-8 cursor-pointer rounded-md border border-line-strong px-3 text-[12.5px] text-muted"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={blocked || pending}
                onClick={() =>
                  startTransition(async () => {
                    try {
                      await onConfirm()
                      setOpen(false)
                      setTyped('')
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ')
                    }
                  })
                }
                className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-semibold text-on-solid disabled:cursor-not-allowed disabled:opacity-50 ${
                  danger ? 'bg-danger' : 'bg-accent'
                }`}
              >
                {pending ? 'กำลังทำ…' : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
