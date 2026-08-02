// ponytail: type เฉพาะแถวที่ใช้จริง แทน generated types 400 บรรทัด
// ถ้า schema โตกว่านี้ค่อย `supabase gen types typescript` ทับไฟล์นี้

export type Job = {
  id: string
  title: string
  department: string | null
  jd_text: string
  criteria: unknown | null
  status: string
  created_at: string
}

export type Candidate = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  current_title: string | null
  current_company: string | null
  years_experience: number | null
  location: string | null
  skills: string[] | null
  summary: string | null
  primary_source: string | null
  created_at: string
  updated_at: string
}

export type RawProfile = {
  id: string
  scrape_job_id: string | null
  candidate_id: string | null
  source: string
  source_url: string | null
  payload: unknown
  fetched_at: string
}

export type ScrapeJob = {
  id: string
  job_id: string
  sources: string[]
  status: 'pending' | 'running' | 'done' | 'failed'
  profiles_found: number
  error: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export type Application = {
  id: string
  candidate_id: string
  job_id: string
  stage: string
  source: string | null
  reject_reason: string | null
  applied_at: string
  updated_at: string
}

export type Screening = {
  id: string
  candidate_id: string
  job_id: string
  resume_id: string | null
  kind: 'sourcing_rank' | 'cv_screen'
  overall_score: number | null
  scores: unknown
  strengths: unknown
  gaps: unknown
  questions: unknown
  model: string
  prompt_version: string
  created_at: string
}

export const SOURCES = ['linkedin', 'jobbkk', 'facebook'] as const
export type Source = (typeof SOURCES)[number]

export const SOURCE_LABEL: Record<string, string> = {
  linkedin: 'LinkedIn',
  jobbkk: 'JobBKK',
  facebook: 'Facebook Group',
  referral: 'แนะนำ',
  manual: 'กรอกเอง',
}

export const STAGES = [
  'applied',
  'screening',
  'prescreen_call',
  'first_interview',
  'offer',
  'hired',
  'rejected',
] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_LABEL: Record<string, string> = {
  applied: 'Applied',
  screening: 'Screening',
  prescreen_call: 'Prescreen call',
  first_interview: 'First interview',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Rejected',
}

/** ค้างนานกว่านี้ใน stage เดิม = ต้องเตือน HR (ตาม design) */
export const STALE_DAYS = 7
