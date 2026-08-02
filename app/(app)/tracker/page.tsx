import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { SOURCE_LABEL, STAGES, STALE_DAYS, type Stage } from '@/lib/types'
import { Board, type Card } from './board'
import { Pagination, PAGE_SIZE } from '@/components/pagination'
import { ApplicantTable } from './table'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

type Search = { job?: string; source?: string; stage?: string; view?: string; page?: string }

export default async function TrackerPage({ searchParams }: { searchParams: Promise<Search> }) {
  const filters = await searchParams
  const view = filters.view === 'table' ? 'table' : 'board'
  const page = Math.max(1, Number(filters.page ?? 1) || 1)
  const sources = filters.source ? filters.source.split(',').filter(Boolean) : []
  const supabase = await createClient()

  const { data: jobs } = await supabase.from('jobs').select('id, title').order('created_at')

  let query = supabase
    .from('applications')
    .select(
      'id, candidate_id, job_id, stage, source, reject_reason, applied_at, updated_at, candidates(id, full_name, email, phone, current_title, primary_source), jobs(title)',
      { count: 'exact' },
    )
    .order('updated_at', { ascending: false })

  if (filters.job) query = query.eq('job_id', filters.job)
  if (filters.stage) query = query.eq('stage', filters.stage)
  if (sources.length) query = query.in('source', sources)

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
    const merged = { ...filters, ...patch }
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, String(value))
    const s = next.toString()
    return s ? `/tracker?${s}` : '/tracker'
  }

  return (
    <>
      <PageHeader
        title="ติดตามผู้สมัคร"
        description="ลากบัตรข้าม column เพื่อย้าย stage · เปลี่ยนเป็น Table เพื่อแก้ข้อมูลรายคน"
      >
      <div className="flex flex-wrap items-center gap-2">
        {selectedJob && (
          <Chip href={qs({ job: undefined })} label={`ตำแหน่ง: ${selectedJob.title}`} />
        )}
        {sources.map((source) => (
          <Chip
            key={source}
            href={qs({ source: sources.filter((s) => s !== source).join(',') || undefined })}
            label={`แหล่งที่มา: ${SOURCE_LABEL[source] ?? source}`}
          />
        ))}
        {filters.stage && <Chip href={qs({ stage: undefined })} label={`Stage: ${filters.stage}`} />}

        <details className="relative">
          <summary className="flex h-7 cursor-pointer list-none items-center gap-1.5 rounded-md border border-dashed border-line-strong px-2.5 text-[12.5px] text-faint">
            + เพิ่ม filter
          </summary>
          <div className="absolute top-8 left-0 z-10 flex w-64 flex-col gap-2 rounded-md border border-line bg-card p-3 shadow-lg">
            <FilterGroup title="ตำแหน่ง">
              {(jobs ?? []).map((job) => (
                <Link key={job.id} href={qs({ job: job.id })} className="text-[12.5px] no-underline">
                  {job.title}
                </Link>
              ))}
            </FilterGroup>
            <FilterGroup title="แหล่งที่มา">
              {Object.entries(SOURCE_LABEL).map(([key, label]) => (
                <Link
                  key={key}
                  href={qs({ source: [...new Set([...sources, key])].join(',') })}
                  className="text-[12.5px] no-underline"
                >
                  {label}
                </Link>
              ))}
            </FilterGroup>
            <FilterGroup title="Stage">
              {STAGES.map((stage) => (
                <Link key={stage} href={qs({ stage })} className="text-[12.5px] no-underline">
                  {stage}
                </Link>
              ))}
            </FilterGroup>
          </div>
        </details>

        {(filters.job || filters.stage || sources.length > 0) && (
          <Link href="/tracker" className="pl-0.5 text-[12.5px] font-semibold no-underline">
            ล้าง filter ทั้งหมด
          </Link>
        )}
        <span className="text-[12.5px] text-faint">
          แสดง {matched ?? cards.length} จาก {total ?? cards.length} ใบสมัคร
        </span>

        <div className="flex-1" />

        <span className="flex items-center gap-1.5 text-[12px] text-faint">
          <span className="inline-block size-2 rounded-[2px] border border-warn bg-warn-soft" />
          ค้างเกิน {STALE_DAYS} วัน
        </span>

        <div className="flex h-7 overflow-hidden rounded-md border border-line-strong">
          <Link
            href={qs({ view: 'board' })}
            className={`flex items-center gap-1.5 px-2.5 text-[12.5px] no-underline ${
              view === 'board' ? 'bg-accent font-semibold text-white' : 'text-muted'
            }`}
          >
            Board
          </Link>
          <Link
            href={qs({ view: 'table' })}
            className={`flex items-center gap-1.5 px-2.5 text-[12.5px] no-underline ${
              view === 'table' ? 'bg-accent font-semibold text-white' : 'text-muted'
            }`}
          >
            Table
          </Link>
        </div>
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

function Chip({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex h-7 items-center gap-1.5 rounded-md border border-accent bg-accent-soft px-2.5 text-[12.5px] font-semibold text-accent no-underline"
    >
      {label}
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </Link>
  )
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">{title}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">{children}</div>
    </div>
  )
}
