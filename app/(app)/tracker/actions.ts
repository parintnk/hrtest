'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { STAGES, type Stage } from '@/lib/types'

/** ย้าย stage — client ทำ optimistic ไว้แล้ว ถ้าอันนี้ throw ฝั่ง client จะ rollback เอง */
export async function moveStage(applicationId: string, stage: Stage, rejectReason?: string) {
  if (!STAGES.includes(stage)) throw new Error('stage ไม่ถูกต้อง')

  const supabase = await createClient()
  const { error } = await supabase
    .from('applications')
    .update({
      stage,
      updated_at: new Date().toISOString(),
      ...(stage === 'rejected' ? { reject_reason: rejectReason?.trim() || 'ไม่ระบุเหตุผล' } : { reject_reason: null }),
    })
    .eq('id', applicationId)

  if (error) throw new Error(`ย้าย stage ไม่สำเร็จ: ${error.message}`)
  revalidatePath('/tracker')
}

export async function updateApplicant(formData: FormData) {
  const supabase = await createClient()
  const applicationId = String(formData.get('application_id'))
  const candidateId = String(formData.get('candidate_id'))
  const text = (key: string) => String(formData.get(key) ?? '').trim() || null

  const fullName = text('full_name')
  if (!fullName) return

  await supabase
    .from('candidates')
    .update({
      full_name: fullName,
      email: text('email'),
      phone: text('phone'),
      current_title: text('current_title'),
      updated_at: new Date().toISOString(),
    })
    .eq('id', candidateId)

  const stage = String(formData.get('stage') ?? '') as Stage
  await supabase
    .from('applications')
    .update({
      source: text('source'),
      ...(STAGES.includes(stage) ? { stage } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', applicationId)

  revalidatePath('/tracker')
}

/** เพิ่มผู้สมัครเอง (เช่นคนที่ส่ง CV มาทางอีเมล) */
export async function createApplicant(formData: FormData) {
  const supabase = await createClient()
  const jobId = String(formData.get('job_id'))
  const fullName = String(formData.get('full_name') ?? '').trim()
  if (!jobId || !fullName) return

  const text = (key: string) => String(formData.get(key) ?? '').trim() || null

  const { data: candidate } = await supabase
    .from('candidates')
    .insert({
      full_name: fullName,
      email: text('email'),
      phone: text('phone'),
      current_title: text('current_title'),
      primary_source: text('source') ?? 'manual',
    })
    .select('id')
    .single()
  if (!candidate) return

  await supabase.from('applications').upsert(
    {
      candidate_id: candidate.id,
      job_id: jobId,
      stage: 'applied',
      source: text('source') ?? 'manual',
    },
    { onConflict: 'candidate_id,job_id', ignoreDuplicates: true },
  )

  revalidatePath('/tracker')
}

/** ลบใบสมัคร — ไม่ลบ candidate เพราะคนเดิมอาจสมัครตำแหน่งอื่นอยู่ */
export async function deleteApplication(applicationId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('applications').delete().eq('id', applicationId)
  if (error) throw new Error(`ลบใบสมัครไม่สำเร็จ: ${error.message}`)
  revalidatePath('/tracker')
}

/** ลบผู้สมัครออกจากระบบทั้งคน — ใบสมัคร ผลประเมิน เรซูเม่ และโปรไฟล์ดิบจะหายตาม cascade */
export async function deleteCandidate(candidateId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('candidates').delete().eq('id', candidateId)
  if (error) throw new Error(`ลบผู้สมัครไม่สำเร็จ: ${error.message}`)
  revalidatePath('/tracker')
  revalidatePath('/')
}
