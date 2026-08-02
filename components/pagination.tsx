import Link from 'next/link'

export const PAGE_SIZE = 20

/** ลิงก์เปลี่ยนหน้าโดยคง filter เดิมไว้ใน URL — ไม่ต้องมี state ฝั่ง client */
export function Pagination({
  page,
  total,
  params,
  pageSize = PAGE_SIZE,
}: {
  page: number
  total: number
  params: Record<string, string | undefined>
  pageSize?: number
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null

  const href = (next: number) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value)
    if (next > 1) query.set('page', String(next))
    else query.delete('page')
    const qs = query.toString()
    return qs ? `?${qs}` : '?'
  }

  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  return (
    <div className="flex items-center gap-2 border-t border-line px-3.5 py-2 text-[12.5px]">
      <span className="text-faint">
        {from}–{to} จาก {total}
      </span>
      <div className="flex-1" />
      {page > 1 ? (
        <Link href={href(page - 1)} className="rounded border border-line-strong px-2 py-0.5 no-underline">
          ก่อนหน้า
        </Link>
      ) : (
        <span className="rounded border border-line px-2 py-0.5 text-faint">ก่อนหน้า</span>
      )}
      <span className="font-mono text-muted">
        {page}/{pages}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} className="rounded border border-line-strong px-2 py-0.5 no-underline">
          ถัดไป
        </Link>
      ) : (
        <span className="rounded border border-line px-2 py-0.5 text-faint">ถัดไป</span>
      )}
    </div>
  )
}
