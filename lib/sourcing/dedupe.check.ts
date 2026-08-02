// เช็คตรรกะ dedupe: `node lib/sourcing/dedupe.check.ts`
import assert from 'node:assert/strict'
import { normalizePhone, mergeCandidate, unionSkills, decideMatch } from './dedupe.ts'

// เบอร์รูปแบบไทยทุกแบบต้องเทียบกันติด
assert.equal(normalizePhone('081-234-5678'), '812345678')
assert.equal(normalizePhone('+66 81 234 5678'), '812345678')
assert.equal(normalizePhone('0812345678'), normalizePhone('+66812345678'))
assert.equal(normalizePhone('1234'), null)
assert.equal(normalizePhone(null), null)

// ห้ามทับค่าที่มีอยู่ด้วย null และห้ามทับค่าที่มีอยู่ด้วยค่าใหม่
assert.deepEqual(mergeCandidate({ email: 'a@b.c', phone: null }, { email: 'x@y.z', phone: '0812345678' }), {
  phone: '0812345678',
})
assert.deepEqual(mergeCandidate({ full_name: 'A', skills: ['n8n'] }, { full_name: 'B', skills: null }), {})

// skills รวมกันแบบไม่ซ้ำ ไม่สนตัวพิมพ์
assert.deepEqual(unionSkills(['n8n', 'Python'], ['python', 'Docker']), ['n8n', 'Python', 'Docker'])
assert.deepEqual(mergeCandidate({ skills: ['n8n'] }, { skills: ['Docker'] }), { skills: ['n8n', 'Docker'] })

// email/phone = auto merge, ชื่อคล้าย = ต้องให้คนยืนยัน
assert.deepEqual(decideMatch([{ candidate_id: 'c1', match_kind: 'email', score: 1 }]), { autoMerge: 'c1' })
assert.deepEqual(
  decideMatch([
    { candidate_id: 'c1', match_kind: 'name_company', score: 0.87 },
    { candidate_id: 'c2', match_kind: 'name_company', score: 0.92 },
  ]),
  { needsReview: 'c2' },
)
assert.deepEqual(decideMatch([]), {})

console.log('dedupe ok')
