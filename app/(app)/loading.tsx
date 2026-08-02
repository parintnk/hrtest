import { Skeleton, SkeletonCard, SkeletonRows } from '@/components/skeleton'

export default function Loading() {
  return (
    <div className="flex flex-col gap-3.5 mx-auto max-w-[1440px] px-4 py-4 lg:px-6">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="grid gap-3.5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SkeletonCard lines={4} />
        </div>
        <SkeletonCard lines={4} />
      </div>
      <div className="grid gap-3.5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SkeletonRows rows={4} />
        </div>
        <SkeletonCard lines={5} />
      </div>
    </div>
  )
}
