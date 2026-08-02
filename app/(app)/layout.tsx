import { redirect } from 'next/navigation'
import { Nav } from '@/components/nav'
import { getUser } from '@/lib/supabase/server'
import { signOut } from '@/app/login/actions'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) redirect('/login')

  return (
    <div className="flex min-h-dvh flex-col">
      <Nav user={user.email?.split('@')[0] ?? 'HR'} signOut={signOut} />
      <main className="flex-1">{children}</main>
    </div>
  )
}
