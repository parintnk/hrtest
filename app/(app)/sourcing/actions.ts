'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { generateJson, GEMINI_MODEL } from '@/lib/ai/gemini'
import * as p1 from '@/lib/ai/prompts/p1-jd-criteria'
import * as p3 from '@/lib/ai/prompts/p3-sourcing-rank'
import { mergeCandidate } from '@/lib/sourcing/dedupe'

const list = (value: FormDataEntryValue | null) =>
  String(value ?? '')
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)

const num = (value: FormDataEntryValue | null) => {
  const n = Number(String(value ?? '').trim())
  return Number.isFinite(n) && String(value ?? '').trim() !== '' ? n : null
}

/** P1: JD → เกณฑ์คัดคน (HR แก้ต่อได้ก่อนค้นหา) */
export async function extractCriteria(formData: FormData) {
  const jobId = String(formData.get('job_id'))
  const jdText = String(formData.get('jd_text') ?? '').trim()
  if (!jdText) return

  const supabase = await createClient()
  const criteria = await generateJson<p1.JobCriteria>({
    system: p1.system,
    user: p1.buildUser(jdText),
    schema: p1.schema,
  })

  await supabase.from('jobs').update({ jd_text: jdText, criteria }).eq('id', jobId)
  revalidatePath('/sourcing')
}

/** แก้เกณฑ์: ลบ chip (drop=must:n8n), เพิ่ม chip (add_must/add_nice/add_keyword), หรือแก้ค่าอื่น */
export async function saveCriteria(formData: FormData) {
  const jobId = String(formData.get('job_id'))
  const drop = String(formData.get('drop') ?? '')
  const dropField = drop.slice(0, drop.indexOf(':'))
  const dropValue = drop.slice(drop.indexOf(':') + 1)

  const chips = (field: 'must' | 'nice' | 'keyword', name: string, addField: string) => {
    const values = formData.getAll(name).map(String).filter(Boolean)
    const added = String(formData.get(addField) ?? '').trim()
    const kept = dropField === field ? values.filter((v) => v !== dropValue) : values
    return added && !kept.includes(added) ? [...kept, added] : kept
  }

  const criteria: p1.JobCriteria = {
    role_title: String(formData.get('role_title') ?? '').trim(),
    seniority: String(formData.get('seniority') ?? '').trim(),
    min_years: num(formData.get('min_years')),
    max_years: num(formData.get('max_years')),
    must_have_skills: chips('must', 'must_have_skills', 'add_must'),
    nice_to_have_skills: chips('nice', 'nice_to_have_skills', 'add_nice'),
    locations: list(formData.get('locations')),
    search_keywords: chips('keyword', 'search_keywords', 'add_keyword'),
    red_flags: formData.getAll('red_flags').map(String).filter(Boolean),
  }

  const supabase = await createClient()
  await supabase.from('jobs').update({ criteria }).eq('id', jobId)
  revalidatePath('/sourcing')
}

/** ทางลัดสำหรับ form submit ปกติ (กรณี JS ยังไม่ hydrate): บันทึกเกณฑ์แล้วจัดอันดับต่อเลย */
export async function saveAndRank(formData: FormData) {
  await saveCriteria(formData)
  await rankCandidates(formData)
}

/** P3: จัดอันดับ candidate ใน DB เทียบกับเกณฑ์ (batch ละ 10 คน) */
export async function rankCandidates(formData: FormData) {
  const jobId = String(formData.get('job_id'))
  const supabase = await createClient()

  const { data: job } = await supabase.from('jobs').select('criteria').eq('id', jobId).single()
  const criteria = job?.criteria as p1.JobCriteria | null
  if (!criteria) return

  const [{ data: candidates }, { data: rejected }] = await Promise.all([
    supabase
      .from('candidates')
      .select('id, full_name, current_title, current_company, years_experience, location, skills, summary'),
    supabase.from('applications').select('candidate_id').eq('job_id', jobId).eq('stage', 'rejected'),
  ])

  const rejectedIds = new Set((rejected ?? []).map((r) => r.candidate_id))
  const pool = (candidates ?? []).filter((c) => !rejectedIds.has(c.id))
  if (!pool.length) return

  const batches: (typeof pool)[] = []
  for (let i = 0; i < pool.length; i += 10) batches.push(pool.slice(i, i + 10))

  const results = await Promise.all(
    batches.map((batch) =>
      generateJson<p3.RankResult>({
        system: p3.system,
        user: p3.buildUser(criteria, batch),
        schema: p3.schema,
        think: true,
      }),
    ),
  )

  const known = new Set(pool.map((c) => c.id))
  const rows = results
    .flatMap((r) => r.results ?? [])
    .filter((r) => known.has(r.candidate_id))
    .map((r) => ({
      candidate_id: r.candidate_id,
      job_id: jobId,
      kind: 'sourcing_rank',
      overall_score: r.match_score,
      scores: { match_score: r.match_score, confidence: r.confidence },
      strengths: r.why_fit,
      gaps: r.gaps,
      model: GEMINI_MODEL,
      prompt_version: p3.PROMPT_VERSION,
    }))

  // เก็บทุกรอบไว้ ไม่ลบของเดิม — ใช้เทียบผลระหว่าง prompt version ได้
  if (rows.length) await supabase.from('screenings').insert(rows)
  revalidatePath('/sourcing')
}

