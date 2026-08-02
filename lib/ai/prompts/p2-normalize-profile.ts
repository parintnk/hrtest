import { Type, type Schema } from '@google/genai'

// v2: ส่งวันที่วันนี้เข้าไปด้วย — v1 นับปีประสบการณ์ขาดไป 2-3 ปีเพราะโมเดลยึดวันที่จากข้อมูลเทรน
// v3: เพิ่ม is_job_seeker — feed ของกลุ่ม Facebook มีโพสต์ขายของ/ปล่อยเช่าปนมา v2 แปลงนายหน้าคอนโดเป็นผู้สมัคร
export const PROMPT_VERSION = 'p2-normalize-profile@v3'

export type NormalizedProfile = {
  is_job_seeker: boolean
  full_name: string | null
  email: string | null
  phone: string | null
  current_title: string | null
  current_company: string | null
  years_experience: number | null
  location: string | null
  skills: string[]
  summary: string | null
}

export const schema: Schema = {
  type: Type.OBJECT,
  required: [
    'is_job_seeker',
    'full_name',
    'email',
    'phone',
    'current_title',
    'current_company',
    'years_experience',
    'location',
    'skills',
    'summary',
  ],
  properties: {
    is_job_seeker: {
      type: Type.BOOLEAN,
      description:
        'ต้นฉบับนี้เป็นคนที่กำลังหางาน/เสนอตัวรับงานสายไอทีหรือไม่ — โปรไฟล์จาก LinkedIn/JobBKK ให้ true เสมอ',
    },
    full_name: {
      type: Type.STRING,
      nullable: true,
      description: 'ชื่อ-นามสกุลตามที่ปรากฏในต้นฉบับ ถ้าต้นฉบับไม่มีชื่อ (เช่นเรซูเม่ที่ปิดข้อมูลติดต่อ) ให้คืน null',
    },
    email: { type: Type.STRING, nullable: true },
    phone: { type: Type.STRING, nullable: true, description: 'เบอร์ตามต้นฉบับ ไม่ต้องจัดรูปแบบ' },
    current_title: { type: Type.STRING, nullable: true },
    current_company: { type: Type.STRING, nullable: true },
    years_experience: {
      type: Type.NUMBER,
      nullable: true,
      description: 'คำนวณจากช่วงเวลาที่ระบุ ถ้าคำนวณไม่ได้ให้เป็น null ห้ามเดา',
    },
    location: { type: Type.STRING, nullable: true, description: 'จังหวัด/เมือง เช่น Bangkok' },
    skills: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'ชื่อเครื่องมือ/ภาษา/เทคโนโลยี' },
    summary: { type: Type.STRING, nullable: true, description: 'สรุปโปรไฟล์ 1-2 ประโยค อ้างจากต้นฉบับเท่านั้น' },
  },
}

export const system = `คุณคือระบบ normalize ข้อมูลผู้สมัครจากหลายแหล่ง (LinkedIn, JobBKK, โพสต์ในกลุ่ม Facebook)
ให้อยู่ใน schema เดียวกัน

กติกาที่ห้ามฝ่าฝืน:
- ห้ามเดา field ที่ไม่มีในต้นฉบับ ไม่มีก็คืน null — ข้อมูลผิดหนึ่ง field ทำให้ HR เลิกเชื่อทั้งระบบ
- ห้ามเติมทักษะที่ต้นฉบับไม่ได้พูดถึง แม้จะเดาได้จากตำแหน่งงาน
- years_experience คำนวณจากช่วงเวลาที่ระบุจริง (เช่น positions ที่มี startDate/endDate หรือข้อความ "8 ปี")
  endDate = null หรือ "Present" หมายถึงยังทำอยู่ ให้นับถึง "วันนี้" ตามวันที่ที่ระบุมาในข้อความ ไม่ใช่วันที่ที่คุณเดาเอง
  ถ้ามีหลายตำแหน่งให้รวมช่วงเวลาทั้งหมด ถ้าไม่มีข้อมูลเวลาเลยให้คืน null
- ข้อความไทยให้คงภาษาไทยไว้ อย่าแปลชื่อคนหรือชื่อบริษัท
- โพสต์หางานในกลุ่ม Facebook มักมีเบอร์โทร/อีเมลอยู่ในเนื้อโพสต์ ให้ดึงออกมาถ้ามี
- is_job_seeker = false เมื่อต้นฉบับไม่ใช่คนหางาน เช่น โพสต์ขายของ ปล่อยเช่าคอนโด โฆษณา
  ประกาศรับสมัครงาน หรือโพสต์ของนายหน้า/เอเจนซี่ที่เสนอบริการอื่นที่ไม่ใช่งานสายไอที
  กรณีนี้ field อื่นจะเป็น null หมดก็ได้ ไม่ต้องพยายามเดา`

// ต้องบอกวันที่วันนี้ ไม่งั้นโมเดลนับ "ถึงปัจจุบัน" จากวันที่ในข้อมูลเทรน แล้วปีประสบการณ์จะขาดไปหลายปี
export const buildUser = (source: string, payload: unknown) =>
  `วันนี้คือ ${new Date().toISOString().slice(0, 10)}\nsource: ${source}\n\npayload:\n${JSON.stringify(payload, null, 2)}`
