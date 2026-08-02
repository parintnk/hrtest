'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { generateJson, GEMINI_MODEL, AiError } from '@/lib/ai/gemini'
import * as p2 from '@/lib/ai/prompts/p2-normalize-profile'
import * as p4 from '@/lib/ai/prompts/p4-cv-screen'
import * as p5 from '@/lib/ai/prompts/p5-interview-brief'
import type { JobCriteria } from '@/lib/ai/prompts/p1-jd-criteria'
import { decideMatch, mergeCandidate, type MatchRow } from '@/lib/sourcing/dedupe'
import { pdfToText, MIN_CV_CHARS } from '@/lib/screening/extract-text'

export type ScreenState = { error?: string } | null

/** Module 2: CV (PDF หรือ paste) → P4 → score card */
export async function screenCv(_prev: ScreenState, formData: FormData): Promise<ScreenState> {
  const jobId = String(formData.get('job_id') ?? '')
  const candidateId = String(formData.get('candidate_id') ?? '')
  const pasted = String(formData.get('cv_text') ?? '').trim()
  const file = formData.get('cv_file')
  const upload = file instanceof File && file.size > 0 ? file : null

  if (!jobId) return { error: 'เลือกตำแหน่งงานก่อน' }
  if (!upload && !pasted) return { error: 'อัปโหลดไฟล์ PDF หรือวางข้อความ CV อย่างใดอย่างหนึ่ง' }

  let text = pasted
  if (upload) {
    if (upload.type !== 'application/pdf') return { error: 'รองรับเฉพาะไฟล์ PDF' }
    try {
      text = await pdfToText(upload)
    } catch {
      return { error: 'อ่านไฟล์ PDF นี้ไม่ได้ ลองวางข้อความแทน' }
    }
  }

  if (text.length < MIN_CV_CHARS) {
    return {
      error: upload
        ? `อ่านข้อความจาก PDF ได้แค่ ${text.length} ตัวอักษร — น่าจะเป็นไฟล์สแกน (รูปภาพ) กรุณา copy ข้อความจาก CV มาวางแทน`
        : `ข้อความสั้นเกินไป (${text.length} ตัวอักษร) ต้องมีอย่างน้อย ${MIN_CV_CHARS} ตัวอักษร`,
    }
  }

  const supabase = await createClient()
  const { data: job } = await supabase.from('jobs').select('id, jd_text, criteria').eq('id', jobId).single()
  if (!job) return { error: 'ไม่พบตำแหน่งงานนี้' }

  try {
    const resolvedCandidateId = candidateId || (await candidateFromCv(supabase, text))
    if (!resolvedCandidateId) return { error: 'อ่านชื่อผู้สมัครจาก CV ไม่ได้ — เลือกผู้สมัครที่มีอยู่แล้วแทน' }

    const fileUrl = upload ? await uploadCv(supabase, resolvedCandidateId, upload) : null

    const { data: resume, error: resumeError } = await supabase
      .from('resumes')
      .insert({ candidate_id: resolvedCandidateId, file_url: fileUrl, extracted_text: text })
      .select('id')
      .single()
    if (resumeError) return { error: `บันทึก CV ไม่สำเร็จ: ${resumeError.message}` }

    const result = await generateJson<p4.CvScreen>({
      system: p4.system,
      user: p4.buildUser(text, job.jd_text, job.criteria as JobCriteria | null),
      schema: p4.schema,
      think: true,
    })

    const { data: screening, error: screeningError } = await supabase
      .from('screenings')
      .insert({
        candidate_id: resolvedCandidateId,
        job_id: jobId,
        resume_id: resume.id,
        kind: 'cv_screen',
        overall_score: result.overall_score,
        scores: {
          skills_fit: result.skills_fit,
          experience_fit: result.experience_fit,
          culture_fit: result.culture_fit,
          summary: result.summary,
          confidence: result.confidence,
          recommendation: result.recommendation,
        },
        strengths: result.strengths,
        gaps: result.gaps,
        questions: result.prescreen_questions,
        model: GEMINI_MODEL,
        prompt_version: p4.PROMPT_VERSION,
      })
      .select('id')
      .single()
    if (screeningError) return { error: `บันทึกผลประเมินไม่สำเร็จ: ${screeningError.message}` }

    // ผู้สมัครที่ยังไม่มีใบสมัครสำหรับตำแหน่งนี้ ให้เปิดใบสมัครที่ stage screening
    await supabase
      .from('applications')
      .upsert(
        { candidate_id: resolvedCandidateId, job_id: jobId, stage: 'screening' },
        { onConflict: 'candidate_id,job_id', ignoreDuplicates: true },
      )

    revalidatePath('/score-card')
    redirect(`/score-card/${screening.id}`)
  } catch (error) {
    if (error instanceof AiError) return { error: error.message }
    throw error
  }
}

