import type { SupabaseClient } from '@supabase/supabase-js'
import { generateJson } from '@/lib/ai/gemini'
import * as p2 from '@/lib/ai/prompts/p2-normalize-profile'
import { scrape } from './scrapers'
import { decideMatch, mergeCandidate, type MatchRow } from './dedupe'
import type { Source } from '@/lib/types'

const PER_SOURCE_LIMIT = Number(process.env.SCRAPE_LIMIT ?? 10)

type RawRow = { id: string; source: string; source_url: string | null; payload: unknown }

/** งานเบื้องหลังของปุ่ม "หาเพิ่ม": scrape → raw_profiles → P2 normalize → dedupe → candidates */
export async function runScrapeJob(db: SupabaseClient, scrapeJobId: string) {
  await db
    .from('scrape_jobs')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', scrapeJobId)

  try {
    const { data: scrapeJob, error } = await db
      .from('scrape_jobs')
      .select('id, sources, jobs(title, criteria)')
      .eq('id', scrapeJobId)
      .single()
    if (error || !scrapeJob) throw new Error('ไม่พบ scrape job นี้')

    const job = scrapeJob.jobs as unknown as { title: string; criteria: { search_keywords?: string[] } | null }
    const keywords = job?.criteria?.search_keywords?.length
      ? job.criteria.search_keywords
      : [job?.title ?? 'automation engineer']

    let found = 0
    for (const source of scrapeJob.sources as Source[]) {
      const profiles = await scrape(source, keywords, PER_SOURCE_LIMIT)
      const fresh = await saveRawProfiles(db, scrapeJobId, profiles)
      found += fresh.length
      await ingestRawProfiles(db, fresh)
    }

    // เก็บกวาดโปรไฟล์ที่ค้างจากรอบก่อน (หรือจาก seed) ที่ยังไม่เคย normalize
    const { data: backlog } = await db
      .from('raw_profiles')
      .select('id, source, source_url, payload')
      .is('candidate_id', null)
      .is('normalized', null)
      .is('skipped_reason', null)
      .limit(20)
    await ingestRawProfiles(db, (backlog ?? []) as RawRow[])

    await db
      .from('scrape_jobs')
      .update({ status: 'done', profiles_found: found, finished_at: new Date().toISOString() })
      .eq('id', scrapeJobId)
  } catch (err) {
    await db
      .from('scrape_jobs')
      .update({
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
        finished_at: new Date().toISOString(),
      })
      .eq('id', scrapeJobId)
  }
}

/** เก็บ payload ดิบก่อนเสมอ ซ้ำ (source, source_url) ให้ข้าม — คืนเฉพาะแถวที่เพิ่งเพิ่มจริง */
async function saveRawProfiles(
  db: SupabaseClient,
  scrapeJobId: string,
  profiles: { source: Source; source_url: string; payload: unknown; is_fixture: boolean }[],
): Promise<RawRow[]> {
  if (!profiles.length) return []
  const { data, error } = await db
    .from('raw_profiles')
    .upsert(
      profiles.map((p) => ({
        scrape_job_id: scrapeJobId,
        source: p.source,
        source_url: p.source_url,
        payload: p.payload,
        is_fixture: p.is_fixture,
      })),
      { onConflict: 'source,source_url', ignoreDuplicates: true },
    )
    .select('id, source, source_url, payload')
  if (error) throw new Error(`บันทึก raw_profiles ไม่สำเร็จ: ${error.message}`)
  return (data ?? []) as RawRow[]
}

/** normalize + dedupe ทีละโปรไฟล์ — ทำขนานได้ 4 ตัวเพื่อไม่ชน rate limit ของ Gemini */
export async function ingestRawProfiles(db: SupabaseClient, rows: RawRow[]) {
  await mapLimit(rows, 4, (row) => ingestOne(db, row))
}

