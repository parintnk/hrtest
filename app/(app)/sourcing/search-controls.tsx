'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveCriteria, rankCandidates, saveAndRank } from './actions'
import { SOURCE_LABEL, SOURCES, type Source } from '@/lib/types'
import { StepProgress, Spinner } from '@/components/progress'
import { useToast } from '@/components/toast'

/** ยิง scrape job แล้ว poll สถานะทุก 2 วินาที (BUILD_SPEC ข้อ 8) */
async function runScrape(
  jobId: string,
  sources: Source[],
  onTick: (seconds: number) => void,
): Promise<number> {
  const res = await fetch('/api/scrape', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ job_id: jobId, sources }),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'เริ่มงานค้นหาไม่สำเร็จ')

  const { id } = (await res.json()) as { id: string }

  for (let tick = 0; tick < 150; tick++) {
    await new Promise((r) => setTimeout(r, 2000))
    const status = await fetch(`/api/scrape/${id}`, { cache: 'no-store' }).then((r) => r.json())
    if (status.status === 'done') return status.profiles_found as number
    if (status.status === 'failed') throw new Error(status.error ?? 'ค้นหาไม่สำเร็จ')
    onTick(tick * 2)
  }
  throw new Error('ค้นหานานเกินไป ลองใหม่อีกครั้ง')
}

const STEPS = ['บันทึกเกณฑ์', 'เริ่มงานค้นหา', 'ดึงโปรไฟล์จากแหล่งภายนอก', 'ให้ AI จัดอันดับ', 'เสร็จแล้ว']

function useSourcingRun(jobId: string) {
  const router = useRouter()
  const toast = useToast()
  const [step, setStep] = useState<number | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<number | undefined>()
  const [, startTransition] = useTransition()

  const run = async (sources: Source[], form?: HTMLFormElement | null) => {
    setStartedAt(Date.now())
    try {
      setStep(0)
      setNote(sources.length ? `แหล่งที่เลือก: ${sources.map((s) => SOURCE_LABEL[s]).join(' · ')}` : null)
      if (form) await saveCriteria(new FormData(form))

      let found = 0
      if (sources.length) {
        setStep(1)
        setStep(2)
        found = await runScrape(jobId, sources, (seconds) =>
          setNote(`กำลังดึงจาก ${sources.map((s) => SOURCE_LABEL[s]).join(' · ')} — ผ่านไป ${seconds} วิ`),
        )
        setNote(`พบโปรไฟล์ใหม่ ${found} รายการ`)
      }

      setStep(3)
      setNote('AI กำลังให้คะแนนทีละ 10 คน อ้างอิงข้อมูลจริงของแต่ละคน')
      const fd = new FormData()
      fd.set('job_id', jobId)
      await rankCandidates(fd)

      setStep(4)
      toast(
        'success',
        'จัดอันดับเสร็จแล้ว',
        sources.length ? `เพิ่มโปรไฟล์ใหม่ ${found} รายการ และให้คะแนนผู้สมัครใหม่ทั้งหมด` : 'ให้คะแนนผู้สมัครในฐานข้อมูลใหม่แล้ว',
      )
      startTransition(() => router.refresh())
      setTimeout(() => (setStep(null), setNote(null)), 800)
    } catch (e) {
      setStep(null)
      setNote(null)
      toast('error', 'ค้นหาไม่สำเร็จ', e instanceof Error ? e.message : 'เกิดข้อผิดพลาดที่ไม่รู้จัก')
    }
  }

  return { run, step, note, startedAt, busy: step !== null }
}

export function SearchButton({ jobId }: { jobId: string }) {
  const [sources, setSources] = useState<Source[]>([])
  const { run, step, note, startedAt, busy } = useSourcingRun(jobId)

  const toggle = (source: Source) =>
    setSources((prev) => (prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]))

  return (
    <>
      <fieldset className="flex flex-col gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-2">
        <legend className="px-1 text-[11.5px] font-semibold tracking-[0.04em] text-faint">ค้นจากแหล่ง</legend>
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12.5px] text-muted">
          <label className="flex items-center gap-1.5 text-faint">
            <input type="checkbox" checked disabled className="size-3.5 accent-[var(--accent)]" />
            ฐานข้อมูลเดิม (ค้นก่อนเสมอ)
          </label>
          {SOURCES.map((source) => (
            <label key={source} className="flex cursor-pointer items-center gap-1.5 py-0.5 hover:text-ink">
              <input
                type="checkbox"
                checked={sources.includes(source)}
                onChange={() => toggle(source)}
                disabled={busy}
                className="size-3.5 accent-[var(--accent)]"
              />
              {SOURCE_LABEL[source]}
            </label>
          ))}
        </div>
      </fieldset>

      {step !== null && <StepProgress steps={STEPS} current={step} startedAt={startedAt} note={note ?? undefined} />}

      {/* JS ทำงาน: onClick คุมทั้ง scrape + rank เอง / JS ยังไม่พร้อม: form submit ไป saveAndRank ตามปกติ */}
      <button
        type="submit"
        formAction={saveAndRank}
        disabled={busy}
        onClick={(e) => {
          e.preventDefault()
          run(sources, e.currentTarget.form)
        }}
        className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-accent text-[14px] font-semibold text-on-solid transition hover:bg-accent-ink active:scale-[0.99] disabled:cursor-progress disabled:opacity-70"
      >
        {busy ? (
          <Spinner className="size-3.5 text-on-solid" />
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        )}
        {busy ? 'กำลังค้นหา…' : 'ค้นหาผู้สมัคร'}
      </button>

      {!busy && (
        <div className="text-center text-[11.5px] text-faint">
          {sources.length
            ? 'ค้นจากภายนอกใช้เวลาประมาณ 1–3 นาที · ทำงานต่อได้ระหว่างรอ'
            : 'ค้นจากฐานข้อมูลเดิม ใช้เวลาไม่กี่วินาที'}
        </div>
      )}
    </>
  )
}

export function ScrapeMoreButton({ jobId }: { jobId: string }) {
  const { run, step, note, startedAt, busy } = useSourcingRun(jobId)

  return (
    <div className="flex w-full flex-none flex-col items-end gap-1.5 sm:w-auto">
      <button
        type="button"
        disabled={busy}
        onClick={() => run([...SOURCES])}
        className="flex h-[30px] cursor-pointer flex-col justify-center rounded-md bg-accent px-2.5 text-on-solid transition hover:bg-accent-ink active:scale-[0.99] disabled:cursor-progress disabled:opacity-70"
      >
        <span className="flex items-center gap-1.5 text-[13.5px]/[1.2] font-semibold">
          {busy && <Spinner className="size-3 text-on-solid" />}
          {busy ? 'กำลังค้นหา…' : 'ค้นหาเพิ่มจากภายนอก'}
        </span>
        {!busy && <span className="text-[11.5px]/[1.2] opacity-85">LinkedIn · JobBKK · Facebook Group</span>}
      </button>
      {step !== null && (
        <div className="w-full sm:w-72">
          <StepProgress steps={STEPS} current={step} startedAt={startedAt} note={note ?? undefined} />
        </div>
      )}
    </div>
  )
}
