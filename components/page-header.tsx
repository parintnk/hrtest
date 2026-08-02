/** หัวข้อหน้ามาตรฐาน — ทุกหน้าใช้อันเดียวกัน ผู้ใช้จะรู้เสมอว่าอยู่หน้าไหนและทำอะไรได้ */
export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="border-b border-line bg-card">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:px-6">
        <div className="flex min-w-0 flex-col">
          <h1 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h1>
          {description && <p className="text-[12.5px] text-muted text-pretty">{description}</p>}
        </div>
        <div className="flex-1" />
        {actions}
      </div>
      {children && (
        <div className="mx-auto max-w-[1440px] px-4 pb-2.5 lg:px-6">{children}</div>
      )}
    </div>
  )
}

/** กรอบเนื้อหาของทุกหน้า — จำกัดความกว้างไม่ให้ยืดจนอ่านยากบนจอกว้าง */
export function PageBody({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1440px] px-4 py-4 lg:px-6 ${className}`}>{children}</div>
}
