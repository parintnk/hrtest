import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { consentUrl, googleConfigured } from '@/lib/google/calendar'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) return NextResponse.redirect(new URL('/login', request.url))

  if (!googleConfigured()) {
    return NextResponse.redirect(new URL('/scheduler?error=google_env', request.url))
  }

  const back = new URL(request.url).searchParams.get('back') ?? '/scheduler'
  return NextResponse.redirect(consentUrl(back))
}
