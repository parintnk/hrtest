import { resolveDuplicate, discardProfile } from './actions'
import { ConfirmButton } from '@/components/confirm-button'
import { SOURCE_LABEL } from '@/lib/types'
import { SubmitButton } from '@/components/submit-button'

export type PendingItem = {
  id: string
  source: string
  sourceUrl: string | null
  name: string | null
  company: string | null
  headline: string | null
  meta: string[]
  payloadPreview: string
  suggested: { id: string; name: string; company: string | null } | null
  normalized: boolean
}

/** โปรไฟล์ที่ dedupe ตัดสินเองไม่ได้ — ชื่อคล้ายคนที่มีอยู่ หรือไม่มีชื่อให้ยึด */
export function PendingReview({ items }: { items: PendingItem[] }) {
  if (!items.length) return null

  return (
    <div className="flex flex-col rounded-lg border border-line bg-card">
      <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-3">
        <div className="text-[13px] font-semibold">รอ HR ยืนยัน · {items.length} โปรไฟล์</div>
        <div className="flex-1" />
        <div className="text-[11.5px] text-faint">ระบบไม่ merge เองเมื่อชื่อคล้ายกันแต่ไม่มี email/เบอร์ตรงกัน</div>
      </div>

      {items.map((item) => (
        <div key={item.id} className="flex flex-wrap items-start gap-3 border-b border-line px-4 py-3.5 last:border-b-0">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-semibold">
                {item.name ?? item.headline ?? 'ไม่พบข้อมูลในโปรไฟล์'}
              </span>
              {item.name && item.headline && <span className="text-[12px] text-muted">{item.headline}</span>}
              {item.meta.length > 0 && <span className="text-[12px] text-faint">{item.meta.join(' · ')}</span>}
              {item.sourceUrl ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-line-strong bg-subtle px-1.5 py-px text-[11.5px] text-accent no-underline"
                >
                  {SOURCE_LABEL[item.source] ?? item.source}
                </a>
              ) : (
                <span className="rounded border border-line bg-subtle px-1.5 py-px text-[11.5px] text-muted">
                  {SOURCE_LABEL[item.source] ?? item.source}
                </span>
              )}
            </div>

            <div className="text-[12px] text-muted text-pretty">
              {item.suggested
                ? `ชื่อคล้ายกับ “${item.suggested.name}” ที่${item.suggested.company ?? 'บริษัทเดียวกัน'} — เป็นคนเดียวกันหรือไม่?`
                : item.normalized
                  ? 'โปรไฟล์นี้ไม่มีชื่อ/ข้อมูลติดต่อ (แหล่งที่มาปิดไว้) — สร้างเป็นผู้สมัครได้ แต่จะติดต่อกลับไม่ได้จนกว่าจะปลดล็อกที่ต้นทาง'
                  : 'ยังไม่ได้ normalize — กด “ค้นหาผู้สมัคร” อีกครั้งเพื่อประมวลผลโปรไฟล์นี้'}
            </div>

            <details className="text-[11.5px] text-faint">
              <summary className="cursor-pointer">ดู payload ดิบ</summary>
              <code className="mt-1 block font-mono break-all">{item.payloadPreview}</code>
            </details>
          </div>

          <div className="flex flex-none gap-2">
            {item.suggested && (
              <form action={resolveDuplicate}>
                <input type="hidden" name="raw_profile_id" value={item.id} />
                <input type="hidden" name="decision" value="merge" />
                <input type="hidden" name="candidate_id" value={item.suggested.id} />
                <SubmitButton
                  className="h-7 rounded-md bg-accent px-2.5 text-[12.5px] font-semibold text-on-solid"
                  pendingText="กำลังรวม…"
                >
                  คนเดียวกัน · รวมข้อมูล
                </SubmitButton>
              </form>
            )}
            {(item.name || item.normalized) && (
              <form action={resolveDuplicate}>
                <input type="hidden" name="raw_profile_id" value={item.id} />
                <input type="hidden" name="decision" value="new" />
                <SubmitButton
                  className="h-7 rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] text-muted"
                  pendingText="กำลังสร้าง…"
                >
                  {item.name ? 'คนละคน · สร้างใหม่' : 'สร้างเป็นผู้สมัคร (ไม่มีชื่อ)'}
                </SubmitButton>
              </form>
            )}
            <ConfirmButton
              onConfirm={discardProfile.bind(null, item.id)}
              title="ทิ้งโปรไฟล์นี้"
              body="ใช้เมื่อโปรไฟล์นี้ไม่ใช่ผู้สมัครจริง เช่นโพสต์ขายของหรือประกาศรับสมัคร"
              consequences={['payload ดิบยังเก็บไว้ตรวจย้อนหลังได้ แค่ไม่โผล่ในคิวอีก']}
              confirmLabel="ทิ้งโปรไฟล์"
              className="h-7 rounded-md border border-line-strong px-2.5 text-[12.5px] text-muted"
            >
              ทิ้ง
            </ConfirmButton>
          </div>
        </div>
      ))}
    </div>
  )
}
