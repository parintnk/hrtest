// เช็ค P3 กับข้อมูลจริงในฐานข้อมูล: node scripts/rank-probe.ts
// ใช้ prompt + AI layer ตัวเดียวกับที่ server action ใช้ (ต่างแค่ไม่ได้ผ่าน Next)
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { generateJson, GEMINI_MODEL } from '../lib/ai/gemini.ts'
import * as p3 from '../lib/ai/prompts/p3-sourcing-rank.ts'

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (m) process.env[m[1]] = m[2].trim()
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
const { error: authError } = await db.auth.signInWithPassword({
  email: process.env.HR_EMAIL ?? 'hr@recruitpipeline.app',
  password: process.env.HR_PASSWORD ?? 'hr-demo-2026!',
})
if (authError) throw authError

const { data: job } = await db.from('jobs').select('id, criteria').limit(1).single()
const [{ data: candidates }, { data: rejected }] = await Promise.all([
  db.from('candidates').select('id, full_name, current_title, current_company, years_experience, location, skills, summary'),
  db.from('applications').select('candidate_id').eq('job_id', job!.id).eq('stage', 'rejected'),
])

const rejectedIds = new Set((rejected ?? []).map((r) => r.candidate_id))
const pool = (candidates ?? []).filter((c) => !rejectedIds.has(c.id))
console.log(`pool=${pool.length} (ตัดคนที่ rejected ออกแล้ว ${rejectedIds.size} คน)`)

const batches = []
for (let i = 0; i < pool.length; i += 10) batches.push(pool.slice(i, i + 10))

const started = Date.now()
const results = await Promise.all(
  batches.map((batch) =>
    generateJson<p3.RankResult>({
      system: p3.system,
      user: p3.buildUser(job!.criteria as never, batch),
      schema: p3.schema,
      think: true,
    }),
  ),
)
const ranked = results.flatMap((r) => r.results ?? []).sort((a, b) => b.match_score - a.match_score)
const byId = new Map(pool.map((c) => [c.id, c.full_name]))

console.log(`model=${GEMINI_MODEL} prompt=${p3.PROMPT_VERSION} batches=${batches.length} ${Date.now() - started}ms\n`)
for (const r of ranked) {
  console.log(`${r.match_score.toFixed(1)}  ${byId.get(r.candidate_id) ?? '??' + r.candidate_id}  [${r.confidence}]`)
  r.why_fit.forEach((w) => console.log(`      + ${w}`))
  r.gaps.forEach((g) => console.log(`      - ${g}`))
}

const unknown = ranked.filter((r) => !byId.has(r.candidate_id))
console.log(`\nid ที่โมเดลสร้างเอง (ต้องเป็น 0): ${unknown.length}`)
console.log(`ครบทุกคน: ${ranked.length === pool.length}`)
