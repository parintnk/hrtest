'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { ThemeToggle } from './theme-toggle'

type Item = { label: string; href: string; hint: string; icon: React.ReactNode }

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const ITEMS: Item[] = [
  {
    label: 'ภาพรวม',
    href: '/',
    hint: 'Dashboard',
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} className="size-4">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    label: 'หาผู้สมัคร',
    href: '/sourcing',
    hint: 'Sourcing',
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} className="size-4">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
    ),
  },
  {
    label: 'ประเมิน CV',
    href: '/score-card',
    hint: 'Score card',
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} className="size-4">
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v4h4" />
        <path d="M9 13h6M9 17h4" />
      </svg>
    ),
  },
  {
    label: 'ติดตามผู้สมัคร',
    href: '/tracker',
    hint: 'Tracker',
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} className="size-4">
        <rect x="3" y="4" width="5" height="16" rx="1.5" />
        <rect x="10" y="4" width="5" height="11" rx="1.5" />
        <rect x="17" y="4" width="4" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    label: 'นัดสัมภาษณ์',
    href: '/scheduler',
    hint: 'Scheduler',
    icon: (
      <svg viewBox="0 0 24 24" {...stroke} className="size-4">
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    ),
  },
]

export function Sidebar({ user, signOut }: { user: string; signOut: () => Promise<void> }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label="เมนูหลัก">
      {ITEMS.map((item) => {
        const active = isActive(item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 no-underline transition ${
              active ? 'bg-accent text-on-solid' : 'text-muted hover:bg-accent-soft hover:text-accent'
            }`}
          >
            <span className={active ? 'text-on-solid' : 'text-faint group-hover:text-accent'}>{item.icon}</span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[13.5px] leading-tight font-semibold">{item.label}</span>
              <span className={`text-[11px] leading-tight ${active ? 'text-on-solid/70' : 'text-faint'}`}>
                {item.hint}
              </span>
            </span>
          </Link>
        )
      })}
    </nav>
  )

  return (
    <>
      {/* แถบบนเฉพาะจอเล็ก — จอใหญ่ใช้ sidebar อย่างเดียวตามกฎ adaptive navigation */}
      <header className="flex h-14 items-center gap-3 border-b border-line bg-card px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="เปิดเมนู"
          className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line-strong"
        >
          <svg viewBox="0 0 24 24" {...stroke} className="size-4">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <Brand />
      </header>

      {open && (
        <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[232px] flex-col border-r border-line bg-card transition-transform duration-200 ease-out lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <Brand />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="ปิดเมนู"
            className="cursor-pointer text-faint lg:hidden"
          >
            <svg viewBox="0 0 24 24" {...stroke} className="size-4">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5">{nav}</div>

        <div className="border-t border-line p-2.5">
          <div className="pb-2">
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
            <div className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
              {user.slice(0, 2).toUpperCase()}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[13px] font-semibold">{user}</span>
              <span className="text-[11px] text-faint">ทีม HR</span>
            </div>
          </div>
          {/* ปุ่มออกจากระบบแยกจากเมนูหลัก ตามกฎ destructive-nav-separation */}
          <form action={signOut}>
            <button className="mt-1 w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-muted transition hover:bg-danger-soft hover:text-danger">
              ออกจากระบบ
            </button>
          </form>
        </div>
      </aside>
    </>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex size-7 items-center justify-center rounded-lg bg-accent text-[12px] font-bold text-on-solid">
        RP
      </div>
      <div className="flex flex-col">
        <span className="text-[14px] leading-tight font-semibold tracking-[-0.01em]">Recruit Pipeline</span>
        <span className="text-[10.5px] leading-tight text-faint">ระบบคัดเลือกผู้สมัคร</span>
      </div>
    </div>
  )
}
