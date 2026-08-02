import { extractText, getDocumentProxy } from 'unpdf'

/** ต่ำกว่านี้แปลว่าเป็น PDF สแกน (ภาพ) — ส่งเข้า AI ไปก็ได้ขยะกลับมา */
export const MIN_CV_CHARS = 200

// PDF ที่ฝัง font แบบไม่มี ToUnicode คืนตัวอักษรบางตัวเป็น NUL/control char
// ถ้าไม่ล้างออก Postgres จะ insert ไม่ผ่าน (คอลัมน์ text เก็บ \u0000 ไม่ได้)
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g

export async function pdfToText(file: File): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
  const { text } = await extractText(pdf, { mergePages: true })
  return text
    .replace(CONTROL_CHARS, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
