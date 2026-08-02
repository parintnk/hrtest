'use client'

import { useFormStatus } from 'react-dom'
import { Spinner } from './progress'

export function SubmitButton({
  children,
  pendingText,
  className = '',
  ...props
}: React.ComponentProps<'button'> & { pendingText?: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 transition active:scale-[0.99] disabled:cursor-progress disabled:opacity-60 ${className}`}
      {...props}
    >
      {pending && <Spinner className="size-3 text-current" />}
      {pending ? (pendingText ?? 'กำลังทำงาน…') : children}
    </button>
  )
}
