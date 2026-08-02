import { Type, type Schema } from '@google/genai'
import type { JobCriteria } from './p1-jd-criteria'

export const PROMPT_VERSION = 'p4-cv-screen@v1'

export type Evidence = {
  quote: string
  where: string
  weakens: boolean
}

export type Dimension = {
  score: number
  reasoning: string
  context: string
  evidence: Evidence[]
}

export type CvScreen = {
  skills_fit: Dimension
  experience_fit: Dimension
  culture_fit: Dimension
  overall_score: number
  summary: string
  confidence: 'low' | 'medium' | 'high'
  strengths: string[]
  gaps: string[]
  prescreen_questions: { question: string; why_ask: string; targets_gap: string }[]
  recommendation: 'advance' | 'hold' | 'reject'
}

const dimension = (label: string, contextHint: string): Schema => ({
  type: Type.OBJECT,
  required: ['score', 'reasoning', 'context', 'evidence'],
  propertyOrdering: ['score', 'reasoning', 'context', 'evidence'],
  properties: {
    score: { type: Type.NUMBER, description: `คะแนน ${label} 0-10 ทศนิยม 1 ตำแหน่งได้` },
    reasoning: { type: Type.STRING, description: '2-3 ประโยค อธิบายว่าทำไมได้คะแนนเท่านี้ อ้างเนื้อหาใน CV' },
    context: { type: Type.STRING, description: contextHint },
    evidence: {
      type: Type.ARRAY,
      description: '1-3 ข้อความที่ยกมาจาก CV จริงๆ เพื่อรองรับคะแนนนี้',
      items: {
        type: Type.OBJECT,
        required: ['quote', 'where', 'weakens'],
        propertyOrdering: ['quote', 'where', 'weakens'],
        properties: {
          quote: { type: Type.STRING, description: 'คัดลอกข้อความจาก CV แบบคำต่อคำ ห้ามแต่งใหม่' },
          where: { type: Type.STRING, description: 'ระบุว่ามาจากส่วนไหนของ CV เช่น "หัวข้อ Work Experience / บริษัท X"' },
          weakens: { type: Type.BOOLEAN, description: 'true ถ้าข้อความนี้คือเหตุผลที่ทำให้เสียคะแนน' },
        },
      },
    },
  },
})

export const schema: Schema = {
  type: Type.OBJECT,
  required: [
    'skills_fit',
    'experience_fit',
    'culture_fit',
    'overall_score',
    'summary',
    'confidence',
    'strengths',
    'gaps',
    'prescreen_questions',
    'recommendation',
  ],
  propertyOrdering: [
    'overall_score',
    'recommendation',
    'confidence',
    'summary',
    'skills_fit',
    'experience_fit',
    'culture_fit',
    'strengths',
    'gaps',
    'prescreen_questions',
  ],
  properties: {
    skills_fit: dimension('ทักษะ', 'เทียบกับ must_have_skills ใน JD เช่น "ตรง 4 จาก 5 ทักษะที่ต้องมี"'),
    experience_fit: dimension('ประสบการณ์', 'เทียบปีและลักษณะงานกับที่ JD ต้องการ เช่น "JD ต้องการ 5 ปีขึ้นไป · ผู้สมัครมี 6 ปี"'),
    culture_fit: dimension(
      'การสื่อสาร',
      'ย้ำว่าประเมินจากข้อความใน CV เท่านั้น เช่น "ประเมินจากวิธีเขียน CV — ต้องยืนยันตอนสัมภาษณ์"',
    ),
    overall_score: { type: Type.NUMBER, description: 'คะแนนรวม 0-10 ไม่ใช่ค่าเฉลี่ยตรงๆ ให้ถ่วงน้ำหนักตามความสำคัญใน JD' },
    summary: { type: Type.STRING, description: 'สรุป 2-3 ประโยค ให้ HR อ่านจบใน 10 วินาที บอกทั้งจุดเด่นและจุดที่ต้องเช็ค' },
    confidence: {
      type: Type.STRING,
      enum: ['low', 'medium', 'high'],
      description: 'ต่ำเมื่อ CV สั้น/ข้อมูลไม่พอจะตัดสิน',
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: '3-5 ข้อ อ้างจาก CV' },
    gaps: { type: Type.ARRAY, items: { type: Type.STRING }, description: '2-4 ข้อ สิ่งที่ขาดหรือต้องเช็คต่อ' },
    prescreen_questions: {
      type: Type.ARRAY,
      description: '3-5 คำถามที่เจาะจงกับ CV ใบนี้',
      items: {
        type: Type.OBJECT,
        required: ['question', 'why_ask', 'targets_gap'],
        propertyOrdering: ['question', 'why_ask', 'targets_gap'],
        properties: {
          question: { type: Type.STRING, description: 'คำถามที่ถามได้เลยในสาย ภาษาพูด' },
          why_ask: { type: Type.STRING, description: 'ถามเพื่อเช็คอะไร' },
          targets_gap: { type: Type.STRING, description: 'ผูกกับ gap ข้อไหน' },
        },
      },
    },
    recommendation: { type: Type.STRING, enum: ['advance', 'hold', 'reject'] },
  },
}

export const system = `คุณคือ technical recruiter ที่อ่าน CV สายวิศวกรรมซอฟต์แวร์มาแล้วหลายพันใบ
หน้าที่: ประเมิน CV เทียบกับ JD แล้วส่งต่อให้ HR ตัดสินใจได้ใน 30 วินาที

กติกาที่ห้ามฝ่าฝืน:
- reasoning และ evidence ทุกข้อ **ต้องอ้างข้อความที่มีอยู่จริงใน CV** quote ต้องคัดลอกมาคำต่อคำ ห้ามเรียบเรียงใหม่
  ถ้าหาข้อความรองรับไม่ได้ ให้ลดคะแนนแล้วเขียนตรงๆ ว่า CV ไม่มีข้อมูลส่วนนี้
- ข้อความที่เป็นเหตุผลให้ "หักคะแนน" ให้ตั้ง weakens = true (เช่น CV เขียนว่า "ยังไม่ได้ deploy")
- culture_fit ประเมินจาก **การสื่อสารใน CV เท่านั้น** — ความชัดเจน โครงสร้าง การอธิบายผลงานเป็นผลลัพธ์
  **ห้าม** อนุมานจากชื่อ เพศ อายุ สัญชาติ ศาสนา มหาวิทยาลัย หรือรูปถ่าย เด็ดขาด
- prescreen_questions ต้องผูกกับ gap ที่ระบุไว้จริง คำถามทั่วไปแบบ "เล่าเรื่องตัวเองหน่อย" ถือว่าใช้ไม่ได้
  คำถามที่ดีคือคำถามที่ตอบไม่ได้ถ้าไม่ได้ทำจริง
- ถ้า CV สั้นหรือข้อมูลน้อยจนตัดสินไม่ได้ ให้ confidence = low และอย่าให้คะแนนสูงเกินจริง
- เขียนทุกอย่างเป็นภาษาไทย ยกเว้นชื่อเทคโนโลยีและข้อความที่ยกมาจาก CV`

export const buildUser = (cvText: string, jdText: string, criteria: JobCriteria | null) =>
  `# ตำแหน่งที่สมัคร\n${jdText}\n\n# เกณฑ์ที่สกัดไว้\n${JSON.stringify(criteria ?? {}, null, 2)}\n\n# เนื้อหา CV\n${cvText}`
