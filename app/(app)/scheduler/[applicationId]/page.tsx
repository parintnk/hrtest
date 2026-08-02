import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient, getUser } from '@/lib/supabase/server'
import { getConnection, freeBusy } from '@/lib/google/calendar'
import { BookingBoard, type Busy } from './booking-board'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16]

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ applicationId: string }>
  searchParams: Promise<{ week?: string }>
}) {
  const { applicationId } = await params
  const { week } = await searchParams
  const supabase = await createClient()
  const user = await getUser()

  const { data: application } = await supabase
    .from('applications')
    .select('id, stage, candidates(id, full_name, email, current_title), jobs(id, title)')
    .eq('id', applicationId)
    .single()
  if (!application) notFound()

  const candidate = application.candidates as unknown as {
    id: string
    full_name: string
    email: string | null
    current_title: string | null
  }
  const job = application.jobs as unknown as { id: string; title: string }

  const [{ data: screening }, { data: existing }] = await Promise.all([
    supabase
      .from('screenings')
      .select('questions, prompt_version')
      .eq('candidate_id', candidate.id)
      .eq('job_id', job.id)
      .eq('kind', 'cv_screen')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('interviews')
      .select('id, application_id, starts_at, ends_at, status, kind, meet_url, applications(candidates(full_name))')
      .in('status', ['scheduled', 'rescheduled']),
  ])

  // สัปดาห์ที่แสดง: จันทร์ของสัปดาห์ที่เลือก (ค่า default = สัปดาห์นี้)
  const base = week ? new Date(week) : new Date()
  const monday = new Date(base)
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7))
  monday.setHours(0, 0, 0, 0)
  // เปิดหน้ามาวันเสาร์/อาทิตย์ สัปดาห์ตาม ISO จะหมดไปแล้วทั้งสัปดาห์ — เด้งไปสัปดาห์ถัดไปให้เลย
  if (!week && monday.getTime() + 5 * 86_400_000 < Date.now()) monday.setDate(monday.getDate() + 7)
  const days = Array.from({ length: 5 }, (_, i) => {
    const day = new Date(monday)
    day.setDate(monday.getDate() + i)
    return day.toISOString()
  })
  const weekEnd = new Date(monday)
  weekEnd.setDate(monday.getDate() + 5)

  const questions = (screening?.questions ?? []) as { question: string; why_ask?: string }[]
  const agenda = [
    `สวัสดีครับ/ค่ะ คุณ${candidate.full_name}`,
    `ขอนัดพูดคุยเกี่ยวกับตำแหน่ง ${job.title} ครับ/ค่ะ`,
    '',
    ...(questions.length ? ['หัวข้อที่จะคุย:', ...questions.map((q, i) => `${i + 1}. ${q.question}`)] : []),
  ].join('\n')

  const hrEmail = user?.email ?? ''
  const managerEmail = process.env.HIRING_MANAGER_EMAIL ?? ''

  const connection = await getConnection(supabase)
  let busy: Busy[] = []
  if (connection) {
    try {
      busy = await freeBusy(
        connection,
        [hrEmail, managerEmail].filter(Boolean),
        monday.toISOString(),
        weekEnd.toISOString(),
      )
    } catch {
      busy = [] // ปฏิทินอ่านไม่ได้ก็ยังจัดนัดได้ แค่ไม่มีข้อมูลมาวาดทับ
    }
  }

  const ourEvents = (existing ?? []).map((row) => {
    const app = row.applications as unknown as { candidates: { full_name: string } } | null
    return {
      id: row.id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      label: `${row.kind === 'prescreen_call' ? 'Prescreen' : 'สัมภาษณ์'}: ${app?.candidates.full_name ?? ''}`,
    }
  })

  // ถ้าใบสมัครนี้มีนัดอยู่แล้ว หน้าจะกลายเป็นโหมด "เลื่อนนัด"
  const current = (existing ?? []).find((row) => row.application_id === applicationId) ?? null

  return (
    <>
      <PageHeader
        title={`นัดสัมภาษณ์: ${candidate.full_name}`}
        description={`${candidate.current_title ?? job.title}${candidate.email ? ` · ${candidate.email}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/scheduler"
              className="flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[13px] text-muted no-underline transition hover:border-accent hover:text-accent"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M15 6l-6 6 6 6" />
              </svg>
              กลับ
            </Link>
        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-[2px] border border-line-strong bg-line" />
            นัดที่มีอยู่
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-[2px] border border-dashed border-faint bg-subtle" />
            ปฏิทิน Google
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-[2px] border border-accent bg-accent-soft" />
            ช่องที่เลือก
          </span>
        </div>
          </div>
        }
      />

      <BookingBoard
        applicationId={application.id}
        candidateName={candidate.full_name}
        candidateEmail={candidate.email}
        days={days}
        hours={HOURS}
        events={ourEvents}
        busy={busy}
        defaultAgenda={agenda}
        hrEmail={hrEmail}
        managerEmail={managerEmail}
        googleConnected={Boolean(connection)}
        questionSource={screening ? `ดึงจาก score card (${screening.prompt_version})` : null}
        weekStart={monday.toISOString()}
        currentInterview={
          current
            ? { id: current.id, startsAt: current.starts_at, meetUrl: current.meet_url }
            : null
        }
      />
    </>
  )
}
