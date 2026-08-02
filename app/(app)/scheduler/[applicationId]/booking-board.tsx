'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useFormStatus } from 'react-dom'
import { findConflicts, scheduleInterview, rescheduleInterview, type Conflict, type ScheduleState } from '../actions'

export type Busy = { email: string; start: string; end: string }
type Event = { id: string; startsAt: string; endsAt: string; label: string }

type Props = {
  applicationId: string
  candidateName: string
  candidateEmail: string | null
  days: string[]
  hours: number[]
  events: Event[]
  busy: Busy[]
  defaultAgenda: string
  hrEmail: string
  managerEmail: string
  googleConnected: boolean
  questionSource: string | null
  weekStart: string
  currentInterview: { id: string; startsAt: string; meetUrl: string | null } | null
}

const DAY_NAMES = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์']

export function BookingBoard(props: Props) {
  const [minutes, setMinutes] = useState(45)
  const [kind, setKind] = useState<'prescreen_call' | 'first_interview'>('prescreen_call')
  const [selected, setSelected] = useState<string | null>(null)
  const [agenda, setAgenda] = useState(props.defaultAgenda)
  const [attendees, setAttendees] = useState(
    [props.hrEmail, props.managerEmail].filter(Boolean).join(', '),
  )
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [checking, startChecking] = useTransition()
  const [state, action] = useActionState<ScheduleState, FormData>(scheduleInterview, null)

  // เช็คนัดซ้อนทุกครั้งที่เปลี่ยนช่วงเวลา/ผู้เข้าร่วม — เตือนก่อนกดบันทึก ไม่ใช่หลังบันทึก
  useEffect(() => {
    if (!selected) return setConflicts([])
    const emails = attendees.split(/[\s,]+/).map((e) => e.trim()).filter(Boolean)
    if (!emails.length) return setConflicts([])
    const start = new Date(selected)
    const end = new Date(start.getTime() + minutes * 60_000)
    startChecking(async () => {
      setConflicts(await findConflicts(emails, start.toISOString(), end.toISOString(), props.currentInterview?.id))
    })
  }, [selected, minutes, attendees, props.currentInterview?.id])

  const serverConflicts = state?.conflicts ?? []
  const allConflicts = serverConflicts.length ? serverConflicts : conflicts

  const shiftWeek = (weeks: number) => {
    const date = new Date(props.weekStart)
    date.setDate(date.getDate() + weeks * 7)
    return `?week=${date.toISOString().slice(0, 10)}`
  }

  return (
    <div className="mx-auto grid max-w-[1440px] items-start gap-3.5 px-4 py-4 lg:grid-cols-[1fr_402px] lg:px-6">
      <div className="overflow-hidden rounded-lg border border-line bg-card">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line bg-subtle/70 px-4 py-3">
          <div className="flex gap-1">
            <Link href={shiftWeek(-1)} className="flex size-6.5 items-center justify-center rounded-md border border-line-strong no-underline" aria-label="สัปดาห์ก่อน">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </Link>
            <Link href={shiftWeek(1)} className="flex size-6.5 items-center justify-center rounded-md border border-line-strong no-underline" aria-label="สัปดาห์ถัดไป">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
          <div className="text-[13.5px] font-semibold">
            {new Date(props.days[0]).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} –{' '}
            {new Date(props.days[4]).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
          <Link href="?" className="flex h-6 items-center rounded-md border border-line-strong px-2 text-[12px] text-muted no-underline">
            สัปดาห์นี้
          </Link>
          <div className="flex-1" />
          <div className="text-[12px] text-faint">
            {props.googleConnected ? 'ซ้อนปฏิทิน Google ของผู้เข้าร่วม · ' : ''}เวลาไทย (GMT+7)
          </div>
        </div>

        <div className="flex border-b border-line bg-subtle">
          <div className="w-[54px] flex-none" />
          {props.days.map((day, i) => {
            const date = new Date(day)
            const isToday = new Date().toDateString() === date.toDateString()
            return (
              <div
                key={day}
                className={`flex-1 border-l border-line py-1.5 text-center ${isToday ? 'bg-accent-soft' : ''}`}
              >
                <div className={`text-[11.5px] ${isToday ? 'text-accent' : 'text-faint'}`}>
                  {DAY_NAMES[i]}
                  {isToday && ' · วันนี้'}
                </div>
                <div className={`text-[13.5px] font-semibold ${isToday ? 'text-accent' : ''}`}>
                  {date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
                </div>
              </div>
            )
          })}
        </div>

        {props.hours.map((hour) => (
          <div key={hour} className="flex h-11 border-b border-line last:border-b-0">
            <div className="w-[54px] flex-none pt-1 pr-2 text-right font-mono text-[11.5px] text-faint">
              {String(hour).padStart(2, '0')}:00
            </div>
            {props.days.map((day) => {
              const slot = new Date(day)
              slot.setHours(hour, 0, 0, 0)
              const slotIso = slot.toISOString()
              const slotEnd = new Date(slot.getTime() + 60 * 60_000)

              const event = props.events.find(
                (e) => new Date(e.startsAt) < slotEnd && new Date(e.endsAt) > slot,
              )
              const busySlot = props.busy.find((b) => new Date(b.start) < slotEnd && new Date(b.end) > slot)
              const isSelected = selected === slotIso
              const past = slot.getTime() < Date.now()

              return (
                <div key={`${day}-${hour}`} className="flex-1 border-l border-line p-0.5">
                  {event ? (
                    <div className="h-full rounded border-l-2 border-faint bg-[#f2f1ed] px-1.5 py-1">
                      <div className="truncate text-[11.5px] font-semibold">{event.label}</div>
                      <div className="text-[10.5px] text-muted">
                        {new Date(event.startsAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  ) : isSelected ? (
                    <div className="flex h-full flex-col justify-center rounded border border-accent bg-accent-soft px-1.5">
                      <div className="text-[11.5px] font-semibold text-accent">{props.candidateName}</div>
                      <div className="text-[10.5px] text-accent">
                        {String(hour).padStart(2, '0')}:00 · ช่องที่เลือก
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={past}
                      onClick={() => setSelected(slotIso)}
                      className={`size-full rounded text-left text-[10.5px] disabled:cursor-not-allowed ${
                        busySlot ? 'border border-dashed border-faint bg-subtle text-faint' : 'hover:bg-accent-soft'
                      } ${past ? 'opacity-40' : 'cursor-pointer'}`}
                    >
                      {busySlot && <span className="px-1">ไม่ว่าง</span>}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ))}

        <div className="px-3.5 py-2 text-[12px] text-faint">
          คลิกช่องว่างเพื่อเลือกเวลา · ช่องเทาคือนัดที่มีอยู่แล้ว ช่องเส้นประคือติดประชุมในปฏิทิน Google
        </div>
      </div>

      <form action={action} className="flex flex-col gap-3.5">
        <input type="hidden" name="application_id" value={props.applicationId} />
        <input type="hidden" name="starts_at" value={selected ?? ''} />
        <input type="hidden" name="minutes" value={minutes} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="agenda" value={agenda} />
        <input type="hidden" name="attendees" value={attendees} />

        {allConflicts.length > 0 && (
          <div className="rounded-lg border border-warn bg-warn-soft px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-warn">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 3l9 16H3z" />
                <path d="M12 9v4" />
              </svg>
              เวลานี้ชนกับนัดที่มีอยู่
            </div>
            {allConflicts.map((conflict) => (
              <div key={`${conflict.interview_id}-${conflict.email}`} className="pt-1 text-[12.5px] text-pretty">
                {new Date(conflict.starts_at).toLocaleString('th-TH', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                ทับกับนัดของ {conflict.candidate} ({conflict.email})
              </div>
            ))}
            <div className="pt-1.5 text-[12px] text-warn">
              ถ้าผู้เข้าร่วมคนนั้นไม่จำเป็นต้องอยู่ทั้ง session กดยืนยันต่อได้เลย
            </div>
          </div>
        )}

        {state?.error && (
          <div className="rounded-lg bg-danger-soft px-4 py-3 text-[12.5px] text-danger">{state.error}</div>
        )}

        <div className="rounded-lg border border-line bg-card">
          <div className="border-b border-line bg-subtle/70 px-4 py-3 text-[13px] font-semibold">รายละเอียดนัด</div>
          <div className="flex flex-col gap-2.5 px-4 py-3.5">
            <Field label="ประเภท">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
                className="h-7 w-full rounded-md border border-line-strong bg-card px-2 text-[12.5px] outline-none"
              >
                <option value="prescreen_call">Prescreen call</option>
                <option value="first_interview">First interview</option>
              </select>
            </Field>
            <Field label="ความยาว">
              <select
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="h-7 w-full rounded-md border border-line-strong bg-card px-2 text-[12.5px] outline-none"
              >
                {[30, 45, 60, 90].map((value) => (
                  <option key={value} value={value}>
                    {value} นาที
                  </option>
                ))}
              </select>
            </Field>
            <Field label="ผู้เข้าร่วม (คั่นด้วยจุลภาค)">
              <input
                value={attendees}
                onChange={(e) => setAttendees(e.target.value)}
                className="h-7 w-full rounded-md border border-line-strong px-2 text-[12.5px] outline-none focus:border-accent"
              />
            </Field>
            <div className="text-[11.5px] text-faint">
              ผู้สมัคร {props.candidateEmail ?? '(ไม่มีอีเมล)'} จะถูกใส่ใน invite อัตโนมัติ
            </div>
            <div className="rounded-md bg-subtle px-2.5 py-2 text-[12.5px]">
              {selected ? (
                <>
                  เลือกไว้:{' '}
                  <b>
                    {new Date(selected).toLocaleString('th-TH', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </b>{' '}
                  · {minutes} นาที {checking && <span className="text-faint">· กำลังตรวจนัดซ้อน…</span>}
                </>
              ) : (
                <span className="text-muted">ยังไม่ได้เลือกเวลา — คลิกช่องว่างในตารางทางซ้าย</span>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
            <div className="text-[13px] font-semibold">คำอธิบายที่จะส่งไปกับ invite</div>
            <div className="flex-1" />
            {props.questionSource && <div className="text-[11px] text-faint">{props.questionSource}</div>}
          </div>
          <textarea
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            rows={10}
            className="w-full resize-y bg-transparent px-4 py-3.5 text-[13.5px]/[1.6] outline-none"
          />
        </div>

        <div className="rounded-lg border border-line bg-card px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="text-[13px] font-semibold">Google Meet</div>
            <div className="flex-1" />
            {props.googleConnected ? (
              <span className="text-[12px] text-[#2e6b4f]">จะสร้างลิงก์ให้อัตโนมัติตอนกดยืนยัน</span>
            ) : (
              <a href="/api/google/connect" className="text-[12px] no-underline">
                เชื่อม Google เพื่อให้มี Meet link
              </a>
            )}
          </div>
          {props.currentInterview?.meetUrl && (
            <div className="pt-1.5 font-mono text-[12px] text-muted">{props.currentInterview.meetUrl}</div>
          )}
        </div>

        {props.currentInterview ? (
          <RescheduleButtons interviewId={props.currentInterview.id} selected={selected} minutes={minutes} />
        ) : (
          <Confirm hasConflicts={allConflicts.length > 0} disabled={!selected} />
        )}
      </form>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11.5px] font-semibold tracking-[0.04em] text-faint">{label}</span>
      {children}
    </label>
  )
}

function Confirm({ hasConflicts, disabled }: { hasConflicts: boolean; disabled: boolean }) {
  const { pending } = useFormStatus()
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="submit"
        name="force"
        value={hasConflicts ? '1' : '0'}
        disabled={disabled || pending}
        className={`flex h-9 cursor-pointer items-center justify-center rounded-md text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
          hasConflicts ? 'bg-warn' : 'bg-accent'
        }`}
      >
        {pending ? 'กำลังสร้างนัด…' : hasConflicts ? 'ยืนยันแม้เวลาชน · ส่ง invite' : 'ยืนยันและส่ง invite'}
      </button>
      {hasConflicts && (
        <div className="text-center text-[11.5px] text-faint">
          ผู้เข้าร่วมจะเห็นว่าเวลานี้ทับกับนัดเดิมของตัวเอง
        </div>
      )}
    </div>
  )
}

function RescheduleButtons({
  interviewId,
  selected,
  minutes,
}: {
  interviewId: string
  selected: string | null
  minutes: number
}) {
  const [pending, startTransition] = useTransition()
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        disabled={!selected || pending}
        onClick={() =>
          startTransition(async () => {
            const fd = new FormData()
            fd.set('interview_id', interviewId)
            fd.set('starts_at', selected!)
            fd.set('minutes', String(minutes))
            await rescheduleInterview(fd)
          })
        }
        className="flex h-9 cursor-pointer items-center justify-center rounded-md bg-accent text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? 'กำลังเลื่อนนัด…' : 'เลื่อนนัดไปเวลาที่เลือก'}
      </button>
      <div className="text-center text-[11.5px] text-faint">
        นัดเดิมยังอยู่ ระบบจะอัปเดต event เดิมบน Google Calendar ให้
      </div>
    </div>
  )
}
