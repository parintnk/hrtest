import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { SOURCE_LABEL, STAGES, STAGE_LABEL, STALE_DAYS, type Stage } from '@/lib/types'
import { RECOMMENDATION } from './score-card/recommendation'
import { SubmitButton } from '@/components/submit-button'
import { ConfirmButton } from '@/components/confirm-button'
import { createJob, updateJob, deleteJob } from './jobs-actions'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

const FUNNEL: Stage[] = ['applied', 'screening', 'prescreen_call', 'first_interview', 'offer']
const INTERVIEW_STAGES: Stage[] = ['prescreen_call', 'first_interview', 'offer', 'hired']

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job: jobParam } = await searchParams
  const supabase = await createClient()

  const { data: jobs } = await supabase
    .from('jobs')
    .select('id, title, department, status, created_at')
    .order('created_at')

  const job = jobs?.find((row) => row.id === jobParam) ?? jobs?.[0]

  const [
    { data: applications },
    { data: shortlist },
    { data: interviews },
    { data: recentScreens },
    { data: candidates },
    { data: scrape },
  ] = await Promise.all([
    supabase.from('applications').select('id, job_id, stage, applied_at, updated_at, candidate_id'),
    supabase
      .from('screenings')
      .select('id, candidate_id, job_id, overall_score, scores, strengths, created_at, candidates(full_name, current_title, current_company, years_experience, location, primary_source)')
      .eq('kind', 'sourcing_rank')
      .order('created_at', { ascending: false })
      .limit(60),
    supabase
      .from('interviews')
      .select('id, starts_at, kind, status, meet_url, application_id, applications(candidates(full_name))')
      .in('status', ['scheduled', 'rescheduled'])
      .order('starts_at')
      .limit(20),
    supabase
      .from('screenings')
      .select('id, overall_score, scores, created_at, candidates(full_name)')
      .eq('kind', 'cv_screen')
      .order('created_at', { ascending: false })
      .limit(5),
    supabase.from('candidates').select('id, primary_source'),
    supabase
      .from('scrape_jobs')
      .select('id, status, sources, profiles_found, error, created_at, started_at, finished_at')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const forJob = (applications ?? []).filter((row) => !job || row.job_id === job.id)
  const now = Date.now()
  const countOf = (stage: Stage) => forJob.filter((row) => row.stage === stage).length
  const newToday = forJob.filter((row) => new Date(row.applied_at).toDateString() === new Date().toDateString()).length
  const stale = forJob.filter((row) => (now - new Date(row.updated_at).getTime()) / 86_400_000 > STALE_DAYS).length

  const avgDaysIn = (stage: Stage) => {
    const rows = forJob.filter((row) => row.stage === stage)
    if (!rows.length) return null
    const total = rows.reduce((sum, row) => sum + (now - new Date(row.updated_at).getTime()) / 86_400_000, 0)
    return (total / rows.length).toFixed(1)
  }

  // shortlist ที่ยังไม่มีใบสมัคร = คนที่ AI จัดอันดับไว้แล้วแต่ HR ยังไม่ได้ตัดสิน
  const applied = new Set(forJob.map((row) => row.candidate_id))
  const seen = new Set<string>()
  const waiting = (shortlist ?? [])
    .filter((row) => (!job || row.job_id === job.id) && !applied.has(row.candidate_id))
    .filter((row) => (seen.has(row.candidate_id) ? false : seen.add(row.candidate_id)))
    .sort((a, b) => Number(b.overall_score ?? 0) - Number(a.overall_score ?? 0))
    .slice(0, 5)

  const today = new Date().toDateString()
  const tomorrow = new Date(now + 86_400_000).toDateString()
  const upcoming = (interviews ?? []).filter((row) => {
    const day = new Date(row.starts_at).toDateString()
    return day === today || day === tomorrow
  })

  // source performance: นับจากผู้สมัครทั้งหมดของแหล่งนั้น เทียบกับคนที่ไปถึงรอบสัมภาษณ์
  const stageOfCandidate = new Map((applications ?? []).map((row) => [row.candidate_id, row.stage as Stage]))
  const sourceStats = Object.keys(SOURCE_LABEL)
    .map((source) => {
      const people = (candidates ?? []).filter((row) => row.primary_source === source)
      const reached = people.filter((row) => INTERVIEW_STAGES.includes(stageOfCandidate.get(row.id) as Stage)).length
      return { source, total: people.length, reached, rate: people.length ? (reached / people.length) * 100 : 0 }
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.rate - a.rate)

  const daysOpen = job ? Math.floor((now - new Date(job.created_at).getTime()) / 86_400_000) : 0

  return (
    <>
      <PageHeader
        title="ภาพรวม"
        description={
          job
            ? `${job.title} · เปิดรับ ${daysOpen} วัน · ${job.department ?? 'ไม่ระบุแผนก'}`
            : 'ยังไม่มีตำแหน่งงานในระบบ'
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(jobs ?? []).map((row) => (
            <Link
              key={row.id}
              href={`/?job=${row.id}`}
              className={`flex h-7 items-center rounded-full border px-3 text-[12.5px] no-underline transition ${
                row.id === job?.id
                  ? 'border-accent bg-accent text-on-solid'
                  : 'border-line-strong bg-card text-muted hover:border-accent hover:text-accent'
              }`}
            >
              {row.title}
            </Link>
          ))}
        </div>
      </PageHeader>

      <PageBody className="flex flex-col gap-3.5">
        {/* สิ่งที่ต้องลงมือทำวันนี้ — วางไว้บนสุดเพราะเป็นตัวเลขที่เปลี่ยนพฤติกรรมได้จริง */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            href="/sourcing"
            tone="accent"
            value={waiting.length}
            label="รอคุณตรวจ shortlist"
            hint="AI จัดอันดับแล้ว รอ HR ตัดสิน"
          />
          <Kpi
            href="/score-card"
            tone="amber"
            value={forJob.filter((row) => row.stage === 'screening').length}
            label="อยู่ stage screening"
            hint="ยังไม่ถูกส่งเข้ารอบพูดคุย"
          />
          <Kpi
            href="/scheduler"
            tone="good"
            value={upcoming.length}
            label="นัดวันนี้ + พรุ่งนี้"
            hint={upcoming.length ? 'อย่าลืมเปิดลิงก์ Meet' : 'ยังไม่มีนัดใกล้นี้'}
          />
          <Kpi
            href="/tracker"
            tone={stale > 0 ? 'danger' : 'muted'}
            value={stale}
            label={`ค้างเกิน ${STALE_DAYS} วัน`}
            hint={stale > 0 ? 'ผู้สมัครรอนานเกินไปแล้ว' : 'ไม่มีใครค้าง'}
          />
        </div>


      <div className="grid gap-3.5 lg:grid-cols-3">
        <section className="rounded-lg border border-line bg-card lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">Pipeline{job ? ` — ${job.title}` : ''}</div>
            <div className="flex-1" />
            <div className="text-[11.5px] text-faint">คลิก stage เพื่อเปิด tracker ที่ filter ไว้แล้ว</div>
          </div>
          <div className="grid gap-2 px-4 py-3.5 md:grid-cols-5">
            {FUNNEL.map((stage, i) => {
              const count = countOf(stage)
              // ไม่โชว์ "conversion rate" เพราะระบบยังไม่เก็บ history ของการย้าย stage
              // จำนวนคนที่ตอนนี้อยู่ถัดจาก stage นี้ไปแล้ว เป็นตัวเลขที่คำนวณได้จริงและอ่านมีความหมาย
              const ahead = [...FUNNEL.slice(i + 1), 'hired' as Stage].reduce(
                (sum, later) => sum + countOf(later),
                0,
              )
              return (
                <Link
                  key={stage}
                  href={`/tracker?${job ? `job=${job.id}&` : ''}stage=${stage}`}
                  className="flex flex-col gap-1 rounded-md border border-line bg-subtle px-2.5 py-2 no-underline transition hover:border-accent hover:bg-accent-soft"
                >
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-[24px] font-semibold text-ink">{count}</span>
                  </div>
                  <div className="text-[12.5px] font-semibold text-ink">{STAGE_LABEL[stage]}</div>
                  <div className="text-[11.5px] text-faint">
                    {avgDaysIn(stage) ? `ค้างเฉลี่ย ${avgDaysIn(stage)} วัน` : 'ยังไม่มีคน'}
                  </div>
                  {i < FUNNEL.length - 1 && (
                    <div className="text-[11.5px] text-muted">ผ่านด่านนี้ไปแล้ว {ahead} คน</div>
                  )}
                </Link>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-3.5 py-2 text-[12px] text-muted">
            <span>รวม {forJob.length} ใบสมัคร</span>
            {newToday > 0 && (
              <>
                <span>·</span>
                <span className="font-semibold text-accent">สมัครวันนี้ {newToday}</span>
              </>
            )}
            <span>·</span>
            <span>รับแล้ว {countOf('hired')} · ไม่ผ่าน {countOf('rejected')}</span>
            <div className="flex-1" />
            {stale > 0 && (
              <Link href="/tracker" className="rounded bg-warn-soft px-1.5 py-0.5 text-[12px] text-warn no-underline">
                {stale} คนค้างเกิน {STALE_DAYS} วัน
              </Link>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">งานค้นหาผู้สมัคร</div>
            <div className="flex-1" />
            <Link href="/sourcing" className="text-[12px] no-underline">
              ไปหน้า Sourcing
            </Link>
          </div>
          <div className="flex flex-col gap-2 px-4 py-3.5">
            {scrape ? (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className={`size-2 rounded-full ${
                      scrape.status === 'running'
                        ? 'bg-accent'
                        : scrape.status === 'failed'
                          ? 'bg-danger'
                          : 'bg-good'
                    }`}
                  />
                  <span className="text-[13px] font-semibold">
                    {scrape.status === 'running' ? 'กำลังดึงโปรไฟล์' : scrape.status === 'failed' ? 'รอบล่าสุดไม่สำเร็จ' : 'รอบล่าสุดเสร็จแล้ว'}
                  </span>
                  <div className="flex-1" />
                  <span className="font-mono text-[12px] text-faint">
                    {new Date(scrape.created_at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(scrape.sources as string[]).map((source) => (
                    <span key={source} className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                      {SOURCE_LABEL[source] ?? source}
                    </span>
                  ))}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-[24px] font-semibold">{scrape.profiles_found}</span>
                  <span className="text-[12px] text-muted">โปรไฟล์ใหม่ที่เก็บเข้าระบบ</span>
                </div>
                {scrape.error && (
                  <div className="rounded bg-danger-soft px-2 py-1.5 text-[12px] text-danger text-pretty">{scrape.error}</div>
                )}
              </>
            ) : (
              <div className="text-[12.5px] text-muted">ยังไม่เคยรันงานค้นหา — เริ่มได้ที่หน้า Sourcing</div>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-3">
        <section className="rounded-lg border border-line bg-card lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">รอคุณตรวจ · AI shortlist</div>
            <span className="rounded border border-dashed border-accent bg-accent-soft px-1.5 py-px text-[11px] font-semibold text-accent">
              ผลจาก AI · ยังไม่ยืนยัน
            </span>
            <div className="flex-1" />
            <Link href="/sourcing" className="text-[12px] no-underline">
              ดูทั้งหมด
            </Link>
          </div>
          {waiting.map((row) => {
            const candidate = row.candidates as unknown as {
              full_name: string
              current_title: string | null
              current_company: string | null
              years_experience: number | null
              location: string | null
              primary_source: string | null
            }
            const why = ((row.strengths ?? []) as string[])[0]
            const score = Number(row.overall_score ?? 0)
            return (
              <div key={row.id} className="flex flex-wrap items-start gap-3 border-b border-line bg-subtle/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-subtle">
                <div className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                  {candidate.full_name.slice(0, 2)}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13.5px] font-semibold">{candidate.full_name}</span>
                    {candidate.primary_source && (
                      <span className="rounded border border-line bg-subtle px-1.5 py-px text-[11px] text-muted">
                        {SOURCE_LABEL[candidate.primary_source] ?? candidate.primary_source}
                      </span>
                    )}
                    {candidate.years_experience != null && (
                      <span className="text-[11.5px] text-faint">{candidate.years_experience} ปี</span>
                    )}
                    {candidate.location && <span className="text-[11.5px] text-faint">{candidate.location}</span>}
                  </div>
                  <div className="truncate text-[12px] text-muted">
                    {[candidate.current_title, candidate.current_company].filter(Boolean).join(' · ')}
                  </div>
                  {why && <div className="text-[12px] text-muted text-pretty">AI: {why}</div>}
                </div>
                <div className="flex flex-none items-baseline gap-1">
                  <span className="font-mono text-[17px] font-semibold">{score.toFixed(1)}</span>
                  <span className="text-[11px] text-faint">/10</span>
                </div>
              </div>
            )
          })}
          {!waiting.length && (
            <div className="px-3.5 py-6 text-center text-[12.5px] text-muted">
              ไม่มีใครค้างรอตรวจ — กด “ค้นหาผู้สมัคร” ในหน้า Sourcing เพื่อหาเพิ่ม
            </div>
          )}
        </section>

        <section className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">นัดสัมภาษณ์</div>
            <div className="text-[12px] text-faint">
              วันนี้ {upcoming.filter((row) => new Date(row.starts_at).toDateString() === today).length} · พรุ่งนี้{' '}
              {upcoming.filter((row) => new Date(row.starts_at).toDateString() === tomorrow).length}
            </div>
            <div className="flex-1" />
            <Link href="/scheduler" className="text-[12px] no-underline">
              จัดนัด
            </Link>
          </div>
          <div className="flex flex-col">
            {upcoming.map((row) => {
              const application = row.applications as unknown as { candidates: { full_name: string } } | null
              return (
                <div key={row.id} className="flex items-center gap-2.5 border-b border-line bg-subtle/70 px-4 py-2.5 last:border-b-0">
                  <span className="w-12 flex-none font-mono text-[12px] text-muted">
                    {new Date(row.starts_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[13px] font-semibold">{application?.candidates.full_name}</span>
                    <span className="text-[11.5px] text-faint">
                      {row.kind === 'prescreen_call' ? 'Prescreen call' : 'สัมภาษณ์'}
                      {new Date(row.starts_at).toDateString() === tomorrow && ' · พรุ่งนี้'}
                    </span>
                  </div>
                  {row.meet_url ? (
                    <a href={row.meet_url} target="_blank" rel="noreferrer" className="text-[12px] no-underline">
                      Meet
                    </a>
                  ) : (
                    <span className="text-[11.5px] text-warn">ไม่มีลิงก์</span>
                  )}
                </div>
              )
            })}
            {!upcoming.length && (
              <div className="px-3.5 py-6 text-center text-[12.5px] text-muted">ไม่มีนัดวันนี้และพรุ่งนี้</div>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">CV ที่เพิ่งประเมินเสร็จ</div>
            <div className="flex-1" />
            <Link href="/score-card" className="text-[12px] no-underline">
              ดูทั้งหมด
            </Link>
          </div>
          {(recentScreens ?? []).map((row) => {
            const scores = (row.scores ?? {}) as {
              skills_fit?: { score: number }
              experience_fit?: { score: number }
              culture_fit?: { score: number }
              recommendation?: string
            }
            const candidate = row.candidates as unknown as { full_name: string } | null
            const rec = RECOMMENDATION[scores.recommendation ?? 'hold'] ?? RECOMMENDATION.hold
            return (
              <Link
                key={row.id}
                href={`/score-card/${row.id}`}
                className="flex items-center gap-2.5 border-b border-line bg-subtle/70 px-4 py-2.5 no-underline last:border-b-0 hover:bg-subtle"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13px] font-semibold text-ink">{candidate?.full_name}</span>
                  <span className="font-mono text-[11.5px] text-faint">
                    Skills {scores.skills_fit?.score?.toFixed(1) ?? '—'} · Exp{' '}
                    {scores.experience_fit?.score?.toFixed(1) ?? '—'} · Culture{' '}
                    {scores.culture_fit?.score?.toFixed(1) ?? '—'}
                  </span>
                </div>
                <span className="font-mono text-[16px] font-semibold text-ink">
                  {Number(row.overall_score ?? 0).toFixed(1)}
                </span>
                <span className={`rounded border px-1.5 py-px text-[11px] font-semibold ${rec.className}`}>
                  {rec.label.split(' ')[0]}
                </span>
              </Link>
            )
          })}
          {!recentScreens?.length && (
            <div className="px-3.5 py-6 text-center text-[12.5px] text-muted">ยังไม่มีผลประเมิน CV</div>
          )}
        </section>

        <section className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">แหล่งที่มา · ทั้งฐานข้อมูล</div>
            <div className="flex-1" />
            <div className="text-[12px] text-faint">{candidates?.length ?? 0} คน</div>
          </div>
          <div className="flex flex-col px-3.5 py-2">
            <div className="flex items-center gap-2 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-faint">
              <span className="flex-1">แหล่งที่มา</span>
              <span className="w-10 text-right">คน</span>
              <span className="w-24 text-right">ถึงรอบสัมภาษณ์</span>
            </div>
            {sourceStats.map((row) => (
              <div key={row.source} className="flex items-center gap-2 border-t border-line py-1.5 text-[12.5px]">
                <span className="flex-1">{SOURCE_LABEL[row.source] ?? row.source}</span>
                <span className="w-10 text-right font-mono">{row.total}</span>
                <span className="flex w-24 items-center justify-end gap-1.5">
                  <span className="h-1.5 w-10 overflow-hidden rounded-full bg-line">
                    <span className="block h-full bg-accent" style={{ width: `${Math.min(100, row.rate)}%` }} />
                  </span>
                  <span className="w-8 text-right font-mono">{row.rate.toFixed(0)}%</span>
                </span>
              </div>
            ))}
            {!sourceStats.length && <div className="py-4 text-center text-[12.5px] text-muted">ยังไม่มีข้อมูล</div>}
          </div>
          {sourceStats.length > 1 && (
            <div className="border-t border-line px-3.5 py-2 text-[12px] text-muted text-pretty">
              {SOURCE_LABEL[sourceStats[0].source] ?? sourceStats[0].source} มีอัตราผ่านเข้ารอบสัมภาษณ์สูงสุด (
              {sourceStats[0].rate.toFixed(0)}%) จาก {sourceStats[0].total} คน
            </div>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
          <div className="text-[13.5px] font-semibold">ตำแหน่งงาน · {jobs?.length ?? 0}</div>
          <div className="flex-1" />
          <div className="text-[11.5px] text-faint">แก้ในแถวแล้วกดบันทึกได้เลย</div>
        </div>

        <details className="border-b border-line">
          <summary className="cursor-pointer list-none px-3.5 py-2 text-[12.5px] font-semibold text-accent">
            + เพิ่มตำแหน่ง
          </summary>
          <form action={createJob} className="flex flex-col gap-2 px-3.5 pb-3">
            <div className="grid gap-2 md:grid-cols-2">
              <input
                name="title"
                required
                placeholder="ชื่อตำแหน่ง"
                className="h-8 rounded-md border border-line-strong px-2 text-[13px] outline-none focus:border-accent"
              />
              <input
                name="department"
                placeholder="แผนก"
                className="h-8 rounded-md border border-line-strong px-2 text-[13px] outline-none focus:border-accent"
              />
            </div>
            <textarea
              name="jd_text"
              required
              rows={4}
              placeholder="วาง JD ที่นี่ — หน้า Sourcing จะเอาไปสกัดเกณฑ์ต่อ"
              className="w-full resize-y rounded-md border border-line-strong bg-subtle px-2.5 py-2 text-[13.5px]/[1.6] outline-none focus:border-accent"
            />
            <SubmitButton className="h-8 self-start rounded-md bg-accent px-3 text-[13px] font-semibold text-on-solid">
              เพิ่มตำแหน่ง
            </SubmitButton>
          </form>
        </details>

        <div className="flex flex-col px-3.5 py-2">
          <div className="flex items-center gap-2 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-faint">
            <span className="flex-[2]">ตำแหน่ง</span>
            <span className="flex-1">แผนก</span>
            <span className="w-20">สถานะ</span>
            <span className="w-14 text-right">เปิดมา</span>
            <span className="w-16 text-right">ใบสมัคร</span>
            <span className="w-32" />
          </div>
          {(jobs ?? []).map((row) => {
            const rows = (applications ?? []).filter((a) => a.job_id === row.id)
            return (
              <form
                key={row.id}
                action={updateJob}
                className="flex flex-wrap items-center gap-2 border-t border-line py-1.5 text-[12.5px]"
              >
                <input type="hidden" name="job_id" value={row.id} />
                <input
                  name="title"
                  defaultValue={row.title}
                  className="h-7 min-w-40 flex-[2] rounded border border-line-strong px-1.5 text-[12.5px] outline-none focus:border-accent"
                />
                <input
                  name="department"
                  defaultValue={row.department ?? ''}
                  placeholder="—"
                  className="h-7 min-w-24 flex-1 rounded border border-line-strong px-1.5 text-[12.5px] outline-none focus:border-accent"
                />
                <select
                  name="status"
                  defaultValue={row.status}
                  className="h-7 w-20 rounded border border-line-strong bg-card px-1 text-[12.5px] outline-none"
                >
                  <option value="open">open</option>
                  <option value="closed">closed</option>
                </select>
                <span className="w-14 text-right font-mono text-muted">
                  {Math.floor((now - new Date(row.created_at).getTime()) / 86_400_000)} วัน
                </span>
                <Link
                  href={`/tracker?job=${row.id}`}
                  className="w-16 text-right font-mono text-muted no-underline"
                >
                  {rows.length}
                </Link>
                <span className="flex w-32 justify-end gap-1.5">
                  <SubmitButton className="h-7 rounded border border-line-strong px-2 text-[12px] text-muted">
                    บันทึก
                  </SubmitButton>
                  <ConfirmButton
                    onConfirm={deleteJob.bind(null, row.id)}
                    title={`ลบตำแหน่ง “${row.title}”`}
                    body="ลบแล้วกู้กลับไม่ได้ ถ้าแค่ต้องการปิดรับสมัคร ให้เปลี่ยนสถานะเป็น closed แทน"
                    consequences={[
                      `ใบสมัคร ${rows.length} ใบของตำแหน่งนี้จะถูกลบ`,
                      'ผลประเมิน CV และผลจัดอันดับของตำแหน่งนี้จะถูกลบ',
                      'นัดสัมภาษณ์ที่ผูกกับใบสมัครเหล่านี้จะถูกลบ (event บน Google Calendar ไม่ถูกลบให้)',
                      'ข้อมูลผู้สมัคร (candidates) ยังอยู่ ไม่ถูกลบ',
                    ]}
                    typeToConfirm={row.title}
                    confirmLabel="ลบตำแหน่งนี้"
                    className="h-7 rounded border border-line-strong px-2 text-[12px] text-danger"
                  >
                    ลบ
                  </ConfirmButton>
                </span>
              </form>
            )
          })}
          {!jobs?.length && (
            <div className="py-6 text-center text-[12.5px] text-muted">ยังไม่มีตำแหน่งงาน — เพิ่มด้านบนได้เลย</div>
          )}
        </div>
      </section>
      </PageBody>
    </>
  )
}

const KPI_TONE = {
  accent: 'border-l-accent text-accent',
  amber: 'border-l-amber text-amber',
  good: 'border-l-good text-good',
  danger: 'border-l-danger text-danger',
  muted: 'border-l-line-strong text-faint',
} as const

/** KPI card มีเส้นสีด้านซ้ายตามชุด Data-Dense Dashboard — สายตาจับได้ทันทีว่าอันไหนต้องรีบ */
function Kpi({
  href,
  tone,
  value,
  label,
  hint,
}: {
  href: string
  tone: keyof typeof KPI_TONE
  value: number
  label: string
  hint: string
}) {
  return (
    <Link
      href={href}
      className={`flex flex-col gap-0.5 rounded-xl border border-line border-l-4 bg-card px-4 py-3 no-underline shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] ${KPI_TONE[tone]}`}
    >
      <span className="font-mono text-[30px] leading-none font-semibold">{value}</span>
      <span className="pt-1.5 text-[13px] font-semibold text-ink">{label}</span>
      <span className="text-[11.5px] text-faint text-pretty">{hint}</span>
    </Link>
  )
}
