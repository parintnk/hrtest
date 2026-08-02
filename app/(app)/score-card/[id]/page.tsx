import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SubmitButton } from '@/components/submit-button'
import { SOURCE_LABEL } from '@/lib/types'
import type { CvScreen, Dimension } from '@/lib/ai/prompts/p4-cv-screen'
import type { InterviewBrief } from '@/lib/ai/prompts/p5-interview-brief'
import { generateBrief, decide } from '../actions'
import { RECOMMENDATION, CONFIDENCE } from '../recommendation'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

type Scores = Pick<CvScreen, 'skills_fit' | 'experience_fit' | 'culture_fit' | 'summary' | 'confidence' | 'recommendation'>

export default async function ScoreCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: screening } = await supabase
    .from('screenings')
    .select(
      'id, candidate_id, job_id, resume_id, overall_score, scores, strengths, gaps, questions, brief, model, prompt_version, created_at, candidates(*), jobs(id, title)',
    )
    .eq('id', id)
    .eq('kind', 'cv_screen')
    .single()
  if (!screening) notFound()

  const candidate = screening.candidates as unknown as {
    id: string
    full_name: string
    email: string | null
    phone: string | null
    current_title: string | null
    current_company: string | null
    years_experience: number | null
    location: string | null
    skills: string[] | null
    primary_source: string | null
  }
  const job = screening.jobs as unknown as { id: string; title: string }
  const scores = (screening.scores ?? {}) as Scores
  const brief = screening.brief as InterviewBrief | null

  const [{ data: peers }, { data: application }, { data: resume }, { data: profiles }, { data: history }] =
    await Promise.all([
      supabase.from('screenings').select('candidate_id, overall_score').eq('job_id', job.id).eq('kind', 'cv_screen'),
      supabase
        .from('applications')
        .select('stage, applied_at, updated_at')
        .eq('job_id', job.id)
        .eq('candidate_id', candidate.id)
        .maybeSingle(),
      screening.resume_id
        ? supabase.from('resumes').select('file_url, extracted_text').eq('id', screening.resume_id).single()
        : Promise.resolve({ data: null }),
      supabase.from('raw_profiles').select('source, source_url, fetched_at, is_fixture').eq('candidate_id', candidate.id),
      supabase
        .from('screenings')
        .select('kind, overall_score, created_at')
        .eq('candidate_id', candidate.id)
        .eq('job_id', job.id)
        .order('created_at', { ascending: false }),
    ])

  // อันดับเทียบคนอื่นที่สมัครตำแหน่งเดียวกัน (นับเฉพาะผลล่าสุดของแต่ละคน)
  const best = new Map<string, number>()
  for (const row of peers ?? []) {
    const score = Number(row.overall_score ?? 0)
    if (!best.has(row.candidate_id) || score > best.get(row.candidate_id)!) best.set(row.candidate_id, score)
  }
  const ranked = [...best.entries()].sort((a, b) => b[1] - a[1])
  const rank = ranked.findIndex(([cid]) => cid === candidate.id) + 1

  const cvUrl = resume?.file_url
    ? (await supabase.storage.from('resumes').createSignedUrl(resume.file_url, 300)).data?.signedUrl
    : null

  const rec = RECOMMENDATION[scores.recommendation ?? 'hold'] ?? RECOMMENDATION.hold
  const overall = Number(screening.overall_score ?? 0)
  const source = profiles?.[0]

  const checklist = [
    { ok: Boolean(resume?.extracted_text), label: `CV ${resume ? `${resume.extracted_text.length.toLocaleString()} ตัวอักษร` : ''}` },
    { ok: Boolean(source), label: source ? `โปรไฟล์จาก ${SOURCE_LABEL[source.source] ?? source.source}` : 'โปรไฟล์จากแหล่งภายนอก' },
    { ok: Boolean(candidate.email), label: 'อีเมลติดต่อ' },
    { ok: Boolean(candidate.phone), label: 'เบอร์โทร' },
    { ok: candidate.years_experience != null, label: 'ปีประสบการณ์ที่ระบุได้' },
  ]
  const completeness = Math.round((checklist.filter((c) => c.ok).length / checklist.length) * 100)

  return (
    <>
      <PageHeader
        title={candidate.full_name}
        description={`สมัคร ${job.title}${application ? ` · อยู่ stage ${application.stage}` : ''}${
          candidate.primary_source
            ? ` · มาจาก ${SOURCE_LABEL[candidate.primary_source] ?? candidate.primary_source}`
            : ''
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/score-card"
              className="flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[13px] text-muted no-underline transition hover:border-accent hover:text-accent"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M15 6l-6 6 6 6" />
              </svg>
              กลับไปรายการ
            </Link>
        {cvUrl && (
          <a
            href={cvUrl}
            target="_blank"
            rel="noreferrer"
            className="flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[13px] text-muted no-underline transition hover:border-accent hover:text-accent"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M6 3h8l4 4v14H6z" />
              <path d="M14 3v4h4" />
            </svg>
            ดู CV ต้นฉบับ (PDF)
          </a>
        )}
            <form action={generateBrief}>
              <input type="hidden" name="screening_id" value={screening.id} />
              <SubmitButton
                className="h-8 rounded-md bg-accent px-3 text-[13px] font-semibold text-on-solid hover:bg-accent-ink"
                pendingText="กำลังสรุป…"
              >
                {brief ? 'สร้างสรุปใหม่' : 'สร้างสรุปสำหรับทีมสัมภาษณ์'}
              </SubmitButton>
            </form>
          </div>
        }
      />

      <PageBody className="grid items-start gap-3.5 lg:grid-cols-[1fr_322px]">
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col rounded-lg border border-line-strong bg-card md:flex-row">
            <div className="flex w-full flex-none flex-col gap-2 border-b border-line px-[18px] py-4 md:w-[196px] md:border-r md:border-b-0">
              <div className="text-[11.5px] font-semibold tracking-[0.05em] text-faint">คะแนนรวม</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-[48px]/[0.95] font-semibold">{overall.toFixed(1)}</span>
                <span className="text-[15px] text-faint">/10</span>
              </div>
              <Bars score={overall} height="h-1.5" />
              <div className="text-[12px] text-faint">
                อันดับ {rank || '—'} จาก {ranked.length} คนที่ประเมิน CV ในตำแหน่งนี้
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-2.5 px-[18px] py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[13.5px] font-semibold ${rec.className}`}>
                  แนะนำ: {rec.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-dashed border-accent bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                  ผลจาก AI · ยังไม่ยืนยัน
                </span>
                <span className="text-[12px] text-faint">
                  {CONFIDENCE[scores.confidence ?? 'medium']} — ข้อมูลครบ {completeness}%
                </span>
              </div>
              <p className="text-[16px]/[1.7] text-pretty">{scores.summary}</p>
              <div className="flex flex-wrap gap-2.5 pt-0.5">
                <MiniScore label="Skills fit" value={scores.skills_fit?.score} />
                <MiniScore label="Experience fit" value={scores.experience_fit?.score} />
                <MiniScore label="Culture / communication" value={scores.culture_fit?.score} />
              </div>
            </div>
          </div>

          {brief && <BriefCard brief={brief} />}

          <DimensionCard title="Skills fit" dimension={scores.skills_fit} />
          <DimensionCard title="Experience fit" dimension={scores.experience_fit} />
          <DimensionCard title="Culture / communication fit" dimension={scores.culture_fit} warnContext />

          <div className="grid gap-3.5 md:grid-cols-2">
            <ListCard title="จุดแข็ง" titleClass="text-good" items={(screening.strengths ?? []) as string[]} tone="good" />
            <ListCard
              title="จุดที่ยังขาด / ต้องเช็ค"
              titleClass="text-warn"
              items={(screening.gaps ?? []) as string[]}
              tone="warn"
            />
          </div>

          <div className="rounded-lg border border-line bg-card">
            <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
              <div className="text-[13.5px] font-semibold">คำถามที่ควรถามใน prescreen call</div>
              <span className="inline-flex items-center rounded border border-dashed border-accent bg-accent-soft px-1.5 py-px text-[11px] font-semibold text-accent">
                AI ร่าง
              </span>
            </div>
            {((screening.questions ?? []) as CvScreen['prescreen_questions']).map((q, i) => (
              <div key={i} className="flex gap-2.5 border-b border-line bg-subtle/70 px-4 py-3 last:border-b-0">
                <div className="w-5 flex-none font-mono text-[13px] text-faint">{String(i + 1).padStart(2, '0')}</div>
                <div className="flex flex-1 flex-col gap-0.5">
                  <div className="text-[15px]/[1.55] text-pretty">“{q.question}”</div>
                  <div className="text-[12px] text-muted text-pretty">
                    เช็ค: {q.why_ask}
                    {q.targets_gap && ` · ผูกกับ: ${q.targets_gap}`}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="px-0.5 font-mono text-[11.5px] text-faint">
            model: {screening.model} · prompt: {screening.prompt_version} · run{' '}
            {new Date(screening.created_at).toLocaleString('th-TH', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            · ใช้ CV {resume ? `${resume.extracted_text.length.toLocaleString()} ตัวอักษร` : '—'}
          </div>
        </div>

        <div className="flex flex-col gap-3.5">
          <div className="rounded-lg border border-line bg-card">
            <div className="border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold">ขั้นต่อไป</div>
            <div className="flex flex-col gap-1.5 px-4 py-3.5">
              <form action={decide}>
                <input type="hidden" name="screening_id" value={screening.id} />
                <input type="hidden" name="stage" value="prescreen_call" />
                <SubmitButton
                  className="flex h-8 w-full items-center justify-center rounded-md bg-accent text-[13.5px] font-semibold text-on-solid"
                  pendingText="กำลังบันทึก…"
                >
                  ส่งเข้ารอบ prescreen call
                </SubmitButton>
              </form>
              <div className="flex gap-1.5">
                <form action={decide} className="flex-1">
                  <input type="hidden" name="screening_id" value={screening.id} />
                  <input type="hidden" name="stage" value="screening" />
                  <SubmitButton className="h-[30px] w-full rounded-md border border-line-strong text-[12.5px] text-muted">
                    พักไว้ก่อน
                  </SubmitButton>
                </form>
                <form action={decide} className="flex-1">
                  <input type="hidden" name="screening_id" value={screening.id} />
                  <input type="hidden" name="stage" value="rejected" />
                  <SubmitButton className="h-[30px] w-full rounded-md border border-line-strong text-[12.5px] text-danger">
                    ปฏิเสธ
                  </SubmitButton>
                </form>
              </div>
              <div className="text-center text-[11.5px] text-faint">
                {application ? `ตอนนี้อยู่ stage ${application.stage}` : 'ยังไม่มีใบสมัครสำหรับตำแหน่งนี้'}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-card">
            <div className="border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold">ข้อมูลผู้สมัคร</div>
            <Row label="อีเมล" value={candidate.email} mono />
            <Row label="โทรศัพท์" value={candidate.phone} mono />
            <Row
              label="ประสบการณ์รวม"
              value={candidate.years_experience != null ? `${candidate.years_experience} ปี` : null}
            />
            <Row label="ตำแหน่งปัจจุบัน" value={candidate.current_title} />
            <Row label="บริษัท" value={candidate.current_company} />
            <Row label="พื้นที่" value={candidate.location} last />
          </div>

          <div className="rounded-lg border border-line bg-card">
            <div className="flex items-center justify-between border-b border-line bg-subtle/70 px-4 py-3">
              <div className="text-[13px] font-semibold">ความครบของข้อมูล</div>
              <div className="font-mono text-[13px] font-semibold">{completeness}%</div>
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3.5">
              <div className="mb-1 h-1.5 rounded-full bg-line">
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${completeness}%` }} />
              </div>
              {checklist.map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-1.5 text-[12.5px] ${item.ok ? '' : 'text-faint'}`}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth="2.5"
                    stroke="currentColor"
                    className={item.ok ? 'text-good' : 'text-faint'}
                  >
                    {item.ok ? <path d="M5 12.5l4.5 4.5L19 7" /> : <path d="M6 6l12 12M18 6L6 18" />}
                  </svg>
                  {item.label}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-card">
            <div className="border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold">ประวัติการดำเนินการ</div>
            <div className="flex flex-col gap-2 px-4 py-3.5">
              {(history ?? []).map((row, i) => (
                <TimelineRow
                  key={`s${i}`}
                  at={row.created_at}
                  text={
                    row.kind === 'cv_screen'
                      ? `AI ประเมิน CV เสร็จ · ${Number(row.overall_score ?? 0).toFixed(1)}`
                      : `AI จัดอันดับจาก sourcing · ${Number(row.overall_score ?? 0).toFixed(1)}`
                  }
                />
              ))}
              {application && <TimelineRow at={application.applied_at} text="เปิดใบสมัครสำหรับตำแหน่งนี้" />}
              {source && (
                <TimelineRow
                  at={source.fetched_at}
                  text={`พบโปรไฟล์จาก ${SOURCE_LABEL[source.source] ?? source.source}${source.is_fixture ? ' (ข้อมูลตัวอย่าง)' : ''}`}
                />
              )}
            </div>
          </div>
        </div>
      </PageBody>
    </>
  )
}

function Bars({ score, height = 'h-1' }: { score: number; height?: string }) {
  const filled = Math.max(0, Math.min(5, Math.round(score / 2)))
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={`${height} flex-1 rounded-[1px] ${i < filled ? 'bg-accent' : 'bg-line'}`} />
      ))}
    </div>
  )
}

