'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveCriteria, rankCandidates, saveAndRank } from './actions'
import { SOURCE_LABEL, SOURCES, type Source } from '@/lib/types'

/** ยิง scrape job แล้ว poll สถานะทุก 2 วินาที (BUILD_SPEC ข้อ 8) */
async function runScrape(jobId: string, sources: Source[], onStatus: (text: string) => void) {
  const res = await fetch('/api/scrape', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ job_id: jobId, sources }),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'เริ่มงานค้นหาไม่สำเร็จ')

  const { id } = (await res.json()) as { id: string }
  const labels = sources.map((s) => SOURCE_LABEL[s]).join(' · ')

  for (let tick = 0; tick < 150; tick++) {
    await new Promise((r) => setTimeout(r, 2000))
    const status = await fetch(`/api/scrape/${id}`, { cache: 'no-store' }).then((r) => r.json())
    if (status.status === 'done') return status.profiles_found as number
    if (status.status === 'failed') throw new Error(status.error ?? 'ค้นหาไม่สำเร็จ')
    onStatus(`กำลังดึงโปรไฟล์จาก ${labels}… (${tick * 2} วิ)`)
  }
  throw new Error('ค้นหานานเกินไป ลองใหม่อีกครั้ง')
}

function useSourcingRun(jobId: string) {
  const router = useRouter()
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const run = async (sources: Source[], form?: HTMLFormElement | null) => {
    setError(null)
    try {
      if (form) {
        setStatus('กำลังบันทึกเกณฑ์…')
        await saveCriteria(new FormData(form))
      }
      if (sources.length) {
        setStatus('กำลังเริ่มงานค้นหา…')
        const found = await runScrape(jobId, sources, setStatus)
        setStatus(`พบ ${found} โปรไฟล์ใหม่ กำลังให้ AI จัดอันดับ…`)
      } else {
        setStatus('กำลังให้ AI จัดอันดับผู้สมัครในฐานข้อมูล…')
      }
      const fd = new FormData()
      fd.set('job_id', jobId)
      await rankCandidates(fd)
      setStatus(null)
      startTransition(() => router.refresh())
    } catch (e) {
      setStatus(null)
      setError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด')
    }
  }

  return { run, status, error, busy: status !== null || isPending }
}

export function SearchButton({ jobId }: { jobId: string }) {
  const [sources, setSources] = useState<Source[]>([])
  const { run, status, error, busy } = useSourcingRun(jobId)

  const toggle = (source: Source) =>
    setSources((prev) => (prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]))

  return (
    <>
      <div className="flex flex-col gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-2">
        <div className="text-[10.5px] font-semibold tracking-[0.04em] text-faint">ค้นจากแหล่ง</div>
        <div className="flex flex-wrap gap-3 text-[11.5px] text-muted">
          <label className="flex items-center gap-1.5 text-faint">
            <input type="checkbox" checked disabled className="size-3 accent-[#2b4c7e]" />
            ฐานข้อมูลเดิม (ค้นก่อนเสมอ)
          </label>
          {SOURCES.map((source) => (
            <label key={source} className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={sources.includes(source)}
                onChange={() => toggle(source)}
                className="size-3 accent-[#2b4c7e]"
              />
              {SOURCE_LABEL[source]}
            </label>
          ))}
        </div>
      </div>

      {/* JS ทำงาน: onClick คุมทั้ง scrape + rank เอง / JS ยังไม่พร้อม: form submit ไป saveAndRank ตามปกติ */}
      <button
        type="submit"
        formAction={saveAndRank}
        disabled={busy}
        onClick={(e) => {
          e.preventDefault()
          run(sources, e.currentTarget.form)
        }}
        className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-accent text-[13px] font-semibold text-white transition hover:bg-accent-ink disabled:cursor-progress disabled:opacity-70"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        {busy ? 'กำลังค้นหา…' : 'ค้นหาผู้สมัคร'}
      </button>

      <div className="text-center text-[10.5px] text-faint">
        {status ?? (sources.length ? 'ค้นจากภายนอกใช้เวลาประมาณ 1–3 นาที · ทำงานต่อได้ระหว่างรอ' : 'ค้นจากฐานข้อมูลเดิม ใช้เวลาไม่กี่วินาที')}
      </div>
      {error && <div className="rounded-md bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger">{error}</div>}
    </>
  )
}

export function ScrapeMoreButton({ jobId }: { jobId: string }) {
  const { run, status, error, busy } = useSourcingRun(jobId)

  return (
    <div className="flex flex-none flex-col items-end gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => run([...SOURCES])}
        className="flex h-[30px] cursor-pointer flex-col justify-center rounded-md bg-accent px-2.5 text-white transition hover:bg-accent-ink disabled:cursor-progress disabled:opacity-70"
      >
        <span className="text-[11.5px]/[1.2] font-semibold">
          {busy ? 'กำลังค้นหา…' : 'ค้นหาเพิ่มจากภายนอก'}
        </span>
        <span className="text-[9.5px]/[1.2] opacity-85">LinkedIn · JobBKK · Facebook Group</span>
      </button>
      {status && <span className="text-[10.5px] text-faint">{status}</span>}
      {error && <span className="text-[10.5px] text-danger">{error}</span>}
    </div>
  )
}
