import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { ToastProvider } from '@/components/toast'
import { getUser } from '@/lib/supabase/server'
import { signOut } from '@/app/login/actions'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) redirect('/login')

  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-[13px] focus:text-on-solid"
      >
        ข้ามไปเนื้อหาหลัก
      </a>
      <Sidebar user={user.email?.split('@')[0] ?? 'HR'} signOut={signOut} />
      <div className="min-h-dvh lg:pl-[232px]">
        <main id="main">{children}</main>
      </div>
    </ToastProvider>
  )
}
