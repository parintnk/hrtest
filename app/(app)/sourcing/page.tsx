import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { usingFixtures } from '@/lib/sourcing/scrapers'
import { SOURCES } from '@/lib/types'
import type { JobCriteria } from '@/lib/ai/prompts/p1-jd-criteria'
import { extractCriteria, saveCriteria } from './actions'
import { Results, type RankedItem } from './results'
import { SearchButton } from './search-controls'
import { PendingReview, type PendingItem } from './pending-review'
import { SubmitButton } from '@/components/submit-button'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

/** เกณฑ์ตาม BUILD_SPEC: ต้องมีอย่างน้อย 5 คนที่คะแนน >= 7 ถึงจะถือว่าหาคนพอแล้ว */
const GOOD_SCORE = 7
const ENOUGH = 5
const SHOW_FROM = 6

export default async function SourcingPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>
}) {
  const { job: jobParam } = await searchParams
  const supabase = await createClient()

  const { data: jobs } = await supabase
    .from('jobs')
    .select('id, title, jd_text, criteria')
    .order('created_at', { ascending: true })

  const job = jobs?.find((j) => j.id === jobParam) ?? jobs?.[0]
  if (!job) {
    return <Empty title="ยังไม่มีตำแหน่งงานในระบบ" body="เพิ่มตำแหน่งงานก่อน แล้วค่อยกลับมาหาผู้สมัคร" />
  }

  const criteria = job.criteria as JobCriteria | null

  const [{ data: rankRows }, { data: applications }, { data: rawCount }, { data: skipped }, { data: lastScrape }] =
    await Promise.all([
      supabase
        .from('screenings')
        .select(
          'candidate_id, overall_score, scores, strengths, gaps, model, prompt_version, created_at, candidates(id, full_name, current_title, current_company, years_experience, location, skills, summary, primary_source)',
        )
        .eq('job_id', job.id)
        .eq('kind', 'sourcing_rank')
        .order('created_at', { ascending: false }),
      supabase.from('applications').select('candidate_id, stage').eq('job_id', job.id),
      supabase.from('raw_profiles').select('id'),
      supabase.from('raw_profiles').select('id').not('skipped_reason', 'is', null),
      supabase
        .from('scrape_jobs')
        .select('id, status, profiles_found, error, sources, created_at')
        .eq('job_id', job.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

  // เก็บทุกรอบไว้ใน DB แต่แสดงผลล่าสุดของแต่ละคน
  const latest = new Map<string, (typeof rankRows extends (infer T)[] | null ? T : never)>()
  for (const row of rankRows ?? []) if (!latest.has(row.candidate_id)) latest.set(row.candidate_id, row)

  const stageOf = new Map((applications ?? []).map((a) => [a.candidate_id, a.stage]))
  const candidateIds = [...latest.keys()]

  const { data: sources } = candidateIds.length
    ? await supabase
        .from('raw_profiles')
        .select('candidate_id, source, source_url, is_fixture')
        .in('candidate_id', candidateIds)
    : { data: [] }

  const sourceOf = new Map<string, { source: string; source_url: string | null; is_fixture: boolean }>()
  for (const row of sources ?? []) {
    if (row.candidate_id && !sourceOf.has(row.candidate_id)) sourceOf.set(row.candidate_id, row)
  }

  const items: RankedItem[] = [...latest.values()]
    .map((row) => {
      const c = row.candidates as unknown as {
        id: string
        full_name: string
        current_title: string | null
        current_company: string | null
        years_experience: number | null
        location: string | null
        skills: string[] | null
        summary: string | null
        primary_source: string | null
      }
      const scores = (row.scores ?? {}) as { confidence?: string }
      const link = sourceOf.get(row.candidate_id)
      return {
        candidateId: row.candidate_id,
        name: c?.full_name ?? '',
        title: c?.current_title,
        company: c?.current_company,
        years: c?.years_experience,
        location: c?.location,
        skills: c?.skills ?? [],
        summary: c?.summary,
        score: Number(row.overall_score ?? 0),
        confidence: scores.confidence ?? 'medium',
        whyFit: (row.strengths ?? []) as string[],
        gaps: (row.gaps ?? []) as string[],
        model: row.model,
        promptVersion: row.prompt_version,
        rankedAt: row.created_at,
        source: link?.source ?? c?.primary_source ?? 'manual',
        sourceUrl: link?.source_url ?? null,
        isSample: link?.is_fixture ?? true,
        stage: stageOf.get(row.candidate_id) ?? null,
      }
    })
    .sort((a, b) => b.score - a.score)

  const shortlist = items.filter((i) => i.score >= SHOW_FROM)
  const belowBar = items.length - shortlist.length
  const goodEnough = items.filter((i) => i.score >= GOOD_SCORE).length

  const { data: pendingRows } = await supabase
    .from('raw_profiles')
    .select(
      'id, source, source_url, payload, normalized, suggested_candidate_id, suggested:candidates!raw_profiles_suggested_candidate_id_fkey(id, full_name, current_company)',
    )
    .is('candidate_id', null)
    .is('skipped_reason', null)
    .order('fetched_at', { ascending: false })

  const pending: PendingItem[] = (pendingRows ?? []).map((row) => {
    const suggested = row.suggested as unknown as { id: string; full_name: string; current_company: string | null } | null
    const normalized = (row.normalized ?? null) as
      | { full_name?: string | null; current_company?: string | null; current_title?: string | null; years_experience?: number | null; skills?: string[] | null }
      | null
    const payload = (row.payload ?? {}) as Record<string, unknown>
    return {
      id: row.id,
      source: row.source,
      sourceUrl: row.source_url,
      name: normalized?.full_name ?? null,
      company: normalized?.current_company ?? null,
      headline: normalized?.current_title ?? (payload.headline ? String(payload.headline) : null),
      meta: [
        normalized?.years_experience != null
          ? `${normalized.years_experience} ปี`
          : payload.yearsExperience && payload.yearsExperience !== '-'
            ? `${payload.yearsExperience} ปี`
            : null,
        payload.salaryRange ? `${payload.salaryRange} บาท` : null,
        payload.desiredLocation ? String(payload.desiredLocation) : null,
        normalized?.skills?.length ? `${normalized.skills.length} ทักษะ` : null,
      ].filter(Boolean) as string[],
      payloadPreview: preview(row.payload),
      suggested: suggested ? { id: suggested.id, name: suggested.full_name, company: suggested.current_company } : null,
      normalized: Boolean(row.normalized),
    }
  })

  return (
    <>
      <PageHeader
        title="หาผู้สมัคร"
        description={`${job.title} — วาง JD ให้ AI สกัดเกณฑ์ แล้วค้นในฐานข้อมูลก่อนไปหาเพิ่มจากภายนอก`}
      />
      <PageBody className="grid items-start gap-3.5 lg:grid-cols-[392px_1fr]">
      <div className="flex flex-col gap-3.5">
        <JdCard job={job} jobs={jobs ?? []} />
        <CriteriaCard jobId={job.id} criteria={criteria} />
      </div>

      <div className="flex flex-col gap-2.5">
        <Results
          jobId={job.id}
          items={shortlist}
          totalRanked={items.length}
          totalProfiles={rawCount?.length ?? 0}
          skippedCount={skipped?.length ?? 0}
          belowBar={belowBar}
          goodEnough={goodEnough}
          enough={ENOUGH}
          minScore={SHOW_FROM}
          hasCriteria={Boolean(criteria)}
          fixtureSources={SOURCES.filter((s) => usingFixtures(s))}
          lastScrape={lastScrape ?? null}
        />
        <PendingReview items={pending} />
      </div>
      </PageBody>
    </>
  )
}

function preview(payload: unknown) {
  const flat = JSON.stringify(payload ?? {})
  return flat.length > 220 ? `${flat.slice(0, 220)}…` : flat
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="m-[18px] flex flex-col gap-1 rounded-lg border border-dashed border-line-strong bg-card p-6">
      <div className="text-[14px] font-semibold">{title}</div>
      <div className="text-[12.5px] text-muted">{body}</div>
    </div>
  )
}

function JdCard({
  job,
  jobs,
}: {
  job: { id: string; title: string; jd_text: string }
  jobs: { id: string; title: string }[]
}) {
  return (
    <form action={extractCriteria} className="rounded-lg border border-line bg-card">
      <input type="hidden" name="job_id" value={job.id} />
      <div className="flex items-center justify-between gap-2 border-b border-line bg-subtle/70 px-4 py-3">
        <div className="text-[13px] font-semibold">Job description</div>
        {jobs.length > 1 ? (
          <div className="flex flex-wrap justify-end gap-1">
            {jobs.map((j) => (
              <Link
                key={j.id}
                href={`/sourcing?job=${j.id}`}
                className={`rounded px-1.5 py-0.5 text-[12px] no-underline ${
                  j.id === job.id ? 'bg-accent-soft font-semibold text-accent' : 'text-faint'
                }`}
              >
                {j.title}
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-[12px] text-faint">{job.title}</div>
        )}
      </div>
      <div className="px-4 py-3.5">
        <textarea
          name="jd_text"
          defaultValue={job.jd_text}
          rows={8}
          className="h-[132px] w-full resize-y rounded-md border border-line-strong bg-subtle px-2.5 py-2 text-[13.5px]/[1.65] text-muted outline-none focus:border-accent"
        />
        <div className="flex items-center justify-between pt-2">
          <div className="text-[11.5px] text-faint">{job.jd_text.length.toLocaleString()} ตัวอักษร</div>
          <SubmitButton className="text-[12.5px] font-semibold text-accent" pendingText="กำลังวิเคราะห์…">
            วิเคราะห์ใหม่
          </SubmitButton>
        </div>
      </div>
    </form>
  )
}

function CriteriaCard({ jobId, criteria }: { jobId: string; criteria: JobCriteria | null }) {
  if (!criteria) {
    return (
      <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-line-strong bg-card px-3.5 py-5 text-center">
        <div className="text-[13px] font-semibold">ยังไม่ได้สกัดเกณฑ์จาก JD</div>
        <div className="text-[12px] text-muted">กด “วิเคราะห์ใหม่” ด้านบน เพื่อให้ AI อ่าน JD แล้วสรุปเกณฑ์คัดคน</div>
      </div>
    )
  }

  return (
    <form action={saveCriteria} className="rounded-lg border border-line bg-card">
      <input type="hidden" name="job_id" value={jobId} />
      <input type="hidden" name="role_title" value={criteria.role_title} />
      {(criteria.red_flags ?? []).map((flag) => (
        <input key={flag} type="hidden" name="red_flags" value={flag} />
      ))}

      <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
        <div className="text-[13px] font-semibold">เกณฑ์ที่สกัดจาก JD</div>
        <span className="inline-flex items-center gap-1 rounded border border-dashed border-accent bg-accent-soft px-1.5 py-px text-[11px] font-semibold text-accent">
          <Sparkle /> AI
        </span>
        <div className="flex-1" />
        <div className="text-[11.5px] text-faint">แก้/ลบ/เพิ่มได้ก่อนค้นหา</div>
      </div>

      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <ChipField
          label="ทักษะที่ต้องมี"
          field="must"
          name="must_have_skills"
          addName="add_must"
          values={criteria.must_have_skills ?? []}
        />
        <ChipField
          label="มีก็ดี"
          field="nice"
          name="nice_to_have_skills"
          addName="add_nice"
          values={criteria.nice_to_have_skills ?? []}
          muted
        />

        <div className="flex gap-2.5">
          <Field label="ประสบการณ์ (ปี)">
            <div className="flex h-7 items-center gap-1 rounded-md border border-line-strong px-2 text-[12.5px]">
              <input
                name="min_years"
                defaultValue={criteria.min_years ?? ''}
                inputMode="numeric"
                className="w-8 bg-transparent outline-none"
                aria-label="ขั้นต่ำ"
              />
              <span className="text-faint">–</span>
              <input
                name="max_years"
                defaultValue={criteria.max_years ?? ''}
                inputMode="numeric"
                className="w-8 bg-transparent outline-none"
                aria-label="สูงสุด"
              />
            </div>
          </Field>
          <Field label="Seniority">
            <select
              name="seniority"
              defaultValue={criteria.seniority}
              className="h-7 rounded-md border border-line-strong bg-card px-2 text-[12.5px] outline-none"
            >
              {['intern', 'junior', 'mid', 'senior', 'lead', 'principal'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="พื้นที่">
          <input
            name="locations"
            defaultValue={(criteria.locations ?? []).join(', ')}
            className="h-7 w-full rounded-md border border-line-strong px-2 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <ChipField
          label="คำค้นที่ใช้หาโปรไฟล์"
          field="keyword"
          name="search_keywords"
          addName="add_keyword"
          values={criteria.search_keywords ?? []}
          muted
        />
      </div>

      <div className="flex flex-col gap-2 px-3.5 pb-3">
        <SearchButton jobId={jobId} />
      </div>
    </form>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <div className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">{label}</div>
      {children}
    </div>
  )
}

function ChipField({
  label,
  field,
  name,
  addName,
  values,
  muted,
}: {
  label: string
  field: string
  name: string
  addName: string
  values: string[]
  muted?: boolean
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className={`flex h-6 items-center gap-1.5 rounded-[5px] border px-1.5 text-[12.5px] ${
              muted ? 'border-line bg-subtle text-muted' : 'border-line-strong bg-card'
            }`}
          >
            <input type="hidden" name={name} value={value} />
            {value}
            <button
              type="submit"
              name="drop"
              value={`${field}:${value}`}
              aria-label={`ลบ ${value}`}
              className="cursor-pointer text-faint hover:text-danger"
            >
              ×
            </button>
          </span>
        ))}
        <input
          name={addName}
          placeholder="+ เพิ่ม"
          className="h-6 w-24 rounded-[5px] border border-dashed border-line-strong px-1.5 text-[12.5px] text-muted outline-none placeholder:text-faint focus:border-accent"
        />
      </div>
    </div>
  )
}

function Sparkle() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    </svg>
  )
}
