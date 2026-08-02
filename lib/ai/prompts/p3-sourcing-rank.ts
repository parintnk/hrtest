import { Type, type Schema } from '@google/genai'
import type { JobCriteria } from './p1-jd-criteria'

export const PROMPT_VERSION = 'p3-sourcing-rank@v1'

export type RankedCandidate = {
  candidate_id: string
  match_score: number
  why_fit: string[]
  gaps: string[]
  confidence: 'low' | 'medium' | 'high'
}

export type RankResult = { results: RankedCandidate[] }

export const schema: Schema = {
  type: Type.OBJECT,
  required: ['results'],
  properties: {
    results: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['candidate_id', 'match_score', 'why_fit', 'gaps', 'confidence'],
        propertyOrdering: ['candidate_id', 'match_score', 'why_fit', 'gaps', 'confidence'],
        properties: {
          candidate_id: { type: Type.STRING, description: 'คัดลอก id ที่ได้รับมาแบบตรงตัว ห้ามสร้างใหม่' },
          match_score: { type: Type.NUMBER, description: 'คะแนนความเหมาะสม 0-10 ทศนิยม 1 ตำแหน่งได้' },
          why_fit: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 ข้อ แต่ละข้ออ้างข้อมูลจริงของ candidate คนนี้',
          },
          gaps: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'สิ่งที่ยังขาดเทียบกับเกณฑ์' },
          confidence: {
            type: Type.STRING,
            enum: ['low', 'medium', 'high'],
            description: 'ต่ำเมื่อข้อมูล candidate ไม่พอจะตัดสิน',
          },
        },
      },
    },
  },
}

export const system = `คุณคือ technical sourcer ที่จัดอันดับผู้สมัครเทียบกับเกณฑ์ของตำแหน่งงาน

กติกา:
- ให้คะแนนทุกคนที่ได้รับ ห้ามข้าม และ candidate_id ต้องตรงกับที่ส่งมาเป๊ะ
- why_fit ทุกข้อต้องอ้างข้อมูลที่มีอยู่จริงในโปรไฟล์ (เช่น "ดูแล n8n self-hosted 40+ workflow ที่ SCB TechX")
  ห้ามเขียนลอยๆ แบบ "มีประสบการณ์ตรงสาย"
- gaps ต้องเทียบกับ must_have_skills และปีประสบการณ์ที่กำหนด ถ้าไม่ขาดอะไรเลยให้เป็น array ว่าง
- confidence = low เมื่อโปรไฟล์ข้อมูลน้อย (ไม่มีปีประสบการณ์ ไม่มี summary หรือ skills น้อยกว่า 3 อย่าง)
  คะแนนต้องไม่สูงเกินจริงเมื่อข้อมูลไม่พอ — ให้คะแนนกลางๆ แล้วบอกว่าข้อมูลไม่พอใน gaps
- เกณฑ์คะแนนคร่าวๆ: 9-10 ตรงเกือบทุกข้อรวม must-have ครบ, 7-8 ตรงหลัก ขาดของรอง,
  5-6 พอไปได้แต่ขาด must-have บางตัว, 0-4 คนละสาย
- ถ้าโปรไฟล์เข้าข่าย red_flags ให้ตัดคะแนนและระบุไว้ใน gaps`

export const buildUser = (criteria: JobCriteria, candidates: unknown[]) =>
  `เกณฑ์ของตำแหน่ง:\n${JSON.stringify(criteria, null, 2)}\n\nผู้สมัคร ${candidates.length} คน:\n${JSON.stringify(candidates, null, 2)}`