async function ingestOne(db: SupabaseClient, row: RawRow) {
  const profile = await generateJson<p2.NormalizedProfile>({
    system: p2.system,
    user: p2.buildUser(row.source, row.payload),
    schema: p2.schema,
  })

  // feed ของกลุ่มมีโพสต์ขายของ/ปล่อยเช่าปนมา — ข้ามทิ้งพร้อมเหตุผล อย่าสร้างเป็นผู้สมัคร
  if (!profile.is_job_seeker) {
    await db
      .from('raw_profiles')
      .update({ normalized: profile, skipped_reason: 'ไม่ใช่โพสต์ของคนหางาน' })
      .eq('id', row.id)
    return
  }

  // กลุ่ม Facebook หลายกลุ่มให้โพสต์แบบนิรนาม ชื่อจริงจึงไม่มี แต่นามแฝงคือตัวตนที่ติดต่อกลับได้จริง
  // ใช้นามแฝงเป็นชื่อแสดงดีกว่าทิ้งโพสต์ที่มีเนื้อหาใช้ได้ (JobBKK ที่ไม่มีทั้งชื่อและนามแฝงยังค้างไว้เหมือนเดิม)
  const fullName = profile.full_name?.trim() || aliasOf(row)

  // ไม่มีทั้งชื่อและนามแฝง = ระบุตัวตนไม่ได้ (เช่น JobBKK ที่ซ่อนข้อมูลติดต่อ) → ค้างไว้ให้ HR ตัดสิน
  if (!fullName) {
    await db.from('raw_profiles').update({ normalized: profile }).eq('id', row.id)
    return
  }

  const { data: matches } = await db.rpc('match_candidates', {
    p_email: profile.email,
    p_phone: profile.phone,
    p_name: fullName,
    p_company: profile.current_company,
  })

  const decision = decideMatch((matches ?? []) as MatchRow[])
  if (decision.needsReview) {
    // ชื่อคล้าย+บริษัทเดียวกัน ห้าม auto-merge — เก็บผล normalize ไว้ให้ HR ตัดสิน
    await db
      .from('raw_profiles')
      .update({ normalized: profile, suggested_candidate_id: decision.needsReview })
      .eq('id', row.id)
    return
  }

  const { is_job_seeker: _skip, ...rest } = profile
  const fields = { ...rest, full_name: fullName }
  const candidateId = decision.autoMerge
    ? await mergeInto(db, decision.autoMerge, fields)
    : await insertCandidate(db, row.source, fields)

  await db.from('raw_profiles').update({ candidate_id: candidateId }).eq('id', row.id)
}

type CandidateFields = Omit<p2.NormalizedProfile, 'is_job_seeker'>

async function mergeInto(db: SupabaseClient, candidateId: string, profile: CandidateFields) {
  const { data: existing } = await db.from('candidates').select('*').eq('id', candidateId).single()
  const patch = mergeCandidate(existing ?? {}, profile)
  if (Object.keys(patch).length) {
    await db
      .from('candidates')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', candidateId)
  }
  return candidateId
}

async function insertCandidate(db: SupabaseClient, source: string, profile: CandidateFields) {
  const { data, error } = await db
    .from('candidates')
    .insert({ ...profile, primary_source: source })
    .select('id')
    .single()
  if (error) throw new Error(`เพิ่ม candidate ไม่สำเร็จ: ${error.message}`)
  return data.id as string
}

/**
 * ชื่อผู้โพสต์ตามที่แหล่งนั้นแสดง — Facebook คืนนามแฝงเมื่อโพสต์แบบนิรนาม
 * บางโพสต์ได้ป้ายรวม "Anonymous participant" ซึ่งซ้ำกันทุกคน ต้องต่อเลขโพสต์ให้แยกออก
 */
function aliasOf(row: RawRow): string | null {
  const payload = row.payload as
    | { user?: { name?: string }; authorName?: string; legacyId?: string; id?: string }
    | null
  const alias = (payload?.user?.name ?? payload?.authorName)?.trim()
  if (!alias) return null
  if (!/^anonymous( participant)?$/i.test(alias)) return alias

  const postId = String(payload?.legacyId ?? payload?.id ?? row.source_url ?? '').replace(/\D/g, '')
  return postId ? `ผู้สมัครนิรนาม #${postId.slice(-6)}` : 'ผู้สมัครนิรนาม'
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      await fn(items[i])
    }
  })
  await Promise.all(workers)
}
