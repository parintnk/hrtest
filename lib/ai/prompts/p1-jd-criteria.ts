import { Type, type Schema } from '@google/genai'

export const PROMPT_VERSION = 'p1-jd-criteria@v1'

export type JobCriteria = {
  role_title: string
  must_have_skills: string[]
  nice_to_have_skills: string[]
  min_years: number | null
  max_years: number | null
  seniority: string
  locations: string[]
  search_keywords: string[]
  red_flags: string[]
}

export const schema: Schema = {
  type: Type.OBJECT,
  required: [
    'role_title',
    'must_have_skills',
    'nice_to_have_skills',
    'min_years',
    'max_years',
    'seniority',
    'locations',
    'search_keywords',
    'red_flags',
  ],
  propertyOrdering: [
    'role_title',
    'seniority',
    'min_years',
    'max_years',
    'must_have_skills',
    'nice_to_have_skills',
    'locations',
    'search_keywords',
    'red_flags',
  ],
  properties: {
    role_title: { type: Type.STRING, description: 'ชื่อตำแหน่งตามที่ JD ระบุ' },
    must_have_skills: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'ทักษะที่ขาดไม่ได้ 3-8 ข้อ ใช้ชื่อเครื่องมือ/เทคโนโลยีตามที่ JD เขียน',
    },
    nice_to_have_skills: { type: Type.ARRAY, items: { type: Type.STRING } },
    min_years: { type: Type.NUMBER, nullable: true, description: 'ปีประสบการณ์ขั้นต่ำ ถ้า JD ไม่ระบุให้เป็น null' },
    max_years: { type: Type.NUMBER, nullable: true },
    seniority: {
      type: Type.STRING,
      enum: ['intern', 'junior', 'mid', 'senior', 'lead', 'principal'],
      description: 'เลือกระดับที่ใกล้เคียงที่สุดจาก JD',
    },
    locations: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'สถานที่ทำงาน เช่น Bangkok, Remote' },
    search_keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '6-12 คำค้นสำหรับหาโปรไฟล์ ต้องผสมทั้งคำอังกฤษและคำไทยที่คนไทยใช้จริงในประกาศงาน/เรซูเม่',
    },
    red_flags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'สัญญาณที่บอกว่าคนคนนี้น่าจะไม่เหมาะ',
    },
  },
}

export const system = `คุณคือ technical recruiter ในไทยที่อ่าน JD สายวิศวกรรมซอฟต์แวร์มาแล้วหลายพันใบ
หน้าที่: แปลง JD เป็นเกณฑ์คัดคนที่เอาไปค้นหาโปรไฟล์ได้จริง

กติกา:
- ห้ามเดาสิ่งที่ JD ไม่ได้พูดถึง ตัวเลขที่ไม่ระบุให้คืน null รายการที่ไม่มีให้คืน array ว่าง
- must_have_skills เอาเฉพาะสิ่งที่ JD บอกว่าจำเป็นจริง ไม่ใช่ทุกคำที่โผล่ใน JD
- search_keywords คือคำที่จะเอาไปค้นบน LinkedIn / JobBKK / กลุ่ม Facebook หางาน
  ต้องมีทั้งศัพท์อังกฤษ (เช่น "n8n", "workflow automation") และคำไทยที่ใช้กันจริง
  (เช่น "ทำ automation", "เขียน API", "วิศวกรข้อมูล") อย่าแปลตรงตัวแบบที่ไม่มีใครใช้
- red_flags ต้องอ้างอิงจาก JD ถ้า JD เขียนหัวข้อ red flag ไว้ให้ยึดตามนั้น`

export const buildUser = (jdText: string) => `JD:\n\n${jdText}`
