'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { approveCandidates, rejectCandidate } from './actions'
import { SubmitButton } from '@/components/submit-button'
import { ScrapeMoreButton } from './search-controls'
import { SOURCE_LABEL } from '@/lib/types'

export type RankedItem = {
  candidateId: string
  name: string
  title: string | null
  company: string | null
  years: number | null
  location: string | null
  skills: string[]
  summary: string | null
  score: number
  confidence: string
  whyFit: string[]
  gaps: string[]
  model: string
  promptVersion: string
  rankedAt: string
  source: string
  sourceUrl: string | null
  isSample: boolean
  stage: string | null
}

type Props = {
  jobId: string
  items: RankedItem[]
  totalRanked: number
  totalProfiles: number
  skippedCount: number
  belowBar: number
  goodEnough: number
  enough: number
  minScore: number
  hasCriteria: boolean
  fixtureSources: string[]
  lastScrape: { status: string; profiles_found: number; error: string | null } | null
}

const CONFIDENCE: Record<string, { label: string; className: string }> = {
  high: { label: 'ความมั่นใจสูง', className: 'text-faint' },
  medium: { label: 'ความมั่นใจปานกลาง', className: 'text-warn' },
  low: { label: 'ความมั่นใจต่ำ', className: 'text-danger' },
}

export function Results(props: Props) {
  const { jobId, items, totalProfiles, belowBar, goodEnough, enough, minScore, hasCriteria } = props
  const [selected, setSelected] = useState<string[]>([])
  const [busy, startTransition] = useTransition()
  const router = useRouter()

  const selectable = items.filter((i) => !i.stage)

  const act = (fn: () => Promise<void>) =>
    startTransition(async () => {
      await fn()
      setSelected([])
      router.refresh()
    })

  const approve = (ids: string[]) =>
    act(async () => {
      const fd = new FormData()
      fd.set('job_id', jobId)
      ids.forEach((id) => fd.append('candidate_id', id))
      await approveCandidates(fd)
    })

  const reject = (ids: string[]) =>
    act(async () => {
      for (const id of ids) {
        const fd = new FormData()
        fd.set('job_id', jobId)
        fd.set('candidate_id', id)
        await rejectCandidate(fd)
      }
    })

  if (!hasCriteria) {
    return (
      <EmptyPanel
        title="เริ่มจากเกณฑ์ก่อน"
        body="วาง JD ทางซ้ายแล้วกด “วิเคราะห์ใหม่” ระบบจะสกัดเกณฑ์ให้ แก้ได้ก่อนค้นหา"
      />
    )
  }

  if (!items.length) {
    return (
      <EmptyPanel
        title="ยังไม่มีผลการจัดอันดับ"
        body={
          props.lastScrape?.status === 'failed'
            ? `ค้นหารอบล่าสุดไม่สำเร็จ: ${props.lastScrape.error ?? 'ไม่ทราบสาเหตุ'}`
            : 'กด “ค้นหาผู้สมัคร” ทางซ้าย ระบบจะจัดอันดับคนในฐานข้อมูลก่อน แล้วค่อยไปหาเพิ่มจากภายนอกถ้ายังไม่พอ'
        }
        action={<ScrapeMoreButton jobId={jobId} />}
      />
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line bg-card px-3.5 py-2">
        <div className="text-[13.5px] font-semibold">ผลลัพธ์ {items.length} คน</div>
        <div className="text-[12.5px] text-faint">
          จาก {totalProfiles} โปรไฟล์ในระบบ · เรียงตาม match score
        </div>
        {props.fixtureSources.length > 0 && (
          <span
            title="แหล่งเหล่านี้ยังใช้ fixtures/*.json — โปรไฟล์ที่ได้จึงเป็นข้อมูลตัวอย่าง ลิงก์ต้นทางเปิดไม่ได้"
            className="rounded border border-dashed border-warn bg-warn-soft px-1.5 py-px text-[11.5px] text-warn"
          >
            โหมดตัวอย่าง: {props.fixtureSources.map((s) => SOURCE_LABEL[s] ?? s).join(', ')}
          </span>
        )}
        <div className="flex-1" />
        <div className={`text-[12.5px] ${goodEnough >= enough ? 'text-accent' : 'text-warn'}`}>
          คะแนน ≥ 7: {goodEnough}/{enough} คน
        </div>
        <div className="h-4 w-px bg-line" />
        <div className="text-[12.5px] text-muted">คะแนน ≥ {minScore.toFixed(1)}</div>
        <div className="h-4 w-px bg-line" />
        <button
          type="button"
          onClick={() => setSelected(selected.length ? [] : selectable.map((i) => i.candidateId))}
          className="cursor-pointer text-[12.5px] font-semibold text-accent"
        >
          {selected.length ? 'ยกเลิกการเลือก' : 'เลือกทั้งหมด'}
        </button>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-accent bg-accent-soft px-3.5 py-2">
          <div className="text-[13px] font-semibold text-accent">เลือกไว้ {selected.length} คน</div>
          <div className="flex-1" />
          <button
            type="button"
            disabled={busy}
            onClick={() => approve(selected)}
            className="h-[26px] cursor-pointer rounded-md bg-accent px-2.5 text-[12.5px] font-semibold text-on-solid disabled:opacity-60"
          >
            อนุมัติทั้ง {selected.length} คนเข้า Screening
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => reject(selected)}
            className="h-[26px] cursor-pointer rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] text-muted disabled:opacity-60"
          >
            ไม่ผ่านทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => setSelected([])}
            className="cursor-pointer text-[12.5px] text-muted"
          >
            ยกเลิกการเลือก
          </button>
        </div>
      )}

      {items.map((item) => (
        <CandidateCard
          key={item.candidateId}
          jobId={jobId}
          item={item}
          checked={selected.includes(item.candidateId)}
          onToggle={() =>
            setSelected((prev) =>
              prev.includes(item.candidateId)
                ? prev.filter((id) => id !== item.candidateId)
                : [...prev, item.candidateId],
            )
          }
        />
      ))}

      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-line-strong bg-card px-[18px] py-4">
        <div className="flex size-[34px] flex-none items-center justify-center rounded-md border border-line bg-subtle">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-faint" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </div>
        <div className="flex flex-1 flex-col gap-0.5">
          <div className="text-[14px] font-semibold">
            {goodEnough >= enough ? 'ได้คนพอสำหรับรอบนี้แล้ว' : 'ยังได้คนไม่พอตามเกณฑ์'}
          </div>
          <div className="text-[12.5px] text-muted text-pretty">
            {belowBar > 0
              ? `อีก ${belowBar} คนที่ประเมินแล้วได้คะแนนต่ำกว่า ${minScore.toFixed(1)} — ถ้าอยากได้เพิ่ม ลองผ่อนเกณฑ์ “ทักษะที่ต้องมี” หรือค้นจากแหล่งภายนอก`
              : 'ทุกคนที่ประเมินแล้วผ่านเกณฑ์คะแนน — ถ้าอยากได้ตัวเลือกมากขึ้น ค้นจากแหล่งภายนอกเพิ่มได้'}
            {props.skippedCount > 0 &&
              ` · ข้าม ${props.skippedCount} โพสต์ที่ไม่ใช่คนหางาน (โฆษณา/ประกาศรับสมัคร)`}
            {props.fixtureSources.length > 0 &&
              ` · ${props.fixtureSources.map((s) => SOURCE_LABEL[s] ?? s).join(', ')} ยังใช้ข้อมูลตัวอย่างอยู่`}
          </div>
        </div>
        <ScrapeMoreButton jobId={jobId} />
      </div>
    </>
  )
}

