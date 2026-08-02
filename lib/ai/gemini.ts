import { GoogleGenAI, ApiError, ThinkingLevel, type Schema } from '@google/genai'

// gemini-3.1-flash-lite: thinking ปิดโดย default, ถูกและเร็วพอสำหรับงาน extract/จัดอันดับ
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.1-flash-lite'

export class AiError extends Error {}

let cached: GoogleGenAI | undefined

function client() {
  // .env.local ของโปรเจกต์นี้เก็บ key ไว้ชื่อ AI — รองรับทั้งสองชื่อ
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.AI
  if (!apiKey) {
    throw new AiError('ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน .env.local — ฟีเจอร์ AI จึงใช้งานไม่ได้')
  }
  return (cached ??= new GoogleGenAI({ apiKey }))
}

/** Gemini 3.x ใช้ thinkingLevel, 2.5 ใช้ thinkingBudget — ส่งผิดรุ่นจะถูกเมินเงียบๆ */
function thinking(think: boolean) {
  if (GEMINI_MODEL.startsWith('gemini-3')) {
    return { thinkingLevel: think ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL }
  }
  return { thinkingBudget: think ? -1 : 0 }
}

type Args = {
  system: string
  user: string
  schema: Schema
  /** เปิดเมื่อต้องใช้เหตุผลจริง (จัดอันดับ/ประเมิน) ปิดสำหรับงาน extract ล้วน */
  think?: boolean
  signal?: AbortSignal
}

/** เรียก Gemini แบบ structured output เสมอ — ไม่มีการ parse JSON ออกจาก markdown fence */
export async function generateJson<T>({ system, user, schema, think = false, signal }: Args): Promise<T> {
  const res = await client().models.generateContent({
    model: GEMINI_MODEL,
    contents: user,
    config: {
      systemInstruction: system,
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0,
      maxOutputTokens: 8192,
      thinkingConfig: thinking(think),
      abortSignal: signal,
      // SDK ไม่ retry ให้เองถ้าไม่สั่ง
      httpOptions: { timeout: 60_000, retryOptions: { attempts: 3 } },
    },
  }).catch((error: unknown) => {
    if (error instanceof Error && error.name === 'AbortError') throw new AiError('เรียก Gemini นานเกินไป (timeout)')
    if (error instanceof ApiError) {
      if (error.status === 429) throw new AiError('โควตา Gemini เต็มชั่วคราว ลองใหม่อีกครั้งในอีกสักครู่')
      if (error.status === 400) throw new AiError('Gemini ปฏิเสธคำขอ (ตรวจ API key หรือขนาด input)')
      throw new AiError(`Gemini ตอบกลับผิดพลาด (HTTP ${error.status})`)
    }
    throw error
  })

  const finishReason = res.candidates?.[0]?.finishReason
  if (finishReason && finishReason !== 'STOP') {
    // MAX_TOKENS คืน JSON ที่ตัดกลางคัน parse ไม่ได้ ต้องดักก่อน
    throw new AiError(`Gemini ตอบไม่จบ (${finishReason})`)
  }

  const text = res.text
  if (!text) {
    throw new AiError(`Gemini ไม่ได้ตอบกลับ (${res.promptFeedback?.blockReason ?? 'ไม่ทราบสาเหตุ'})`)
  }

  try {
    return JSON.parse(text) as T
  } catch {
    throw new AiError('Gemini คืนค่าที่ไม่ใช่ JSON ที่อ่านได้')
  }
}
