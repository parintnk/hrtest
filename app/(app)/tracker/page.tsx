import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { SOURCE_LABEL, STAGE_LABEL, STAGES, STALE_DAYS, type Stage } from '@/lib/types'
import { Board, type Card } from './board'
import { Pagination, PAGE_SIZE } from '@/components/pagination'
import { ApplicantTable } from './table'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

type Search = {
  job?: string
  source?: string
  stage?: string
  view?: string
  page?: string
  q?: string
}

/** ตัดอักขระที่ทำให้ filter string ของ PostgREST เพี้ยน — ค้นชื่อคนไม่ต้องใช้ตัวพวกนี้อยู่แล้ว */
const cleanQuery = (raw: string) => raw.replace(/[,()"'\\%*]/g, ' ').trim().slice(0, 60)

export default async function TrackerPage({ searchParams }: { searchParams: Promise<Search> }) {
  const filters = await searchParams
  const view = filters.view === 'table' ? 'table' : 'board'
  const page = Math.max(1, Number(filters.page ?? 1) || 1)
  const sources = filters.source ? filters.source.split(',').filter(Boolean) : []
  const q = cleanQuery(filters.q ?? '')
  const supabase = await createClient()

  const { data: jobs } = await supabase.from('jobs').select('id, title').order('created_at')

  let query = supabase
    .from('applications')
    .select(
      'id, candidate_id, job_id, stage, source, reject_reason, applied_at, updated_at, candidates!inner(id, full_name, email, phone, current_title, primary_source), jobs(title)',
      { count: 'exact' },
    )
    .order('updated_at', { ascending: false })

  if (filters.job) query = query.eq('job_id', filters.job)
  if (filters.stage) query = query.eq('stage', filters.stage)
  if (sources.length) query = query.in('source', sources)
  // !inner ข้างบนทำให้ filter ที่ candidates ตัดแถวของ applications ตามไปด้วย
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: 'candidates' })

  // board ต้องเห็นทุกใบถึงจะเป็น kanban ที่ใช้งานได้ — แบ่งหน้าเฉพาะ table view
  if (view === 'table') query = query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)

  const [{ data: applications, count: matched }, { count: total }] = await Promise.all([
    query,
    supabase.from('applications').select('id', { count: 'exact', head: true }),
  ])

  const rows = applications ?? []
  const candidateIds = rows.map((row) => row.candidate_id)

  const [{ data: screenings }, { data: interviews }] = await Promise.all([
    candidateIds.length
      ? supabase
          .from('screenings')
          .select('id, candidate_id, job_id, overall_score, created_at')
          .eq('kind', 'cv_screen')
          .in('candidate_id', candidateIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    rows.length
      ? supabase
          .from('interviews')
          .select('application_id, starts_at, status')
          .in('application_id', rows.map((row) => row.id))
          .in('status', ['scheduled', 'rescheduled'])
      : Promise.resolve({ data: [] }),
  ])

  const latestScreening = new Map<string, { id: string; score: number | null }>()
  for (const row of screenings ?? []) {
    const key = `${row.candidate_id}:${row.job_id}`
    if (!latestScreening.has(key)) latestScreening.set(key, { id: row.id, score: row.overall_score })
  }
  const interviewOf = new Map((interviews ?? []).map((i) => [i.application_id, i]))

  const now = Date.now()
  const cards: Card[] = rows.map((row) => {
    const candidate = row.candidates as unknown as {
      id: string
      full_name: string
      email: string | null
      phone: string | null
      current_title: string | null
      primary_source: string | null
    }
    const job = row.jobs as unknown as { title: string }
    const screening = latestScreening.get(`${row.candidate_id}:${row.job_id}`)
    const interview = interviewOf.get(row.id)
    return {
      applicationId: row.id,
      candidateId: row.candidate_id,
      name: candidate?.full_name ?? '—',
      title: candidate?.current_title ?? null,
      email: candidate?.email ?? null,
      phone: candidate?.phone ?? null,
      jobTitle: job?.title ?? '',
      stage: row.stage as Stage,
      source: row.source ?? candidate?.primary_source ?? null,
      rejectReason: row.reject_reason,
      score: screening?.score != null ? Number(screening.score) : null,
      screeningId: screening?.id ?? null,
      appliedAt: row.applied_at,
      daysInStage: Math.floor((now - new Date(row.updated_at).getTime()) / 86_400_000),
      interviewAt: interview?.starts_at ?? null,
    }
  })

  const selectedJob = jobs?.find((job) => job.id === filters.job)
  const qs = (patch: Partial<Search>) => {
    const next = new URLSearchParams()
    // เปลี่ยน filter แล้วต้องกลับหน้า 1 เสมอ ไม่งั้นค้างอยู่หน้าที่ไม่มีข้อมูลแล้ว
    const merged = { ...filters, page: undefined, ...patch }
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, String(value))
    const s = next.toString()
    return s ? `/tracker?${s}` : '/tracker'
  }

  const activeCount = (filters.job ? 1 : 0) + (filters.stage ? 1 : 0) + sources.length + (q ? 1 : 0)

  return (
    <>
      <PageHeader
        title="ติดตามผู้สมัคร"
        description="ลากบัตรข้าม column เพื่อย้าย stage · เปลี่ยนเป็น Table เพื่อแก้ข้อมูลรายคน"
        actions={
          <div className="flex items-center gap-3">
            <span className="text-[12.5px] text-muted">
              <span className="font-mono font-semibold text-ink">{matched ?? cards.length}</span>
              {activeCount > 0 && <span className="text-faint"> / {total ?? cards.length}</span>} ใบสมัคร
            </span>
            <div className="flex h-8 overflow-hidden rounded-lg border border-line-strong">
              {(['board', 'table'] as const).map((mode) => (
                <Link
                  key={mode}
                  href={qs({ view: mode })}
                  className={`flex items-center px-3 text-[12.5px] no-underline transition ${
                    view === mode
                      ? 'bg-accent font-semibold text-on-solid'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  {mode === 'board' ? 'Board' : 'Table'}
                </Link>
              ))}
            </div>
          </div>
        }
      >
      {/* แถบ filter: เห็นตัวเลือกทั้งหมดพร้อมสถานะที่เลือกอยู่ ไม่ต้องเปิด dropdown เดาว่ามีอะไรบ้าง */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-line bg-subtle px-2.5 py-2">
        {/* form GET ธรรมดา — ไม่ต้องใช้ JS และ URL ที่ได้ก็แชร์/bookmark ต่อได้ */}
        <form action="/tracker" className="relative flex items-center">
          {Object.entries({ ...filters, q: undefined, page: undefined }).map(
            ([key, value]) => value && <input key={key} type="hidden" name={key} value={String(value)} />,
          )}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className="pointer-events-none absolute left-2.5 text-faint"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="ค้นชื่อ / อีเมล"
            aria-label="ค้นหาผู้สมัครจากชื่อหรืออีเมล"
            className="h-7 w-52 rounded-md border border-line-strong bg-card pr-2 pl-8 text-[12.5px] placeholder:text-faint focus:border-accent"
          />
        </form>

        <Divider />

        <FilterMenu label="ตำแหน่ง" value={selectedJob?.title ?? 'ทุกตำแหน่ง'} on={!!filters.job}>
          <MenuItem href={qs({ job: undefined })} label="ทุกตำแหน่ง" active={!filters.job} />
          {(jobs ?? []).map((job) => (
            <MenuItem
              key={job.id}
              href={qs({ job: job.id })}
              label={job.title}
              active={filters.job === job.id}
            />
          ))}
        </FilterMenu>

        <Divider />

        {/* board โชว์ stage เป็น column อยู่แล้ว — pill ชุดนี้จึงมีเฉพาะ table (หรือตอนที่ filter ค้างอยู่) */}
        {(view === 'table' || filters.stage) && (
          <>
            <GroupLabel>Stage</GroupLabel>
            <Pill href={qs({ stage: undefined })} label="ทั้งหมด" active={!filters.stage} />
            {STAGES.map((stage) => (
              <Pill
                key={stage}
                href={qs({ stage: filters.stage === stage ? undefined : stage })}
                label={STAGE_LABEL[stage]}
                active={filters.stage === stage}
                tone={STAGE_TONE[stage]}
              />
            ))}
            <Divider />
          </>
        )}

        <GroupLabel>แหล่งที่มา</GroupLabel>
        {Object.entries(SOURCE_LABEL).map(([key, label]) => {
          const on = sources.includes(key)
          return (
            <Pill
              key={key}
              href={qs({
                source: (on ? sources.filter((s) => s !== key) : [...sources, key]).join(',') || undefined,
              })}
              label={label}
              active={on}
              check
            />
          )
        })}

        <div className="flex-1" />

        {view === 'board' && (
          <span className="flex items-center gap-1.5 pr-1 text-[12px] text-faint">
            <span className="inline-block size-2.5 rounded-[3px] border border-warn bg-warn-soft" />
            ค้างเกิน {STALE_DAYS} วัน
          </span>
        )}
        {activeCount > 0 && (
          <Link
            href={qs({ job: undefined, stage: undefined, source: undefined, q: undefined, page: undefined })}
            className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-semibold text-danger no-underline transition hover:bg-danger-soft"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
            ล้าง filter ({activeCount})
          </Link>
        )}
      </div>
      </PageHeader>

      {view === 'board' ? (
        <Board cards={cards} />
      ) : (
        <>
          <ApplicantTable cards={cards} jobs={jobs ?? []} defaultJobId={filters.job ?? jobs?.[0]?.id ?? ''} />
          <div className="mx-auto max-w-[1440px] px-4 pb-5 lg:px-6">
            <div className="rounded-lg border border-line bg-card">
              <Pagination page={page} total={matched ?? 0} params={{ ...filters, page: undefined }} />
            </div>
          </div>
        </>
      )}
    </>
  )
}

const STAGE_TONE: Partial<Record<Stage, 'good' | 'danger'>> = { hired: 'good', rejected: 'danger' }

const PILL_ON = {
  accent: 'border-accent bg-accent text-on-solid',
  good: 'border-good bg-good text-on-solid',
  danger: 'border-danger bg-danger text-on-solid',
} as const

/** ปุ่ม filter หนึ่งตัว — สถานะ "เลือกอยู่" อ่านได้จากสีทึบ ไม่ต้องเดา */
function Pill({
  href,
  label,
  active,
  tone = 'accent',
  check = false,
}: {
  href: string
  label: string
  active: boolean
  tone?: keyof typeof PILL_ON
  check?: boolean
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`flex h-7 items-center gap-1 rounded-md border px-2.5 text-[12.5px] no-underline transition ${
        active
          ? `${PILL_ON[tone]} font-semibold`
          : 'border-line-strong bg-card text-muted hover:border-accent hover:text-accent'
      }`}
    >
      {check && active && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M5 13l4 4L19 7" />
        </svg>
      )}
      {label}
    </Link>
  )
}

/** ตำแหน่งงานมีได้ไม่จำกัด เลยใช้ dropdown แทน pill — แต่โชว์ค่าที่เลือกอยู่บนหน้าปุ่มเสมอ */
function FilterMenu({
  label,
  value,
  on,
  children,
}: {
  label: string
  value: string
  on: boolean
  children: React.ReactNode
}) {
  return (
    <details className="group relative">
      <summary
        className={`flex h-7 cursor-pointer list-none items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] transition ${
          on ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong bg-card text-muted hover:border-accent'
        }`}
      >
        <span className="text-faint">{label}</span>
        <span className="max-w-40 truncate font-semibold">{value}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="transition group-open:rotate-180"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="absolute top-8 left-0 z-20 flex w-64 flex-col gap-0.5 rounded-lg border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
        {children}
      </div>
    </details>
  )
}

function MenuItem({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] no-underline transition ${
        active ? 'bg-accent-soft font-semibold text-accent' : 'text-ink hover:bg-subtle'
      }`}
    >
      <span className="truncate">{label}</span>
      {active && (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M5 13l4 4L19 7" />
        </svg>
      )}
    </Link>
  )
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <span className="pl-0.5 text-[11.5px] font-semibold tracking-[0.04em] text-faint">{children}</span>
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-line-strong" />
}
