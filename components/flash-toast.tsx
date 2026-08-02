'use client'

import { useEffect, useRef } from 'react'
import { useToast } from './toast'

/** ข้อความที่ server page ส่งมาทาง searchParams (เช่นกลับมาจาก OAuth) — เด้งเป็น toast ครั้งเดียว */
export function FlashToast({
  kind,
  title,
  detail,
}: {
  kind: 'success' | 'error' | 'info'
  title: string
  detail?: string
}) {
  const toast = useToast()
  const fired = useRef(false)

  useEffect(() => {
    if (fired.current) return
    fired.current = true
    toast(kind, title, detail)
  }, [kind, title, detail, toast])

  return null
}