/** ไม่ได้ระบุผู้สมัคร → ให้ P2 อ่านตัวตนจาก CV แล้ว dedupe ด้วยกติกาเดียวกับ Module 1 */
async function candidateFromCv(supabase: Awaited<ReturnType<typeof createClient>>, text: string) {
  const profile = await generateJson<p2.NormalizedProfile>({
    system: p2.system,
    user: p2.buildUser('resume', { text }),
    schema: p2.schema,
  })
  const fullName = profile.full_name?.trim()
  if (!fullName) return null

  const { data: matches } = await supabase.rpc('match_candidates', {
    p_email: profile.email,
    p_phone: profile.phone,
    p_name: fullName,
    p_company: profile.current_company,
  })

  const { is_job_seeker: _skip, ...rest } = profile
  const fields = { ...rest, full_name: fullName }
  const decision = decideMatch((matches ?? []) as MatchRow[])

  // CV ที่ HR อัปโหลดเองถือว่ายืนยันตัวตนแล้ว จึง merge เข้าคนที่ชื่อคล้ายได้เลย ไม่ต้องเข้าคิว
  const existingId = decision.autoMerge ?? decision.needsReview
  if (existingId) {
    const { data: existing } = await supabase.from('candidates').select('*').eq('id', existingId).single()
    const patch = mergeCandidate(existing ?? {}, fields)
    if (Object.keys(patch).length) {
      await supabase
        .from('candidates')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', existingId)
    }
    return existingId
  }

  const { data: created } = await supabase
    .from('candidates')
    .insert({ ...fields, primary_source: 'manual' })
    .select('id')
    .single()
  return created?.id ?? null
}

async function uploadCv(
  supabase: Awaited<ReturnType<typeof createClient>>,
  candidateId: string,
  file: File,
) {
  const path = `${candidateId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`
  const { error } = await supabase.storage.from('resumes').upload(path, file, { contentType: 'application/pdf' })
  return error ? null : path
}

/** P5: สรุปสำหรับทีมสัมภาษณ์ */
export async function generateBrief(formData: FormData) {
  const screeningId = String(formData.get('screening_id'))
  const supabase = await createClient()

  const { data: screening } = await supabase
    .from('screenings')
    .select('id, overall_score, scores, strengths, gaps, questions, candidates(full_name, current_title, current_company, years_experience, location, skills), jobs(title, jd_text)')
    .eq('id', screeningId)
    .single()
  if (!screening) return

  const brief = await generateJson<p5.InterviewBrief>({
    system: p5.system,
    user: p5.buildUser({
      candidate: screening.candidates,
      job: screening.jobs,
      overall_score: screening.overall_score,
      scores: screening.scores,
      strengths: screening.strengths,
      gaps: screening.gaps,
      prescreen_questions: screening.questions,
    }),
    schema: p5.schema,
    think: true,
  })

  await supabase.from('screenings').update({ brief }).eq('id', screeningId)
  revalidatePath(`/score-card/${screeningId}`)
}

/** ปุ่ม "ขั้นต่อไป" — ย้าย stage ของใบสมัคร */
export async function decide(formData: FormData) {
  const screeningId = String(formData.get('screening_id'))
  const stage = String(formData.get('stage'))
  const reason = String(formData.get('reject_reason') ?? '').trim()

  const supabase = await createClient()
  const { data: screening } = await supabase
    .from('screenings')
    .select('candidate_id, job_id')
    .eq('id', screeningId)
    .single()
  if (!screening) return

  await supabase.from('applications').upsert(
    {
      candidate_id: screening.candidate_id,
      job_id: screening.job_id,
      stage,
      reject_reason: stage === 'rejected' ? reason || 'ไม่ผ่านรอบคัด CV' : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'candidate_id,job_id' },
  )

  revalidatePath(`/score-card/${screeningId}`)
  revalidatePath('/score-card')
}

/** signed URL ของ CV ต้นฉบับ — bucket เป็น private */
export async function cvLink(path: string) {
  const supabase = await createClient()
  const { data } = await supabase.storage.from('resumes').createSignedUrl(path, 300)
  return data?.signedUrl ?? null
}
