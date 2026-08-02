'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createEvent, deleteEvent, getConnection, updateEvent } from '@/lib/google/calendar'
import type { Stage } from '@/lib/types'

export type Conflict = {
  interview_id: string
  email: string
  starts_at: string
  ends_at: string
  agenda: string | null
  candidate: string
}

const STAGE_OF: Record<string, Stage> = {
  prescreen_call: 'prescreen_call',
  first_interview: 'first_interview',
}

export async function findConflicts(
  emails: string[],
  startsAt: string,
  endsAt: string,
  excludeId?: string,
): Promise<Conflict[]> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('find_interview_conflicts', {
    p_emails: emails,
    p_start: startsAt,
    p_end: endsAt,
    p_exclude: excludeId ?? null,
  })
  return (data ?? []) as Conflict[]
}

export type ScheduleState = { error?: string; conflicts?: Conflict[] } | null

export async function scheduleInterview(_prev: ScheduleState, formData: FormData): Promise<ScheduleState> {
  const applicationId = String(formData.get('application_id'))
  const kind = String(formData.get('kind') ?? 'first_interview')
  const startsAt = String(formData.get('starts_at'))
  const minutes = Number(formData.get('minutes') ?? 45)
  const agenda = String(formData.get('agenda') ?? '').trim()
  const force = formData.get('force') === '1'
  const emails = String(formData.get('attendees') ?? '')
    .split(/[\s,]+/)
    .map((email) => email.trim())
    .filter(Boolean)

  if (!startsAt) return { error: 'เลือกเวลาก่อน' }
  if (!emails.length) return { error: 'ต้องมีผู้เข้าร่วมอย่างน้อยหนึ่งคน' }

  const start = new Date(startsAt)
  if (Number.isNaN(start.getTime())) return { error: 'เวลาไม่ถูกต้อง' }
  const end = new Date(start.getTime() + minutes * 60_000)

  const conflicts = await findConflicts(emails, start.toISOString(), end.toISOString())
  // เตือนแต่ไม่บล็อก — บาง org นัดซ้อนจริงถ้า manager ไม่จำเป็นต้องอยู่ทั้ง session
  if (conflicts.length && !force) return { conflicts }

  const supabase = await createClient()
  const { data: application } = await supabase
    .from('applications')
    .select('id, stage, candidates(full_name, email), jobs(title)')
    .eq('id', applicationId)
    .single()
  if (!application) return { error: 'ไม่พบใบสมัครนี้' }

  const candidate = application.candidates as unknown as { full_name: string; email: string | null }
  const job = application.jobs as unknown as { title: string }
  const summary = `${kind === 'prescreen_call' ? 'Prescreen call' : 'สัมภาษณ์'}: ${candidate.full_name} — ${job.title}`
  const inviteEmails = [...new Set([...emails, ...(candidate.email ? [candidate.email] : [])])]

  let googleEventId: string | null = null
  let meetUrl: string | null = null
  try {
    const connection = await getConnection(supabase)
    if (connection) {
      const event = await createEvent(connection, {
        summary,
        description: agenda,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        attendees: inviteEmails,
      })
      googleEventId = event.id
      meetUrl = event.meetUrl
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'สร้าง event บน Google Calendar ไม่สำเร็จ' }
  }

  const { data: interview, error: insertError } = await supabase
    .from('interviews')
    .insert({
      application_id: applicationId,
      kind,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      google_event_id: googleEventId,
      meet_url: meetUrl,
      agenda,
      previous_stage: application.stage,
      status: 'scheduled',
    })
    .select('id')
    .single()
  if (insertError) return { error: `บันทึกนัดไม่สำเร็จ: ${insertError.message}` }

  await supabase.from('interview_attendees').insert(
    emails.map((email, index) => ({
      interview_id: interview.id,
      email,
      role: index === 0 ? 'hr' : 'manager',
    })),
  )

  await supabase
    .from('applications')
    .update({ stage: STAGE_OF[kind] ?? 'first_interview', updated_at: new Date().toISOString() })
    .eq('id', applicationId)

  revalidatePath('/scheduler')
  revalidatePath('/tracker')
  redirect(`/scheduler?booked=${interview.id}`)
}

export async function rescheduleInterview(formData: FormData) {
  const interviewId = String(formData.get('interview_id'))
  const startsAt = String(formData.get('starts_at'))
  const minutes = Number(formData.get('minutes') ?? 45)
  if (!startsAt) return

  const start = new Date(startsAt)
  const end = new Date(start.getTime() + minutes * 60_000)
  const supabase = await createClient()

  const { data: interview } = await supabase
    .from('interviews')
    .select('id, google_event_id, agenda, application_id, applications(candidates(full_name, email), jobs(title))')
    .eq('id', interviewId)
    .single()
  if (!interview) return

  const application = interview.applications as unknown as {
    candidates: { full_name: string; email: string | null }
    jobs: { title: string }
  }
  const { data: attendees } = await supabase
    .from('interview_attendees')
    .select('email')
    .eq('interview_id', interviewId)

  const connection = await getConnection(supabase)
  if (connection && interview.google_event_id) {
    await updateEvent(connection, interview.google_event_id, {
      summary: `สัมภาษณ์: ${application.candidates.full_name} — ${application.jobs.title}`,
      description: interview.agenda ?? '',
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      attendees: [
        ...(attendees ?? []).map((a) => a.email),
        ...(application.candidates.email ? [application.candidates.email] : []),
      ],
    })
  }

  await supabase
    .from('interviews')
    .update({ starts_at: start.toISOString(), ends_at: end.toISOString(), status: 'rescheduled' })
    .eq('id', interviewId)

  revalidatePath('/scheduler')
}

/** ยกเลิก: ลบ event บน Google ด้วย แล้วย้อน stage กลับไปก่อนนัด */
export async function cancelInterview(formData: FormData) {
  const interviewId = String(formData.get('interview_id'))
  const supabase = await createClient()

  const { data: interview } = await supabase
    .from('interviews')
    .select('id, google_event_id, application_id, previous_stage')
    .eq('id', interviewId)
    .single()
  if (!interview) return

  const connection = await getConnection(supabase)
  if (connection && interview.google_event_id) {
    try {
      await deleteEvent(connection, interview.google_event_id)
    } catch {
      // event อาจถูกลบจากฝั่ง Google ไปแล้ว — ไม่ต้องขวางการยกเลิกฝั่งเรา
    }
  }

  await supabase.from('interviews').update({ status: 'cancelled' }).eq('id', interviewId)

  if (interview.previous_stage) {
    await supabase
      .from('applications')
      .update({ stage: interview.previous_stage, updated_at: new Date().toISOString() })
      .eq('id', interview.application_id)
  }

  revalidatePath('/scheduler')
  revalidatePath('/tracker')
}

export async function disconnectGoogle() {
  const supabase = await createClient()
  await supabase.from('google_tokens').delete().eq('id', 'default')
  revalidatePath('/scheduler')
}