function CandidateCard({
  jobId,
  item,
  checked,
  onToggle,
}: {
  jobId: string
  item: RankedItem
  checked: boolean
  onToggle: () => void
}) {
  const [open, setOpen] = useState(false)
  const filled = Math.max(0, Math.min(5, Math.round(item.score / 2)))
  const confidence = CONFIDENCE[item.confidence] ?? CONFIDENCE.medium
  const completeness = Math.round(
    ([item.title, item.company, item.years, item.location, item.skills.length || null, item.summary].filter(
      Boolean,
    ).length /
      6) *
      100,
  )

  return (
    <div
      className={`flex flex-col rounded-lg border bg-card transition-shadow hover:shadow-[var(--shadow-lift)] ${
        checked ? 'border-accent shadow-[0_0_0_1px_var(--color-accent)]' : 'border-line'
      }`}
    >
      <div className="flex items-start gap-2.5 px-4 py-3.5">
        {item.stage ? (
          <span className="mt-0.5 size-3.5 flex-none" />
        ) : (
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`เลือก ${item.name}`}
            className="mt-0.5 size-3.5 flex-none cursor-pointer accent-[var(--accent)]"
          />
        )}

        <div className="flex size-[34px] flex-none items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">
          {item.name.slice(0, 2)}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold">{item.name}</span>
            <span className="text-[12px] text-muted">
              {[item.title, item.company, item.years != null ? `${item.years} ปี` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {item.stage && (
              <span className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                อยู่ใน pipeline แล้ว · {item.stage}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {item.sourceUrl && !item.isSample ? (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded border border-line-strong bg-subtle px-1.5 py-px text-[11.5px] text-accent no-underline"
              >
                {SOURCE_LABEL[item.source] ?? item.source}
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M8 16L16 8M10 8h6v6" />
                </svg>
              </a>
            ) : item.sourceUrl && item.isSample ? (
              // โหมด fixture: URL เป็นของสมมติ อย่าทำให้ดูเหมือนลิงก์จริง
              <span
                title={`ข้อมูลตัวอย่างจาก fixtures — URL ที่บันทึกไว้คือ ${item.sourceUrl}`}
                className="rounded border border-dashed border-line-strong bg-subtle px-1.5 py-px text-[11.5px] text-muted"
              >
                {SOURCE_LABEL[item.source] ?? item.source} · ตัวอย่าง
              </span>
            ) : (
              <span className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                {SOURCE_LABEL[item.source] ?? item.source}
              </span>
            )}
            {item.location && (
              <span className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                {item.location}
              </span>
            )}
          </div>
        </div>

        <div className="flex w-[150px] flex-none flex-col items-end gap-1.5">
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-[26px]/[1] font-semibold">{item.score.toFixed(1)}</span>
            <span className="text-[12px] text-faint">/10</span>
          </div>
          <div className="flex w-full gap-0.5">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className={`h-[5px] flex-1 rounded-[1px] ${i < filled ? 'bg-accent' : 'bg-line'}`} />
            ))}
          </div>
          <div className={`text-[11.5px] ${confidence.className}`}>
            {confidence.label} · ข้อมูลครบ {completeness}%
          </div>
        </div>
      </div>

      <div className="grid gap-3 px-3.5 pb-3 md:grid-cols-2">
        <div className="flex flex-col gap-1.5 rounded-r-md border-l-2 border-accent bg-accent-soft px-2.5 py-2">
          <div className="text-[11.5px] font-semibold tracking-[0.03em] text-accent">ทำไมเหมาะ · จาก AI</div>
          {item.whyFit.length ? (
            item.whyFit.map((line, i) => (
              <div key={i} className="text-[13.5px]/[1.6] text-pretty">
                • {line}
              </div>
            ))
          ) : (
            <div className="text-[12.5px] text-muted">— ไม่มีข้อมูล</div>
          )}
        </div>
        <div className="flex flex-col gap-1.5 rounded-r-md border-l-2 border-warn bg-warn-soft px-2.5 py-2">
          <div className="text-[11.5px] font-semibold tracking-[0.03em] text-warn">จุดที่ยังขาด</div>
          {item.gaps.length ? (
            item.gaps.map((line, i) => (
              <div key={i} className="text-[13.5px]/[1.6] text-pretty">
                • {line}
              </div>
            ))
          ) : (
            <div className="text-[12.5px] text-muted">— ไม่พบจุดที่ขาดจากข้อมูลที่มี</div>
          )}
        </div>
      </div>

      {open && (
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3.5">
          {item.summary && <div className="text-[13.5px]/[1.6] text-muted text-pretty">{item.summary}</div>}
          <div className="flex flex-wrap gap-1.5">
            {item.skills.map((skill) => (
              <span key={skill} className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-subtle px-3.5 py-2">
        <div className="text-[11.5px] text-faint">
          ประเมินโดย {item.model} · {item.promptVersion} ·{' '}
          {new Date(item.rankedAt).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}{' '}
          — ตรวจสอบก่อนตัดสินใจ
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="h-7 cursor-pointer rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] text-muted"
        >
          {open ? 'ย่อรายละเอียด' : 'ดูรายละเอียด'}
        </button>
        {!item.stage && (
          <>
            {/* form จริง ไม่ใช่ onClick — ทำงานได้แม้ JS ยังไม่ hydrate */}
            <form action={rejectCandidate}>
              <input type="hidden" name="job_id" value={jobId} />
              <input type="hidden" name="candidate_id" value={item.candidateId} />
              <SubmitButton
                className="h-7 rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] text-muted"
                pendingText="กำลังบันทึก…"
              >
                ไม่ผ่าน
              </SubmitButton>
            </form>
            <form action={approveCandidates}>
              <input type="hidden" name="job_id" value={jobId} />
              <input type="hidden" name="candidate_id" value={item.candidateId} />
              <SubmitButton
                className="flex h-7 items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12.5px] font-semibold text-on-solid"
                pendingText="กำลังอนุมัติ…"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12.5l4.5 4.5L19 7" />
                </svg>
                อนุมัติเข้า Screening
              </SubmitButton>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

function EmptyPanel({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-line-strong bg-card px-[18px] py-6">
      <div className="flex flex-1 flex-col gap-1">
        <div className="text-[14px] font-semibold">{title}</div>
        <div className="text-[12.5px] text-muted text-pretty">{body}</div>
      </div>
      {action}
    </div>
  )
}
