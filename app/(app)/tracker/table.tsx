'use client'

import Link from 'next/link'
import { SOURCE_LABEL, STAGES, STAGE_LABEL } from '@/lib/types'
import { SubmitButton } from '@/components/submit-button'
import { ConfirmButton } from '@/components/confirm-button'
import { createApplicant, updateApplicant, deleteApplication, deleteCandidate } from './actions'
import { useToast } from '@/components/toast'
import type { Card } from './board'

export function ApplicantTable({
  cards,
  jobs,
  defaultJobId,
}: {
  cards: Card[]
  jobs: { id: string; title: string }[]
  defaultJobId: string
}) {
  const toast = useToast()
  const input =
    'h-8 w-full rounded border border-line-strong bg-card px-1.5 text-[11.5px] outline-none focus:border-accent'

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-4 lg:px-6">
      <details className="rounded-lg border border-line bg-card">
        <summary className="cursor-pointer list-none px-3.5 py-2.5 text-[12px] font-semibold">
          + เพิ่มผู้สมัครเอง
        </summary>
        <form action={createApplicant} className="grid gap-2 border-t border-line px-3.5 py-3 md:grid-cols-6">
          <select name="job_id" defaultValue={defaultJobId} className={input}>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title}
              </option>
            ))}
          </select>
          <input name="full_name" required placeholder="ชื่อ-นามสกุล" className={input} />
          <input name="email" type="email" placeholder="อีเมล" className={input} />
          <input name="phone" placeholder="เบอร์โทร" className={input} />
          <input name="current_title" placeholder="ตำแหน่งปัจจุบัน" className={input} />
          <div className="flex gap-2">
            <select name="source" defaultValue="manual" className={input}>
              {Object.entries(SOURCE_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <SubmitButton className="h-7 rounded bg-accent px-3 text-[11.5px] font-semibold text-white">
              เพิ่ม
            </SubmitButton>
          </div>
        </form>
      </details>

      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b border-line text-left text-[10.5px] font-semibold tracking-[0.04em] text-faint">
              <th className="px-3 py-2">ชื่อ</th>
              <th className="px-3 py-2">อีเมล</th>
              <th className="px-3 py-2">เบอร์โทร</th>
              <th className="px-3 py-2">ตำแหน่งปัจจุบัน</th>
              <th className="px-3 py-2">แหล่งที่มา</th>
              <th className="px-3 py-2">Stage</th>
              <th className="px-3 py-2">สมัครเมื่อ</th>
              <th className="px-3 py-2">คะแนน</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => (
              <tr key={card.applicationId} className="border-b border-line last:border-b-0 align-middle">
                <td colSpan={9} className="p-0">
                  <form action={updateApplicant} className="grid items-center gap-2 px-3 py-2 md:grid-cols-[1.2fr_1.3fr_0.9fr_1.1fr_0.8fr_0.9fr_auto_auto_auto]">
                    <input type="hidden" name="application_id" value={card.applicationId} />
                    <input type="hidden" name="candidate_id" value={card.candidateId} />
                    <input name="full_name" defaultValue={card.name} className={input} />
                    <input name="email" defaultValue={card.email ?? ''} placeholder="—" className={input} />
                    <input name="phone" defaultValue={card.phone ?? ''} placeholder="—" className={input} />
                    <input name="current_title" defaultValue={card.title ?? ''} placeholder="—" className={input} />
                    <select name="source" defaultValue={card.source ?? 'manual'} className={input}>
                      {Object.entries(SOURCE_LABEL).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <select name="stage" defaultValue={card.stage} className={input}>
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {STAGE_LABEL[stage]}
                        </option>
                      ))}
                    </select>
                    <span className="px-1 font-mono text-[10.5px] text-faint">
                      {new Date(card.appliedAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
                    </span>
                    <span className="px-1 font-mono text-[11px] font-semibold">
                      {card.screeningId ? (
                        <Link href={`/score-card/${card.screeningId}`} className="no-underline">
                          {card.score?.toFixed(1) ?? '—'}
                        </Link>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </span>
                    <span className="flex gap-1.5">
                      <SubmitButton className="h-7 rounded border border-line-strong px-2 text-[11px] text-muted">
                        บันทึก
                      </SubmitButton>
                      <ConfirmButton
                        onConfirm={async () => {
                          await deleteApplication(card.applicationId)
                          toast('success', 'ลบใบสมัครแล้ว', card.name)
                        }}
                        title={`ลบใบสมัครของ ${card.name}`}
                        body="ลบเฉพาะใบสมัครของตำแหน่งนี้"
                        consequences={[
                          'ผลประเมินและนัดสัมภาษณ์ที่ผูกกับใบสมัครนี้จะถูกลบ',
                          'ข้อมูลผู้สมัครยังอยู่ในระบบ สมัครตำแหน่งอื่นได้',
                        ]}
                        confirmLabel="ลบใบสมัคร"
                        className="h-7 rounded border border-line-strong px-2 text-[11px] text-danger"
                      >
                        ลบใบสมัคร
                      </ConfirmButton>
                      <ConfirmButton
                        onConfirm={async () => {
                          await deleteCandidate(card.candidateId)
                          toast('success', 'ลบผู้สมัครออกจากระบบแล้ว', card.name)
                        }}
                        title={`ลบ ${card.name} ออกจากระบบ`}
                        body="ใช้เมื่อผู้สมัครขอให้ลบข้อมูลส่วนตัวออก (คำขอตาม PDPA) — ลบแล้วกู้ไม่ได้"
                        consequences={[
                          'ใบสมัครทุกตำแหน่งของคนนี้จะถูกลบ',
                          'ผลประเมิน CV เรซูเม่ และโปรไฟล์ดิบจากทุกแหล่งจะถูกลบ',
                          'นัดสัมภาษณ์ที่ผูกอยู่จะถูกลบ (event บน Google Calendar ไม่ถูกลบให้)',
                        ]}
                        typeToConfirm={card.name}
                        confirmLabel="ลบผู้สมัครถาวร"
                        className="h-7 rounded border border-danger px-2 text-[11px] text-danger"
                      >
                        ลบทั้งคน
                      </ConfirmButton>
                    </span>
                  </form>
                </td>
              </tr>
            ))}
            {!cards.length && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-[11.5px] text-muted">
                  ไม่มีใบสมัครที่ตรงกับ filter นี้
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