/** HR approve → เข้า Applicant Tracker ที่ stage 'screening' */
export async function approveCandidates(formData: FormData) {
  const jobId = String(formData.get('job_id'))
  const candidateIds = formData.getAll('candidate_id').map(String)
  if (!candidateIds.length) return

  const supabase = await createClient()
  const { data: candidates } = await supabase
    .from('candidates')
    .select('id, primary_source')
    .in('id', candidateIds)

  await supabase.from('applications').upsert(
    (candidates ?? []).map((c) => ({
      candidate_id: c.id,
      job_id: jobId,
      stage: 'screening',
      source: c.primary_source,
    })),
    { onConflict: 'candidate_id,job_id', ignoreDuplicates: true },
  )

  revalidatePath('/sourcing')
}

/** ไม่ผ่านตั้งแต่ shortlist — บันทึกไว้เพื่อไม่ให้คนนี้โผล่มาอีกในรอบถัดไปของตำแหน่งเดียวกัน */
export async function rejectCandidate(formData: FormData) {
  const jobId = String(formData.get('job_id'))
  const candidateId = String(formData.get('candidate_id'))
  const reason = String(formData.get('reject_reason') ?? '').trim() || 'ไม่ผ่านรอบ sourcing'

  const supabase = await createClient()
  await supabase.from('applications').upsert(
    { candidate_id: candidateId, job_id: jobId, stage: 'rejected', reject_reason: reason },
    { onConflict: 'candidate_id,job_id' },
  )
  revalidatePath('/sourcing')
}

/** โปรไฟล์ที่ระบบไม่กล้า merge เอง — HR ตัดสินว่าเป็นคนเดิมหรือคนใหม่ */
export async function resolveDuplicate(formData: FormData) {
  const rawProfileId = String(formData.get('raw_profile_id'))
  const decision = String(formData.get('decision'))
  const supabase = await createClient()

  const { data: raw } = await supabase
    .from('raw_profiles')
    .select('id, source, source_url, normalized, candidate_id, suggested_candidate_id')
    .eq('id', rawProfileId)
    .single()
  if (!raw || raw.candidate_id) return

  // ใช้ผล normalize ที่เก็บไว้ตอน ingest — ไม่ต้องยิง AI ซ้ำ
  const profile = (raw.normalized ?? {}) as Record<string, unknown>

  if (decision === 'merge') {
    const candidateId = String(formData.get('candidate_id') || raw.suggested_candidate_id || '')
    if (!candidateId) return
    const { data: existing } = await supabase.from('candidates').select('*').eq('id', candidateId).single()
    const patch = mergeCandidate(existing ?? {}, profile)
    if (Object.keys(patch).length) {
      await supabase
        .from('candidates')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', candidateId)
    }
    await supabase.from('raw_profiles').update({ candidate_id: candidateId }).eq('id', rawProfileId)
  }

  if (decision === 'new') {
    // โปรไฟล์ที่แหล่งซ่อนชื่อไว้ (JobBKK) ยังสร้างได้ ใช้เลขเรซูเม่เป็นชื่อแสดงแล้วคลิกดูต้นทางเอา
    const fullName =
      String(profile.full_name ?? formData.get('full_name') ?? '').trim() ||
      `${raw.source === 'jobbkk' ? 'JobBKK' : raw.source} #${String(raw.source_url ?? '').split('/').pop()}`
    if (!fullName) return
    const { data: created } = await supabase
      .from('candidates')
      .insert({ ...profile, full_name: fullName, primary_source: raw.source })
      .select('id')
      .single()
    if (created) {
      await supabase.from('raw_profiles').update({ candidate_id: created.id }).eq('id', rawProfileId)
    }
  }

  revalidatePath('/sourcing')
}

/** โปรไฟล์ในคิวที่ไม่ใช่ผู้สมัครจริง — ทิ้งไปพร้อมเหตุผล จะได้ไม่กลับมาโผล่อีก */
export async function discardProfile(rawProfileId: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('raw_profiles')
    .update({ skipped_reason: 'HR ทิ้งจากคิวรอยืนยัน' })
    .eq('id', rawProfileId)
  if (error) throw new Error(`ทิ้งโปรไฟล์ไม่สำเร็จ: ${error.message}`)
  revalidatePath('/sourcing')
}
