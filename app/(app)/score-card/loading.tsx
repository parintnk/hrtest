import { SkeletonCard, SkeletonRows } from '@/components/skeleton'

export default function Loading() {
  return (
    <div className="grid items-start gap-3.5 p-4 lg:grid-cols-[392px_1fr] lg:px-[18px] lg:pb-5">
      <div className="flex flex-col gap-3.5">
        <SkeletonCard lines={6} />
        <SkeletonCard lines={3} />
      </div>
      <SkeletonRows rows={5} />
    </div>
  )
}
