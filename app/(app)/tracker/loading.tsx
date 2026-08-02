import { Skeleton } from '@/components/skeleton'

export default function Loading() {
  return (
    <>
      <div className="flex items-center gap-2 border-b border-line bg-card px-4 py-3 lg:px-6">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-7 w-40" />
        <div className="flex-1" />
        <Skeleton className="h-7 w-28" />
      </div>
      <div className="grid items-start gap-3 mx-auto max-w-[1440px] px-4 py-4 lg:px-6 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, column) => (
          <div key={column} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <div className="flex min-h-[420px] flex-col gap-2 rounded-lg bg-[#efeeea] p-2">
              {Array.from({ length: 3 - (column % 2) }, (_, card) => (
                <Skeleton key={card} className="h-[74px] w-full rounded-md bg-card" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
