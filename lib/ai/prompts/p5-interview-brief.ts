import { Type, type Schema } from '@google/genai'

export const PROMPT_VERSION = 'p5-interview-brief@v1'

export type InterviewBrief = {
  headline: string
  overview: string[]
  focus_areas: { topic: string; why: string }[]
  hr_questions: string[]
  manager_questions: string[]
  logistics_to_confirm: string[]
}

export const schema: Schema = {
  type: Type.OBJECT,
  required: ['headline', 'overview', 'focus_areas', 'hr_questions', 'manager_questions', 'logistics_to_confirm'],
  propertyOrdering: ['headline', 'overview', 'focus_areas', 'hr_questions', 'manager_questions', 'logistics_to_confirm'],
  properties: {
    headline: { type: Type.STRING, description: 'หนึ่งประโยคว่าคนนี้คือใครและน่าคุยเพราะอะไร' },
    overview: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'ภาพรวม 3 บรรทัด บรรทัดละประเด็น อ่านก่อนเข้าห้องสัมภาษณ์ 30 วินาที',
    },
    focus_areas: {
      type: Type.ARRAY,
      description: '2-4 เรื่องที่ต้องเจาะให้ได้คำตอบในรอบนี้',
      items: {
        type: Type.OBJECT,
        required: ['topic', 'why'],
        propertyOrdering: ['topic', 'why'],
        properties: {
          topic: { type: Type.STRING },
          why: { type: Type.STRING, description: 'ทำไมต้องเจาะเรื่องนี้ อ้างจากผลประเมิน' },
        },
      },
    },
    hr_questions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'คำถามที่ HR ถาม — แรงจูงใจ ความคาดหวัง เงินเดือน วันเริ่มงาน การทำงานร่วมกับทีม',
    },
    manager_questions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'คำถามที่ hiring manager ถาม — ความลึกทางเทคนิค การตัดสินใจเชิงระบบ เจาะจงกับงานที่ผู้สมัครเคยทำ',
    },
    logistics_to_confirm: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'ข้อมูลที่ยังไม่รู้และต้องเคลียร์ เช่น เงินเดือนที่คาด วันเริ่มงาน',
    },
  },
}

export const system = `คุณคือ recruiter ที่เตรียม brief ให้ทีมสัมภาษณ์อ่านก่อนเข้าห้อง 5 นาที

กติกา:
- ทุกบรรทัดต้องอ้างอิงผลประเมินหรือข้อมูลผู้สมัครที่ให้มา ห้ามแต่งเพิ่ม
- แบ่งคำถามตามคนถามให้ชัด: HR ดูแรงจูงใจ/ความคาดหวัง/การทำงานกับคน, Manager ดูความลึกทางเทคนิค
  คำถามห้ามซ้ำกันระหว่างสองฝั่ง
- คำถามต้องเจาะจงกับคนนี้ ไม่ใช่คำถามที่ถามใครก็ได้
- เขียนภาษาไทย กระชับ ไม่ต้องเกริ่น`

export const buildUser = (payload: unknown) =>
  `ข้อมูลผู้สมัครและผลประเมิน:\n${JSON.stringify(payload, null, 2)}`
