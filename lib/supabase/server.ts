import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/** สร้าง client ใหม่ทุก request เสมอ — ห้าม cache ไว้ระดับ module เพราะมันผูกกับ cookie ของ request นั้น */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // Server Component เขียน cookie ไม่ได้ — proxy.ts refresh session ให้อยู่แล้ว
          }
        },
      },
    },
  )
}

/** อ่าน user จาก JWT (verify signature เอง ไม่ต้องยิง auth server) — อย่าใช้ getSession() ฝั่ง server */
export async function getUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  if (error || !data?.claims) return null
  return { id: data.claims.sub as string, email: data.claims.email as string | undefined }
}
