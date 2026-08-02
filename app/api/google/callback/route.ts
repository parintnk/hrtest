import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { exchangeCode } from '@/lib/google/calendar'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const back = url.searchParams.get('state') ?? '/scheduler'

  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) return NextResponse.redirect(new URL('/login', request.url))
  if (!code) return NextResponse.redirect(new URL(`${back}?error=google_denied`, request.url))

  try {
    const token = await exchangeCode(code)
    if (!token.refresh_token) {
      // Google ให้ refresh_token เฉพาะครั้งแรก — ถ้าไม่ได้มา ให้ถอนสิทธิ์แล้วต่อใหม่
      return NextResponse.redirect(new URL(`${back}?error=google_no_refresh`, request.url))
    }

    const email = token.id_token
      ? (JSON.parse(Buffer.from(token.id_token.split('.')[1], 'base64').toString()).email as string)
      : null

    await supabase.from('google_tokens').upsert({
      id: 'default',
      refresh_token: token.refresh_token,
      account_email: email,
      connected_at: new Date().toISOString(),
    })

    return NextResponse.redirect(new URL(`${back}?connected=1`, request.url))
  } catch {
    return NextResponse.redirect(new URL(`${back}?error=google_exchange`, request.url))
  }
}
