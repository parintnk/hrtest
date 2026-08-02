import { after, NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { runScrapeJob } from '@/lib/sourcing/ingest'
import { SOURCES } from '@/lib/types'

export const runtime = 'nodejs'
// ponytail: ทำงานจริงใน after() ของ request เดียว — พอสำหรับ fixture/Apify run สั้นๆ
// ถ้า Apify run ยาวกว่านี้ประจำ ค่อยย้ายไปใช้ Apify webhook ยิงกลับมาที่ route นี้
export const maxDuration = 300

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) {
    return NextResponse.json({ error: 'ต้องเข้าสู่ระบบก่อน' }, { status: 401 })
  }

  const body = (await request.json()) as { job_id?: string; sources?: string[] }
  const sources = (body.sources ?? []).filter((s) => (SOURCES as readonly string[]).includes(s))
  if (!body.job_id || !sources.length) {
    return NextResponse.json({ error: 'ต้องระบุตำแหน่งงานและแหล่งที่จะค้นหา' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('scrape_jobs')
    .insert({ job_id: body.job_id, sources })
    .select('id')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // client สำหรับงานเบื้องหลัง: ผูก token ของ user ไว้ตรงๆ เพราะ cookie อ่านไม่ได้แล้วหลังส่ง response
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  const background = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  )

  after(() => runScrapeJob(background, data.id))

  return NextResponse.json({ id: data.id })
}
