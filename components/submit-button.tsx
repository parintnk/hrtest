'use client'

import { useFormStatus } from 'react-dom'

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
      className={`cursor-pointer disabled:cursor-progress disabled:opacity-60 ${className}`}
      {...props}
    >
      {pending ? (pendingText ?? 'กำลังทำงาน…') : children}
    </button>
  )
}
