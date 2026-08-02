'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

// href = null คือ module ที่ยังไม่ได้ทำ แสดงเป็นข้อความจางๆ ไม่ให้กดไปเจอ 404
const ITEMS = [
  { label: 'Dashboard', href: '/' },
  { label: 'Sourcing', href: '/sourcing' },
  { label: 'Score card', href: '/score-card' },
  { label: 'Tracker', href: '/tracker' },
  { label: 'Scheduler', href: '/scheduler' },
]

export function Nav({ user, signOut }: { user: string; signOut: () => Promise<void> }) {
  const pathname = usePathname()

  return (
    <header className="flex h-[52px] items-center gap-[22px] border-b border-line bg-card px-[18px]">
      <div className="flex items-center gap-[9px]">
        <div className="flex size-6 items-center justify-center rounded-md bg-accent text-[11px] font-bold text-white">
          RP
        </div>
        <div className="text-[13.5px] font-semibold tracking-[-0.01em]">Recruit Pipeline</div>
      </div>

      <nav className="flex items-center gap-0.5">
        {ITEMS.map((item) =>
          item.href ? (
            <Link
              key={item.label}
              href={item.href}
              aria-current={
                (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)) ? 'page' : undefined
              }
              className={`rounded-md px-2.5 py-1.5 text-[12.5px] no-underline ${
                (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href))
                  ? 'bg-accent-soft font-semibold text-accent'
                  : 'text-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              {item.label}
            </Link>
          ) : (
            <span
              key={item.label}
              title="ยังไม่เปิดใช้งานใน module นี้"
              className="cursor-default rounded-md px-2.5 py-1.5 text-[12.5px] text-faint"
            >
              {item.label}
            </span>
          ),
        )}
      </nav>

      <div className="flex-1" />

      <div className="flex items-center gap-1.5">
        <div className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">
          {user.slice(0, 2).toUpperCase()}
        </div>
        <span className="text-[12px] text-muted">{user} · HR</span>
        <form action={signOut}>
          <button className="ml-1 cursor-pointer rounded-md px-2 py-1 text-[12px] text-muted hover:bg-subtle hover:text-ink">
            ออกจากระบบ
          </button>
        </form>
      </div>
    </header>
  )
}
