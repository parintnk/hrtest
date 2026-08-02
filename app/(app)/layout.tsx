import { redirect } from 'next/navigation'
import { Nav } from '@/components/nav'
import { ToastProvider } from '@/components/toast'
import { getUser } from '@/lib/supabase/server'
import { signOut } from '@/app/login/actions'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) redirect('/login')

  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-[12px] focus:text-white"
        >
          ข้ามไปเนื้อหาหลัก
        </a>
        <Nav user={user.email?.split('@')[0] ?? 'HR'} signOut={signOut} />
        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    </ToastProvider>
  )
}