function MiniScore({ label, value }: { label: string; value?: number }) {
  const score = value ?? 0
  const tone = score >= 8 ? 'text-good' : score >= 6 ? 'text-accent' : 'text-warn'
  return (
    <div className="flex min-w-[150px] flex-1 flex-col gap-1.5 rounded-lg border border-line bg-subtle px-3 py-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[12.5px] text-muted">{label}</span>
        <span className={`font-mono text-[18px] font-semibold ${tone}`}>{score.toFixed(1)}</span>
      </div>
      <Bars score={score} />
    </div>
  )
}

function DimensionCard({
  title,
  dimension,
  warnContext,
}: {
  title: string
  dimension?: Dimension
  warnContext?: boolean
}) {
  if (!dimension) return null
  return (
    <div className="rounded-lg border border-line bg-card">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line bg-subtle/70 px-4 py-3">
        <div className="text-[13.5px] font-semibold">{title}</div>
        <div
          className={`rounded-md px-2 py-0.5 font-mono text-[15px] font-semibold ${
            dimension.score >= 8
              ? 'bg-good-soft text-good'
              : dimension.score >= 6
                ? 'bg-accent-soft text-accent'
                : 'bg-warn-soft text-warn'
          }`}
        >
          {dimension.score.toFixed(1)}
        </div>
        <div className="w-24">
          <Bars score={dimension.score} />
        </div>
        <div className="flex-1" />
        <div className={`text-[12px] ${warnContext ? 'text-warn' : 'text-faint'}`}>{dimension.context}</div>
      </div>
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <p className="text-[14px]/[1.7] text-pretty">{dimension.reasoning}</p>
        {dimension.evidence?.length > 0 && (
          <details className="group rounded-lg border border-line bg-subtle/60">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[12.5px] font-semibold text-accent">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="size-3.5 transition group-open:rotate-90"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
              ข้อความจาก CV ที่ใช้อ้างอิง ({dimension.evidence.length})
              {dimension.evidence.some((item) => item.weakens) && (
                <span className="rounded bg-warn-soft px-1.5 py-px text-[11px] font-semibold text-warn">
                  มีจุดที่หักคะแนน
                </span>
              )}
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3">
              {dimension.evidence.map((item, i) => (
                <div
                  key={i}
                  className={`rounded-r-md border-l-[3px] px-3 py-2 ${
                    item.weakens ? 'border-warn bg-warn-soft' : 'border-line-strong bg-card'
                  }`}
                >
                  <div className="text-[14px]/[1.65] text-pretty">“{item.quote}”</div>
                  <div className={`pt-1.5 text-[12px] ${item.weakens ? 'text-warn' : 'text-faint'}`}>
                    ยกจาก CV — {item.where}
                    {item.weakens && ' · ข้อความนี้คือเหตุผลที่หักคะแนน'}
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}

function ListCard({
  title,
  titleClass,
  items,
  tone,
}: {
  title: string
  titleClass: string
  items: string[]
  tone: 'good' | 'warn'
}) {
  return (
    <div className="rounded-lg border border-line bg-card">
      <div className={`border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold ${titleClass}`}>{title}</div>
      <div className="flex flex-col gap-1.5 px-4 py-3">
        {items.map((item, i) => (
          <div key={i} className="flex gap-2 text-[14px]/[1.55]">
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth="2.5"
              stroke="currentColor"
              className={`mt-[3px] flex-none ${tone === 'good' ? 'text-good' : 'text-warn'}`}
            >
              {tone === 'good' ? <path d="M5 12.5l4.5 4.5L19 7" /> : <path d="M5 12h14" />}
            </svg>
            <span className="text-pretty">{item}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function BriefCard({ brief }: { brief: InterviewBrief }) {
  return (
    <div className="rounded-lg border border-accent bg-card">
      <div className="flex items-center gap-2 border-b border-line bg-accent-soft px-4 py-3">
        <div className="text-[13.5px] font-semibold text-accent">สรุปสำหรับทีมสัมภาษณ์</div>
        <div className="flex-1" />
        <div className="text-[11.5px] text-accent">HR + hiring manager อ่านก่อนเข้าห้อง</div>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <div className="text-[14px] font-semibold text-pretty">{brief.headline}</div>
        <div className="flex flex-col gap-1">
          {brief.overview.map((line, i) => (
            <div key={i} className="text-[15px]/[1.6] text-pretty">
              • {line}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">จุดที่ต้องเจาะ</div>
          {brief.focus_areas.map((area, i) => (
            <div key={i} className="rounded-md border border-line bg-subtle px-2.5 py-2">
              <div className="text-[13px] font-semibold">{area.topic}</div>
              <div className="text-[12.5px] text-muted text-pretty">{area.why}</div>
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <QuestionList title="HR ถาม" items={brief.hr_questions} />
          <QuestionList title="Hiring manager ถาม" items={brief.manager_questions} />
        </div>

        {brief.logistics_to_confirm.length > 0 && (
          <div className="rounded-md border border-warn bg-warn-soft px-2.5 py-2">
            <div className="text-[11.5px] font-semibold tracking-[0.04em] text-warn">ต้องเคลียร์ให้ได้ในรอบนี้</div>
            {brief.logistics_to_confirm.map((item, i) => (
              <div key={i} className="text-[13.5px]/[1.55]">
                • {item}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function QuestionList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">{title}</div>
      {items.map((item, i) => (
        <div key={i} className="text-[14px]/[1.55] text-pretty">
          {i + 1}. {item}
        </div>
      ))}
    </div>
  )
}

function Row({ label, value, mono, last }: { label: string; value?: string | null; mono?: boolean; last?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 px-3.5 py-1.5 text-[12.5px] ${last ? '' : 'border-b border-line'}`}>
      <span className="text-faint">{label}</span>
      <span className={`text-right ${mono ? 'font-mono text-[12px]' : ''} ${value ? '' : 'text-warn'}`}>
        {value ?? 'ไม่ได้ระบุ'}
      </span>
    </div>
  )
}

function TimelineRow({ at, text }: { at: string; text: string }) {
  return (
    <div className="flex gap-2.5">
      <div className="w-14 flex-none font-mono text-[11.5px] text-faint">
        {new Date(at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
      </div>
      <div className="text-[12.5px] text-pretty">{text}</div>
    </div>
  )
}
