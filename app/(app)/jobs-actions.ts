'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export async function createJob(formData: FormData) {
  const title = String(formData.get('title') ?? '').trim()
  const jdText = String(formData.get('jd_text') ?? '').trim()
  if (!title || !jdText) return

  const supabase = await createClient()
  await supabase.from('jobs').insert({
    title,
    department: String(formData.get('department') ?? '').trim() || null,
    jd_text: jdText,
  })
  revalidatePath('/')
  revalidatePath('/sourcing')
}

export async function updateJob(formData: FormData) {
  const id = String(formData.get('job_id'))
  const title = String(formData.get('title') ?? '').trim()
  if (!id || !title) return

  const supabase = await createClient()
  await supabase
    .from('jobs')
    .update({
      title,
      department: String(formData.get('department') ?? '').trim() || null,
      status: String(formData.get('status') ?? 'open'),
    })
    .eq('id', id)
  revalidatePath('/')
  revalidatePath('/sourcing')
}

/** ลบตำแหน่ง — cascade ไปทั้งใบสมัคร ผลประเมิน และนัดสัมภาษณ์ของตำแหน่งนั้น */
export async function deleteJob(jobId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('jobs').delete().eq('id', jobId)
  if (error) throw new Error(`ลบตำแหน่งไม่สำเร็จ: ${error.message}`)
  revalidatePath('/')
  revalidatePath('/sourcing')
  revalidatePath('/tracker')
}

/** นับของที่จะหายไปพร้อมตำแหน่งนี้ เอาไปโชว์ใน modal ก่อนให้กดยืนยัน */
export async function jobImpact(jobId: string) {
  const supabase = await createClient()
  const [{ count: applications }, { count: screenings }, { count: interviews }] = await Promise.all([
    supabase.from('applications').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
    supabase.from('screenings').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
    supabase
      .from('interviews')
      .select('id, applications!inner(job_id)', { count: 'exact', head: true })
      .eq('applications.job_id', jobId),
  ])
  return { applications: applications ?? 0, screenings: screenings ?? 0, interviews: interviews ?? 0 }
}
