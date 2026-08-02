import { signIn } from './actions'
import { SubmitButton } from '@/components/submit-button'

const POINTS = [
  {
    title: 'หาผู้สมัครจากหลายแหล่งในที่เดียว',
    detail: 'LinkedIn · JobBKK · กลุ่ม Facebook — รวมคนซ้ำให้อัตโนมัติ',
  },
  {
    title: 'AI อ่าน CV แล้วอ้างอิงข้อความจริง',
    detail: 'ทุกคะแนนมีข้อความจาก CV กำกับ ตรวจย้อนได้ว่ามาจากไหน',
  },
  {
    title: 'คำถาม prescreen เจาะจงรายคน',
    detail: 'ผูกกับจุดที่ยังขาดของผู้สมัครคนนั้น ไม่ใช่คำถามสำเร็จรูป',
  },
]

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* ฝั่งซ้าย: บอกว่าระบบนี้ทำอะไร คนที่เพิ่งเข้าทีมจะได้ไม่งง */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-accent p-10 text-on-solid lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 15%, rgba(255,255,255,0.28) 0, transparent 45%), radial-gradient(circle at 85% 80%, rgba(255,255,255,0.18) 0, transparent 40%)',
          }}
        />
        <div className="relative flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-white/15 text-[13px] font-bold">
            RP
          </div>
          <div className="flex flex-col">
            <span className="text-[15px] leading-tight font-semibold">Recruit Pipeline</span>
            <span className="text-[11.5px] leading-tight text-on-solid/70">ระบบคัดเลือกผู้สมัครของทีม HR</span>
          </div>
        </div>

        <div className="relative flex max-w-md flex-col gap-6">
          <h2 className="text-[26px] leading-snug font-semibold text-pretty">
            จาก JD ถึงนัดสัมภาษณ์ ในที่เดียว
          </h2>
          <ul className="flex flex-col gap-4">
            {POINTS.map((point) => (
              <li key={point.title} className="flex gap-3">
                <span className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-white/20">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="size-3">
                    <path d="M5 12.5l4.5 4.5L19 7" />
                  </svg>
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-semibold">{point.title}</span>
                  <span className="text-[12.5px] text-on-solid/75 text-pretty">{point.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11.5px] text-on-solid/60">
          ข้อมูลผู้สมัครเป็นข้อมูลส่วนบุคคล — เข้าถึงได้เฉพาะบัญชีในทีม HR
        </p>
      </section>

      {/* ฝั่งขวา: ฟอร์ม */}
      <section className="flex items-center justify-center p-6">
        <form action={signIn} className="flex w-full max-w-sm flex-col gap-5">
          <div className="flex flex-col gap-1 lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-accent text-[12px] font-bold text-on-solid">
                RP
              </div>
              <span className="text-[15px] font-semibold">Recruit Pipeline</span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <h1 className="text-[20px] font-semibold">เข้าสู่ระบบ</h1>
            <p className="text-[12.5px] text-muted">ใช้บัญชีอีเมลของทีม HR</p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-[12.5px] text-danger"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-0.5 size-4 flex-none">
                <path d="M12 3l9 16H3z" />
                <path d="M12 9v4" />
              </svg>
              <span className="text-pretty">{error}</span>
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold">อีเมล</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="you@company.com"
              className="h-11 rounded-lg border border-line-strong bg-card px-3 text-[14px] outline-none transition focus:border-accent"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold">รหัสผ่าน</span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="h-11 rounded-lg border border-line-strong bg-card px-3 text-[14px] outline-none transition focus:border-accent"
            />
          </label>

          <SubmitButton
            className="h-11 w-full rounded-lg bg-accent text-[14px] font-semibold text-on-solid hover:bg-accent-ink"
            pendingText="กำลังเข้าสู่ระบบ…"
          >
            เข้าสู่ระบบ
          </SubmitButton>

          <p className="text-center text-[11.5px] text-faint text-pretty">
            ยังไม่มีบัญชี? ให้แอดมินเพิ่มให้ที่ Supabase → Authentication → Users
          </p>
        </form>
      </section>
    </main>
  )
}
