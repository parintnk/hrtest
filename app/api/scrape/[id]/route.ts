import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('scrape_jobs')
    .select('id, status, profiles_found, error, started_at, finished_at')
    .eq('id', id)
    .single()

  if (error) return NextResponse.json({ error: 'ไม่พบงานค้นหานี้' }, { status: 404 })
  return NextResponse.json(data)
}
