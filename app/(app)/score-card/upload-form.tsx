'use client'

import { useActionState, useEffect, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { screenCv, type ScreenState } from './actions'
import { IndeterminateBar, Spinner } from '@/components/progress'
import { useToast } from '@/components/toast'

type Option = { id: string; label: string }

export function UploadForm({ jobs, candidates }: { jobs: Option[]; candidates: Option[] }) {
  const [state, action] = useActionState<ScreenState, FormData>(screenCv, null)
  const toast = useToast()

  useEffect(() => {
    if (state?.error) toast('error', 'ประเมิน CV ไม่สำเร็จ', state.error)
  }, [state, toast])
  const [mode, setMode] = useState<'file' | 'text'>('file')
  const [fileName, setFileName] = useState<string | null>(null)

  return (
    <form action={action} className="flex flex-col rounded-lg border border-line bg-card">
      <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
        <div className="text-[13px] font-semibold">ประเมิน CV ด้วย AI</div>
        <div className="flex-1" />
        <div className="text-[11.5px] text-faint">PDF หรือวางข้อความก็ได้</div>
      </div>

      <div className="flex flex-col gap-3 px-4 py-3.5">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">ตำแหน่งที่สมัคร</span>
          <select
            name="job_id"
            required
            className="h-8 rounded-md border border-line-strong bg-card px-2 text-[13px] outline-none focus:border-accent"
          >
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">ผู้สมัคร</span>
          <select
            name="candidate_id"
            defaultValue=""
            className="h-8 rounded-md border border-line-strong bg-card px-2 text-[13px] outline-none focus:border-accent"
          >
            <option value="">— ให้ AI อ่านชื่อจาก CV แล้วจับคู่เอง —</option>
            {candidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-1.5 text-[12.5px]">
          {(['file', 'text'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`h-7 flex-1 cursor-pointer rounded-md border px-2 ${
                mode === value
                  ? 'border-accent bg-accent-soft font-semibold text-accent'
                  : 'border-line-strong bg-card text-muted'
              }`}
            >
              {value === 'file' ? 'อัปโหลด PDF' : 'วางข้อความ'}
            </button>
          ))}
        </div>

        {mode === 'file' ? (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-subtle px-3 py-6 text-center">
            <input
              type="file"
              name="cv_file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
            />
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-faint" strokeWidth="1.8">
              <path d="M6 3h8l4 4v14H6z" />
              <path d="M14 3v4h4" />
            </svg>
            <span className="text-[13px] font-semibold">{fileName ?? 'เลือกไฟล์ CV (PDF)'}</span>
            <span className="text-[11.5px] text-faint">ไฟล์สแกนที่เป็นรูปภาพจะอ่านไม่ได้ ให้วางข้อความแทน</span>
          </label>
        ) : (
          <textarea
            name="cv_text"
            rows={10}
            placeholder="วางเนื้อหา CV ทั้งหมดที่นี่…"
            className="w-full resize-y rounded-md border border-line-strong bg-subtle px-2.5 py-2 text-[13.5px]/[1.6] outline-none focus:border-accent"
          />
        )}

        {state?.error && (
          <div className="rounded-md bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger text-pretty">
            {state.error}
          </div>
        )}

        <Submit mode={mode} />
      </div>
    </form>
  )
}

function Submit({ mode }: { mode: 'file' | 'text' }) {
  const { pending } = useFormStatus()
  const [startedAt, setStartedAt] = useState<number | undefined>()

  useEffect(() => {
    if (pending) setStartedAt(Date.now())
  }, [pending])

  return (
    <>
      {pending && (
        <IndeterminateBar
          startedAt={startedAt}
          label={mode === 'file' ? 'อ่านไฟล์ → สกัดข้อความ → ให้ AI ประเมิน → บันทึก' : 'ให้ AI อ่าน CV ทั้งใบ → ให้คะแนน → บันทึก'}
        />
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-accent text-[14px] font-semibold text-on-solid transition hover:bg-accent-ink active:scale-[0.99] disabled:cursor-progress disabled:opacity-70"
      >
        {pending && <Spinner className="size-3.5 text-on-solid" />}
        {pending ? 'กำลังอ่านและประเมิน…' : 'ประเมิน CV'}
      </button>
      <div className="text-center text-[11.5px] text-faint">
        {pending ? 'AI อ่าน CV ทั้งใบ ใช้เวลาประมาณ 15–30 วินาที · อย่าปิดหน้านี้' : 'ผลจะถูกบันทึกไว้ เปิดดูย้อนหลังได้'}
      </div>
    </>
  )
}
