import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { UploadForm } from './upload-form'
import { RECOMMENDATION } from './recommendation'
import { Pagination, PAGE_SIZE } from '@/components/pagination'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

export default async function ScoreCardListPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam ?? 1) || 1)
  const supabase = await createClient()

  const [{ data: jobs }, { data: candidates }, { data: screenings, count: total }] = await Promise.all([
    supabase.from('jobs').select('id, title').eq('status', 'open').order('created_at'),
    supabase.from('candidates').select('id, full_name, current_title').order('full_name').limit(200),
    supabase
      .from('screenings')
      .select('id, overall_score, scores, created_at, candidates(full_name), jobs(title)', { count: 'exact' })
      .eq('kind', 'cv_screen')
      .order('created_at', { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
  ])

  return (
    <>
      <PageHeader
        title="ประเมิน CV"
        description="อัปโหลด PDF หรือวางข้อความ — AI ให้คะแนน 3 ด้านพร้อมยกข้อความจาก CV มาอ้างอิงทุกคะแนน"
      />
      <PageBody className="grid items-start gap-3.5 lg:grid-cols-[392px_1fr]">
      <UploadForm
        jobs={(jobs ?? []).map((job) => ({ id: job.id, label: job.title }))}
        candidates={(candidates ?? []).map((c) => ({
          id: c.id,
          label: c.current_title ? `${c.full_name} — ${c.current_title}` : c.full_name,
        }))}
      />

      <div className="flex flex-col rounded-lg border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
          <div className="text-[13.5px] font-semibold">ผลประเมิน CV ล่าสุด</div>
          <div className="text-[12.5px] text-faint">{total ?? screenings?.length ?? 0} รายการ</div>
        </div>

        {!screenings?.length ? (
          <div className="flex flex-col gap-1 px-3.5 py-8 text-center">
            <div className="text-[14px] font-semibold">ยังไม่มีผลประเมิน</div>
            <div className="text-[12.5px] text-muted">
              อัปโหลด CV ทางซ้าย ระบบจะให้คะแนน 3 ด้าน พร้อมคำถามที่ควรถามในรอบ prescreen
            </div>
          </div>
        ) : (
          screenings.map((row) => {
            const scores = (row.scores ?? {}) as { recommendation?: string; summary?: string }
            const candidate = row.candidates as unknown as { full_name: string } | null
            const job = row.jobs as unknown as { title: string } | null
            const rec = RECOMMENDATION[scores.recommendation ?? 'hold'] ?? RECOMMENDATION.hold
            return (
              <Link
                key={row.id}
                href={`/score-card/${row.id}`}
                className="flex items-start gap-3 border-b border-line px-4 py-3.5 no-underline last:border-b-0 hover:bg-subtle"
              >
                <div className="flex w-12 flex-none flex-col items-center">
                  <span className="font-mono text-[19px] font-semibold text-ink">
                    {Number(row.overall_score ?? 0).toFixed(1)}
                  </span>
                  <span className="text-[10.5px] text-faint">/10</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-ink">{candidate?.full_name ?? '—'}</span>
                    <span className="text-[12px] text-muted">{job?.title}</span>
                    <span className={`rounded border px-1.5 py-px text-[11.5px] font-semibold ${rec.className}`}>
                      {rec.label}
                    </span>
                  </div>
                  <div className="line-clamp-2 text-[12.5px] text-muted text-pretty">{scores.summary}</div>
                </div>
                <div className="flex-none text-[11.5px] text-faint">
                  {new Date(row.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
                </div>
              </Link>
            )
          })
        )}
        <Pagination page={page} total={total ?? 0} params={{}} />
      </div>
      </PageBody>
    </>
  )
}
