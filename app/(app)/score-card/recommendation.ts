export const RECOMMENDATION: Record<string, { label: string; className: string }> = {
  advance: { label: 'ไปต่อ (advance)', className: 'border-[#2e6b4f] bg-[#eaf2ed] text-[#2e6b4f]' },
  hold: { label: 'พักไว้ก่อน (hold)', className: 'border-warn bg-warn-soft text-warn' },
  reject: { label: 'ไม่ผ่าน (reject)', className: 'border-danger bg-danger-soft text-danger' },
}

export const CONFIDENCE: Record<string, string> = {
  high: 'ความมั่นใจสูง',
  medium: 'ความมั่นใจปานกลาง',
  low: 'ความมั่นใจต่ำ',
}
