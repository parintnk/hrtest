// ตรรกะ dedupe/merge ล้วนๆ ไม่แตะ DB — รันเช็คได้ด้วย `node lib/sourcing/dedupe.check.ts`

type Profile = {
  full_name?: string | null
  email?: string | null
  phone?: string | null
  current_title?: string | null
  current_company?: string | null
  years_experience?: number | null
  location?: string | null
  skills?: string[] | null
  summary?: string | null
}

/** +66 81 234 5678 / 081-234-5678 → 812345678 (เทียบกันได้ทุกรูปแบบที่คนไทยเขียน) */
export function normalizePhone(raw?: string | null): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  return digits.length >= 9 ? digits.slice(-9) : null
}

/**
 * merge ข้อมูลใหม่เข้ากับที่มีอยู่: ห้ามทับค่าที่มีอยู่แล้วด้วย null และ union skills
 * คืนเฉพาะ field ที่เปลี่ยนจริง (คืน {} = ไม่ต้อง update)
 */
export function mergeCandidate(existing: Profile, incoming: Profile): Partial<Profile> {
  const patch: Partial<Profile> = {}
  const fields = [
    'full_name',
    'email',
    'phone',
    'current_title',
    'current_company',
    'years_experience',
    'location',
    'summary',
  ] as const

  for (const field of fields) {
    const next = incoming[field]
    if (next === null || next === undefined || next === '') continue
    if (existing[field] === null || existing[field] === undefined || existing[field] === '') {
      patch[field] = next as never
    }
  }

  const merged = unionSkills(existing.skills, incoming.skills)
  if (merged.length !== (existing.skills ?? []).length) patch.skills = merged

  return patch
}

/** รวม skills โดยไม่สนตัวพิมพ์ใหญ่เล็ก แต่เก็บรูปแบบเดิมของตัวที่มีอยู่ก่อน */
export function unionSkills(a?: string[] | null, b?: string[] | null): string[] {
  const out = [...(a ?? [])]
  const seen = new Set(out.map((s) => s.toLowerCase().trim()))
  for (const skill of b ?? []) {
    const key = skill.toLowerCase().trim()
    if (key && !seen.has(key)) {
      seen.add(key)
      out.push(skill)
    }
  }
  return out
}

export type MatchRow = { candidate_id: string; match_kind: string; score: number }

/** email/phone → merge อัตโนมัติได้, ชื่อคล้าย+บริษัทเดียวกัน → ต้องให้ HR ยืนยัน */
export function decideMatch(matches: MatchRow[]): { autoMerge?: string; needsReview?: string } {
  const auto = matches.find((m) => m.match_kind === 'email' || m.match_kind === 'phone')
  if (auto) return { autoMerge: auto.candidate_id }

  const similar = [...matches]
    .filter((m) => m.match_kind === 'name_company')
    .sort((a, b) => b.score - a.score)[0]
  return similar ? { needsReview: similar.candidate_id } : {}
}
