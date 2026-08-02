import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { googleConfigured, getConnection } from '@/lib/google/calendar'
import { STAGE_LABEL } from '@/lib/types'
import { SubmitButton } from '@/components/submit-button'
import { ConfirmButton } from '@/components/confirm-button'
import { FlashToast } from '@/components/flash-toast'
import { cancelInterview, disconnectGoogle } from './actions'
import { PageHeader, PageBody } from '@/components/page-header'

export const dynamic = 'force-dynamic'

const ERRORS: Record<string, string> = {
  google_env: 'ยังไม่ได้ตั้ง GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET ใน .env.local',
  google_denied: 'ยกเลิกการเชื่อมต่อกับ Google',
  google_no_refresh: 'Google ไม่ได้ส่ง refresh token กลับมา — ถอนสิทธิ์แอปที่ myaccount.google.com แล้วลองใหม่',
  google_exchange: 'แลก token กับ Google ไม่สำเร็จ ตรวจ redirect URI ให้ตรงกับที่ตั้งใน Google Cloud',
}

export default async function SchedulerPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string; booked?: string }>
}) {
  const { error, connected, booked } = await searchParams
  const supabase = await createClient()
  const connection = await getConnection(supabase)

  const [{ data: waiting }, { data: interviews }] = await Promise.all([
    supabase
      .from('applications')
      .select('id, stage, updated_at, candidates(full_name, email, current_title), jobs(title)')
      .in('stage', ['screening', 'prescreen_call', 'first_interview'])
      .order('updated_at', { ascending: false }),
    supabase
      .from('interviews')
      .select(
        'id, starts_at, ends_at, kind, status, meet_url, google_event_id, application_id, applications(candidates(full_name), jobs(title))',
      )
      .in('status', ['scheduled', 'rescheduled'])
      .order('starts_at'),
  ])

  const scheduledIds = new Set((interviews ?? []).map((row) => row.application_id))

  return (
    <>
      <PageHeader
        title="นัดสัมภาษณ์"
        description="เลือกช่วงเวลาจากตารางสัปดาห์ ระบบเตือนเมื่อเวลาชนกับนัดเดิมของผู้เข้าร่วม"
      />
      <PageBody className="grid items-start gap-3.5 lg:grid-cols-[1fr_402px]">
      <div className="flex flex-col gap-3.5">
        {error && <FlashToast kind="error" title="เชื่อมต่อ Google ไม่สำเร็จ" detail={ERRORS[error] ?? undefined} />}
        {connected && <FlashToast kind="success" title="เชื่อมต่อ Google Calendar เรียบร้อย" />}
        {booked && (
          <FlashToast kind="success" title="บันทึกนัดเรียบร้อย" detail="invite ถูกส่งให้ผู้เข้าร่วมแล้ว" />
        )}

        <div className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">รอจัดนัด</div>
            <div className="text-[12.5px] text-faint">
              {(waiting ?? []).filter((row) => !scheduledIds.has(row.id)).length} คน
            </div>
          </div>
          {(waiting ?? [])
            .filter((row) => !scheduledIds.has(row.id))
            .map((row) => {
              const candidate = row.candidates as unknown as { full_name: string; current_title: string | null }
              const job = row.jobs as unknown as { title: string }
              return (
                <div key={row.id} className="flex flex-wrap items-center gap-3 border-b border-line bg-subtle/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-subtle">
                  <div className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                    {candidate.full_name.slice(0, 2)}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="text-[13.5px] font-semibold">{candidate.full_name}</div>
                    <div className="truncate text-[12px] text-muted">
                      {job.title} · อยู่ stage {STAGE_LABEL[row.stage] ?? row.stage}
                    </div>
                  </div>
                  <Link
                    href={`/scheduler/${row.id}`}
                    className="h-8 rounded-md bg-accent px-3 text-[12.5px] font-semibold leading-8 text-on-solid no-underline transition hover:bg-accent-ink"
                  >
                    จัดนัด
                  </Link>
                </div>
              )
            })}
          {!(waiting ?? []).filter((row) => !scheduledIds.has(row.id)).length && (
            <div className="px-3.5 py-6 text-center text-[12.5px] text-muted">
              ไม่มีใครรอจัดนัด — ผู้สมัครจะโผล่ที่นี่เมื่อถูกย้ายเข้า stage screening ขึ้นไป
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13.5px] font-semibold">นัดที่ยืนยันแล้ว</div>
            <div className="text-[12.5px] text-faint">{interviews?.length ?? 0} รายการ</div>
          </div>
          {(interviews ?? []).map((row) => {
            const application = row.applications as unknown as {
              candidates: { full_name: string }
              jobs: { title: string }
            }
            return (
              <div key={row.id} className="flex flex-wrap items-center gap-3 border-b border-line bg-subtle/70 px-4 py-3 last:border-b-0">
                <div className="w-28 flex-none font-mono text-[12px] text-muted">
                  {new Date(row.starts_at).toLocaleString('th-TH', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="text-[13.5px] font-semibold">{application.candidates.full_name}</div>
                  <div className="truncate text-[12px] text-muted">
                    {row.kind === 'prescreen_call' ? 'Prescreen call' : 'สัมภาษณ์'} · {application.jobs.title}
                    {row.status === 'rescheduled' && ' · เลื่อนแล้ว'}
                  </div>
                </div>
                {row.meet_url ? (
                  <a href={row.meet_url} target="_blank" rel="noreferrer" className="text-[12.5px] no-underline">
                    เปิด Meet
                  </a>
                ) : (
                  <span className="text-[12px] text-warn">ไม่มี Meet link</span>
                )}
                <Link href={`/scheduler/${row.application_id}`} className="text-[12.5px] no-underline">
                  เลื่อนนัด
                </Link>
                <ConfirmButton
                  onConfirm={async () => {
                    'use server'
                    const fd = new FormData()
                    fd.set('interview_id', row.id)
                    await cancelInterview(fd)
                  }}
                  title={`ยกเลิกนัดของ ${application.candidates.full_name}`}
                  consequences={[
                    'event บน Google Calendar จะถูกลบ และผู้เข้าร่วมได้รับแจ้งยกเลิก',
                    'stage ของใบสมัครจะย้อนกลับไปก่อนนัด',
                  ]}
                  confirmLabel="ยกเลิกนัด"
                  className="h-7 rounded-md border border-line-strong px-2.5 text-[12.5px] text-danger"
                >
                  ยกเลิกนัด
                </ConfirmButton>
              </div>
            )
          })}
          {!interviews?.length && (
            <div className="px-3.5 py-6 text-center text-[12.5px] text-muted">ยังไม่มีนัดที่ยืนยัน</div>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card">
        <div className="border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold">Google Calendar</div>
        <div className="flex flex-col gap-2 px-4 py-3.5">
          {connection ? (
            <>
              <div className="flex items-center gap-1.5 text-[12.5px]">
                <span className="size-2 rounded-full bg-good" />
                เชื่อมกับ {connection.account_email ?? 'บัญชี Google'} แล้ว
              </div>
              <div className="text-[12px] text-muted">
                สร้างนัดจะได้ Meet link อัตโนมัติ และยกเลิกนัดจะลบ event ออกจากปฏิทินจริง
              </div>
              <form action={disconnectGoogle}>
                <SubmitButton className="h-7 w-full rounded-md border border-line-strong text-[12.5px] text-muted">
                  ยกเลิกการเชื่อมต่อ
                </SubmitButton>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 text-[12.5px]">
                <span className="size-2 rounded-full bg-warn" />
                ยังไม่ได้เชื่อม
              </div>
              <div className="text-[12px] text-muted text-pretty">
                ตอนนี้ยังจัดนัดได้ ระบบจะบันทึกเวลาและตรวจนัดซ้อนให้ แต่จะ<b>ไม่มี</b> event บน Google Calendar
                และไม่มี Meet link
              </div>
              {googleConfigured() ? (
                <a
                  href="/api/google/connect"
                  className="flex h-8 items-center justify-center rounded-md bg-accent text-[13px] font-semibold text-on-solid no-underline"
                >
                  เชื่อมกับ Google Calendar
                </a>
              ) : (
                <div className="rounded-md bg-warn-soft px-2.5 py-2 text-[12px] text-warn text-pretty">
                  ต้องตั้ง <code className="font-mono">GOOGLE_CLIENT_ID</code> และ{' '}
                  <code className="font-mono">GOOGLE_CLIENT_SECRET</code> ใน .env.local ก่อน
                  แล้วใส่ redirect URI เป็น <code className="font-mono">http://localhost:3000/api/google/callback</code>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      </PageBody>
    </>
  )
}
