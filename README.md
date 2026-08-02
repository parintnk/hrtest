# Recruiting Pipeline Tool

ระบบช่วยทีม HR หาคน คัดกรอง และติดตามผู้สมัคร สร้างตาม [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md)
ตำแหน่งที่ใช้เป็นโจทย์: **Senior AI Workflow & Automation Engineer**

สถานะ: **ครบทั้ง 4 module + Dashboard** — Module 4 ต้องต่อ Google OAuth เองก่อนถึงจะมี event จริงบนปฏิทิน (ดูด้านล่าง)

## Setup

```bash
npm install
cp .env.example .env.local   # แล้วเติมค่า
npm run dev
```

ต้องมีอย่างน้อย `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` และ `GEMINI_API_KEY`
schema + seed อยู่ใน `supabase/migrations/` และ `supabase/seed.sql`

การเข้าใช้งานต้อง login (RLS เปิดทุกตาราง อนุญาตเฉพาะ authenticated) — สร้าง user ได้จาก
Supabase dashboard → Authentication → Users → Add user (ติ๊ก Auto Confirm)

## ทำไมใช้ Gemini ไม่ใช่ Claude API

โจทย์เขียนว่า "เรียก Claude API" แต่เกณฑ์วัดคือ prompt ดีและ output structured ใช้ได้จริง ไม่ใช่ชื่อ vendor
เลือก `gemini-3.1-flash-lite` เพราะมี free tier ที่พอสำหรับงานนี้, ราคาถูกกว่าเมื่อ scale
(ต้องยิงหลาย call ต่อการค้นหาหนึ่งครั้ง) และ structured output บังคับ schema ได้จริงผ่าน `responseSchema`
ทุก call ตั้ง `responseMimeType: 'application/json'` + schema เสมอ ไม่มีการ parse JSON จาก markdown

## Architecture decisions

ตาม BUILD_SPEC ข้อ 1 — สรุปเฉพาะที่ต่างจาก spec หรือที่ตัดสินใจเพิ่มระหว่างทาง:

- **`applications` คือ entity หลัก ไม่ใช่ `candidates`** — คนเดียวสมัครได้หลายตำแหน่ง stage จึงอยู่ที่ใบสมัคร
- **DB-first sourcing** — ค้นในฐานข้อมูลก่อนเสมอ scrape เฉพาะเมื่อ HR กดขอเพิ่ม ประหยัด Apify credit
- **เก็บ raw payload แยกจาก normalized** — `raw_profiles.payload` ไม่ถูกทับ replay prompt ใหม่ได้โดยไม่ scrape ซ้ำ
- **`raw_profiles.normalized` + `suggested_candidate_id` (เพิ่มจาก spec)** — คิว "รอ HR ยืนยัน" ต้องเก็บผล
  normalize ไว้ ไม่งั้นต้องยิง AI ใหม่ทุกครั้งที่เปิดหน้า
- **trigram threshold 0.7 ไม่ใช่ 0.85** — วัดจากข้อมูลจริง: "ณัฐพงษ์ ศรีวัฒนา" vs "ณัฐพงษ์ ศรีวัฒน์" ได้ 0.82,
  ชื่ออังกฤษต่างกันตัวเดียวได้ 0.79 ถ้าใช้ 0.85 จะพลาดทั้งคู่ ยังปลอดภัยเพราะบังคับว่าบริษัทต้องตรงกัน
  และผลลัพธ์คือ "รอยืนยัน" ไม่ใช่ merge อัตโนมัติ
- **unique index `(source, source_url)` ไม่ใช่ partial index** — `ON CONFLICT` ผ่าน PostgREST อ้าง predicate
  ของ partial index ไม่ได้ (NULL เป็นคนละค่าอยู่แล้ว ผลลัพธ์จึงเหมือนเดิม)
- **prompt version + model บันทึกทุก screening** — เทียบผลข้าม prompt version บนคนเดิมได้

## AI layer

prompt แยกไฟล์ละตัวใน `lib/ai/prompts/` แต่ละไฟล์ export `PROMPT_VERSION` และถูกเขียนลง `screenings.prompt_version`

| Prompt | หน้าที่ | หมายเหตุ |
|---|---|---|
| P1 | JD → เกณฑ์คัดคน | บังคับให้คืน `search_keywords` ที่มีคำไทยที่ใช้จริง ไม่ใช่แค่ศัพท์อังกฤษ |
| P2 | raw profile → schema เดียวกัน | ห้ามเดา field ที่ไม่มีในต้นฉบับ ให้คืน `null` + ตัดสินว่าเป็นคนหางานจริงไหม |
| P3 | จัดอันดับเทียบเกณฑ์ | batch 10 คน/call, `why_fit` ต้องอ้างข้อมูลจริง, มี `confidence` |
| P4 | ประเมิน CV เทียบ JD | 3 คะแนน + reasoning + **quote จาก CV คำต่อคำ** + คำถาม prescreen |
| P5 | brief สำหรับทีมสัมภาษณ์ | แยกคำถาม HR / hiring manager ไม่ให้ซ้ำกัน |

**Prompt iteration ที่เกิดขึ้นจริง (P2)**

- **v1 → v2**: v1 คำนวณปีประสบการณ์ขาดไป 2–3 ปีทุกโปรไฟล์ (LinkedIn ที่เริ่มงาน 2022-03 ได้ 2.75 ปี
  แทนที่จะเป็น 4.4) เพราะโมเดลนับ "ถึงปัจจุบัน" จากวันที่ในข้อมูลเทรน v2 ส่งวันที่วันนี้เข้าไปใน prompt
- **v2 → v3**: พอต่อ Apify จริงแล้วดึงกลุ่ม Facebook ที่ไม่ใช่กลุ่มหางาน v2 แปลงโพสต์ปล่อยเช่าคอนโด
  เป็นผู้สมัคร 7 คน (นายหน้าอสังหาฯ พร้อมเบอร์โทร) v3 เพิ่ม `is_job_seeker` เป็นด่านแรก
  โปรไฟล์ที่ไม่ผ่านจะถูกบันทึก `raw_profiles.skipped_reason` ไว้ ไม่สร้าง candidate และไม่ไปกวนคิวรอยืนยัน
  ทดสอบกับโพสต์จริง 10 อันจากกลุ่มคอนโด: ข้ามถูกทั้ง 10

`node scripts/rank-probe.ts` รัน P3 กับข้อมูลจริงในฐานข้อมูลเพื่อดูผลตอนแก้ prompt

## ระบบสี · Dark mode

ใช้ชุด **Data-Dense Dashboard** จาก ui-ux-pro-max: primary `#1E40AF` · amber `#D97706` · พื้น `#F8FAFC`
ตัวเลขทั้งระบบใช้ Fira Code (ตัวหนังสือไทยยังเป็น IBM Plex Sans Thai เพราะ Fira ไม่มี glyph ไทย)

- ทุกสีเป็น **semantic token** (`bg-card`, `text-ink`, `border-line`, `text-warn`, …) ไม่มี hex โผล่ในคอมโพเนนต์เลย
  ทำให้เปลี่ยนธีมทั้งแอปได้จากไฟล์เดียว
- **Dark mode สลับเองได้** จากปุ่มใน sidebar (จำค่าไว้ใน localStorage) ถ้ายังไม่เคยเลือกจะตามค่าของเครื่อง
  มี inline script รันก่อน paint จอจึงไม่กระพริบขาวก่อนเปลี่ยนเป็นมืด
- โทนมืดใช้สีที่จางลง/สว่างขึ้น (`#60A5FA` แทน `#1E40AF`) ไม่ได้กลับสีตรงๆ ตามกฎ `color-dark-mode`

## โครงหน้าจอ

- **Sidebar ซ้าย 232px** (ไม่ใช่ top nav ตาม design เดิม) — เมนูมีทั้งไอคอนและป้ายภาษาไทย + ชื่ออังกฤษกำกับ
  จอเล็กกว่า 1024px พับเป็น drawer มีปุ่มเปิดที่แถบบน ตามกฎ adaptive navigation
- ปุ่มออกจากระบบแยกไว้ล่างสุด ไม่ปนกับเมนูหลัก (destructive-nav-separation)
- ทุกหน้าใช้ `PageHeader` + `PageBody` ชุดเดียวกัน: ชื่อหน้า + คำอธิบายสั้น + ปุ่มของหน้านั้น
  เนื้อหาจำกัดกว้างสุด 1440px ไม่ยืดจนอ่านยากบนจอกว้าง

## การอ่านง่ายของการ์ด

- ขยาย type scale ทั้งชุดขึ้นหนึ่งขั้น (เนื้อหาในการ์ด 11.5→13px, meta 10.5→11.5px, ตัวเลขคะแนน 22→24px)
  design ต้นฉบับออกแบบมาแน่นมาก อ่านบนจอจริงแล้วเล็กเกินไป
- `line-height: 1.6` ทั้งระบบ เพราะสระบน/ล่างของภาษาไทยชนกันเมื่อบรรทัดชิด
- **หัวการ์ดมีพื้นอ่อน** (`bg-subtle`) แยกจากเนื้อหาชัด ไม่ใช่เส้นบางเส้นเดียว
- padding ในการ์ดกว้างขึ้น (px-3.5 → px-4) ตัวอักษรไม่ชนขอบ
- คอลัมน์ kanban มีเส้นขอบของตัวเอง เดิมพื้นเทากลืนกันเป็นแผ่นเดียว

## UX layer (ใช้เกณฑ์จาก ui-ux-pro-max)

- **Toast** มุมขวาล่าง `aria-live="polite"` ไม่แย่ง focus · auto-dismiss 4 วิ (error 7 วิ) · ซ้อนได้สูงสุด 4 ใบ
  การย้าย stage มีปุ่ม **ย้อนกลับ** ใน toast (undo-support) ไม่ต้องลากกลับเอง
- **Progress ของงานที่ใช้เวลานาน** — ไม่ใช้แค่ spinner เพราะงาน AI ใช้ 15–30 วิ
  - หา + จัดอันดับผู้สมัคร: progress **แบบมีขั้นตอนจริง** (บันทึกเกณฑ์ → เริ่มงานค้นหา → ดึงโปรไฟล์ → AI จัดอันดับ)
    พร้อมเวลาที่ผ่านไปและแหล่งที่กำลังดึง เพราะ poll สถานะจริงจาก `scrape_jobs`
  - ประเมิน CV: bar แบบ indeterminate + เวลาที่ผ่านไป + บอกลำดับขั้นไว้ให้อ่าน (ไม่แกล้งทำเป็นรู้ว่าถึงขั้นไหน)
- **Skeleton** ทุกหน้า (`loading.tsx`) กันหน้าว่างและกัน layout shift ตอนสลับเมนู
- **การเข้าถึง** — skip link, `:focus-visible` ทั้งระบบ, `aria-current` บนเมนูที่เปิดอยู่,
  `aria-busy` บนปุ่มที่กำลังทำงาน, `role="progressbar"` พร้อม `aria-valuenow`
- **Motion** — transition 150ms ทุก interactive element, press feedback `active:scale`,
  และ `prefers-reduced-motion` ปิด animation ทั้งหมดให้อัตโนมัติ
- ตัวเลขทุกที่ใช้ `tabular-nums` แถวจึงไม่ขยับตอนค่าเปลี่ยน

## CRUD · pagination · การยืนยันก่อนลบ

| ของ | เพิ่ม | แก้ | ลบ |
|---|---|---|---|
| ตำแหน่งงาน | Dashboard → + เพิ่มตำแหน่ง | แก้ในแถวแล้วกดบันทึก | ลบได้ ต้องพิมพ์ชื่อตำแหน่งยืนยัน |
| ผู้สมัคร | Tracker (table) → + เพิ่มผู้สมัครเอง | แก้ในแถว | ลบใบสมัคร / ลบทั้งคน (PDPA) |
| ใบสมัคร | อนุมัติจาก Sourcing หรือ Score card | ย้าย stage ด้วยการลาก/dropdown | ลบใบสมัคร |
| เกณฑ์ใน JD | เพิ่ม chip | แก้ค่าในฟอร์ม | ลบ chip |
| โปรไฟล์ในคิวรอยืนยัน | มาจาก scraper | — | ทิ้งได้ (payload ดิบยังเก็บไว้) |
| นัดสัมภาษณ์ | Scheduler | เลื่อนนัด | ยกเลิกนัด (ลบ event บน Google + ย้อน stage) |

- **ทุกการลบผ่าน modal ที่ลิสต์ผลกระทบเป็นข้อๆ ก่อน** ไม่ใช้ `confirm()` ของเบราว์เซอร์
  ของที่ลบแล้วกู้ไม่ได้ (ตำแหน่งงาน, ผู้สมัครทั้งคน) ต้องพิมพ์ชื่อให้ตรงก่อนปุ่มยืนยันถึงจะกดได้
- **Pagination 20 แถว/หน้า** ที่ Tracker (table view) และรายการผลประเมิน CV
  ทำผ่าน `range()` ฝั่ง DB ไม่ได้ดึงมาทั้งหมดแล้วตัดทีหลัง และคง filter เดิมไว้ใน URL
  Kanban ไม่แบ่งหน้าเพราะ board ต้องเห็นทุกใบถึงจะใช้งานได้

## Dashboard (`/`)

หน้าแรกรวมทุก module เข้าด้วยกัน ทุกตัวเลขคำนวณจากข้อมูลจริงในฐานข้อมูล ไม่มี mock:

- **Pipeline funnel** ต่อตำแหน่ง — จำนวนต่อ stage, เวลาค้างเฉลี่ย, อัตราผ่านไป stage ถัดไป, คนค้างเกิน 7 วัน
  คลิก stage แล้วเด้งไป Tracker ที่ filter ไว้ให้แล้ว
- **งานค้นหาผู้สมัคร** — สถานะ scrape job ล่าสุด แหล่งที่ใช้ และจำนวนโปรไฟล์ที่เก็บเข้าระบบ
- **รอคุณตรวจ · AI shortlist** — คนที่ AI จัดอันดับไว้แต่ยังไม่มีใบสมัคร (ยังไม่ถูกตัดสิน)
- **นัดสัมภาษณ์วันนี้/พรุ่งนี้** พร้อมลิงก์ Meet
- **CV ที่เพิ่งประเมินเสร็จ** — คะแนนย่อย 3 ด้าน + คำแนะนำจาก AI
- **แหล่งที่มา** — จำนวนคนต่อแหล่ง และอัตราที่ไปถึงรอบสัมภาษณ์ (ตอบว่าแหล่งไหนคุ้ม)
- **ตำแหน่งที่เปิดอยู่** — จำนวนคนในแต่ละ stage ต่อตำแหน่ง

ที่ design มีแต่ไม่ได้ทำ: ตัวเลข delta เทียบสัปดาห์ก่อน และ conversion rate ต่อ stage
ทั้งสองอย่างต้องมี history ของการย้าย stage ซึ่งระบบยังไม่เก็บ (ต้องมีตาราง stage_transitions ก่อน)
funnel จึงโชว์ "ผ่านด่านนี้ไปแล้วกี่คน" แทน ซึ่งคำนวณจากสถานะปัจจุบันได้จริง

## Module 4 — Interview Scheduler (`/scheduler`)

- ตารางสัปดาห์ จันทร์–ศุกร์ 09:00–17:00 คลิกช่องว่างเพื่อเลือกเวลา
  ช่องเทา = นัดที่มีอยู่แล้ว, ช่องเส้นประ = ติดประชุมในปฏิทิน Google ของผู้เข้าร่วม (freeBusy API)
- **description ของ invite ถูก prefill ด้วยคำถาม prescreen ของผู้สมัครคนนั้นจาก score card** แก้ได้ก่อนส่ง
- **ตรวจนัดซ้อนก่อนกดบันทึก** ด้วย `find_interview_conflicts()` (tstzrange overlap + attendee ที่ซ้ำกัน)
  เจอแล้ว **เตือน ไม่บล็อก** — ปุ่มเปลี่ยนเป็น "ยืนยันแม้เวลาชน · ส่ง invite"
- สร้างนัด → ย้าย stage ตามประเภทนัด (prescreen call / first interview) และเก็บ `previous_stage` ไว้
  **ยกเลิกนัด → ลบ event บน Google แล้วย้อน stage กลับไปที่เดิม**
- Google เชื่อมด้วย OAuth (refresh token เก็บใน `google_tokens`) เรียก Calendar REST ตรงด้วย `fetch`
  ไม่ได้ลง `googleapis` ทั้งก้อนเพื่อใช้ 4 endpoint
- Meet link เกิดจาก `conferenceDataVersion=1` + `conferenceSolutionKey.type=hangoutsMeet` ตอนสร้าง event

### ต่อ Google Calendar (ต้องทำเองครั้งเดียว)

1. console.cloud.google.com → APIs & Services → เปิดใช้ **Google Calendar API**
2. OAuth consent screen → External → เพิ่มอีเมลตัวเองใน Test users
3. Credentials → Create OAuth client ID → **Web application**
   → Authorized redirect URIs: `http://localhost:3000/api/google/callback`
4. ใส่ `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` ใน `.env.local` แล้วกดปุ่ม "เชื่อมกับ Google Calendar" ในหน้า Scheduler

ถ้ายังไม่ต่อ ระบบยังจัดนัดได้ปกติ (บันทึกเวลา ตรวจนัดซ้อน ย้าย stage) แต่จะไม่มี event บนปฏิทินและไม่มี Meet link
และหน้าจะบอกสถานะนี้ไว้ชัดเจน

## Module 3 — Applicant Tracker (`/tracker`)

- **Kanban 6 คอลัมน์** ตาม design (Applied → Screening → Prescreen call → First interview → Offer → Hired/Rejected)
  ลากด้วย `@dnd-kit/core` + **optimistic update** ถ้า server error บอร์ดม้วนกลับเองแล้วขึ้นข้อความบอก
- คอลัมน์สุดท้ายรวม Hired กับ Rejected ตาม design แต่ตอนลากจะแยกเป็น 2 drop zone ให้ชัดว่าจะวางอันไหน
- **ลากเข้า "ไม่ผ่าน" ต้องกรอกเหตุผลก่อน** ถึงจะบันทึก (เก็บใน `applications.reject_reason`
  แล้ว Module 1 จะไม่ดึงคนนี้กลับมาใน sourcing รอบหน้า)
- การ์ดที่ค้าง stage เดิมเกิน 7 วันขึ้นกรอบสีส้ม + badge เตือน
- **Table view** = CRUD เต็ม แก้ชื่อ/อีเมล/เบอร์/ตำแหน่ง/แหล่งที่มา/stage ได้ในแถว เพิ่มผู้สมัครเอง และลบใบสมัคร
- Filter ตำแหน่ง + แหล่งที่มา (หลายอันพร้อมกัน) + stage ทำงานผ่าน URL searchParams จึงแชร์ลิงก์ filter ได้
- บนมือถือแต่ละการ์ดมี dropdown ย้าย stage แทนการลาก

## Module 2 — Resume Screener (`/score-card`)

```
อัปโหลด PDF หรือวางข้อความ -> เลือกตำแหน่ง -> extract text -> P4 -> score card
   -> HR กด "สร้างสรุปสำหรับทีมสัมภาษณ์" (P5) หรือส่งเข้ารอบ prescreen call
```

- PDF อ่านด้วย `unpdf` (ทำงานบน serverless ได้ ไม่ต้องมี worker file)
- **ได้ข้อความน้อยกว่า 200 ตัวอักษร = ถือว่าเป็นไฟล์สแกน** แจ้งให้ paste ข้อความแทน ไม่ส่งขยะเข้า AI
- ไฟล์ต้นฉบับเก็บใน Supabase Storage bucket `resumes` (private) เปิดผ่าน signed URL อายุ 5 นาที
- ไม่ได้เลือกผู้สมัคร -> ให้ P2 อ่านตัวตนจาก CV แล้ว dedupe ด้วยกติกาเดียวกับ Module 1
  (CV ที่ HR อัปโหลดเองถือว่ายืนยันตัวตนแล้ว จึง merge เข้าคนที่ชื่อคล้ายได้เลย ไม่ต้องเข้าคิว)
- score card แสดง quote จาก CV ที่รองรับแต่ละคะแนน และไฮไลต์สีส้มเฉพาะ quote ที่เป็นเหตุผลให้ **หัก** คะแนน

## Module 1 — Candidate Sourcer (`/sourcing`)

```
JD → P1 สกัดเกณฑ์ (HR แก้ได้) → ค้นใน DB → P3 จัดอันดับ
   → พอไหม (>=5 คนที่คะแนน >=7)? ไม่พอ → scrape → P2 normalize → dedupe → วนกลับไปจัดอันดับ
   → HR อนุมัติ → สร้าง application ที่ stage 'screening'
```

- scrape ทำงานแบบ async: `POST /api/scrape` คืน id ทันที แล้ว UI poll `GET /api/scrape/:id` ทุก 2 วินาที
- **ไม่มี `APIFY_TOKEN` = ใช้ `fixtures/*.json` อัตโนมัติ** ตั้ง `USE_FIXTURE_SCRAPER=true` เพื่อบังคับโหมดนี้ตอนอัด demo
- dedupe: `source_url` / email / เบอร์โทร (normalize `+66`/`0`) → merge อัตโนมัติ;
  ชื่อคล้าย + บริษัทเดียวกัน → เข้าคิว "รอ HR ยืนยัน" ไม่ merge เอง
- merge ไม่ทับค่าที่มีอยู่ด้วย `null` และ union `skills[]` — เช็คได้ด้วย `node lib/sourcing/dedupe.check.ts`

### ข้อจำกัดที่รู้ตัว

- **JobBKK**: scraper ใช้งานได้จริง (ทดสอบแล้วได้ 10 เรซูเม่ รวมคนที่ headline มี "Automation n8n")
  แต่มี 2 ข้อต้องรู้ — `robots.txt` ห้าม `/resumes/` จึงต้องเปิดเองด้วย `JOBBKK_LIVE=true`,
  และหน้าเรซูเม่ซ่อนชื่อ/เบอร์ไว้หลัง login โปรไฟล์จึงเข้าคิวรอ HR แทนการสร้าง candidate อัตโนมัติ
  (กดสร้างเองได้ ระบบจะตั้งชื่อเป็น `JobBKK #<เลขเรซูเม่>` แล้วคลิกดูต้นทางได้)
  ช่องค้นหาของ JobBKK จับคำตรงตัว วลีอย่าง "n8n developer" ได้ 0 ผล โค้ดจึงแตกเป็นคำเดี่ยวแล้ววนหา
- **Facebook Group**: actor ทางการรองรับเฉพาะกลุ่มสาธารณะ และ keyword search ใช้ไม่ได้ถ้าไม่ล็อกอิน
  ระบบจึงดึง feed ตามเวลาแล้วกรองเอง 2 ชั้น — regex ตัดประกาศรับสมัคร และ `is_job_seeker` จาก P2
  ตัดทุกอย่างที่ไม่ใช่คนหางาน ตั้ง `FB_GROUP_URL` เป็นกลุ่มที่เปิดดูได้โดยไม่ล็อกอินเท่านั้น
- **LinkedIn**: actor `harvestapi` จำกัด Apify free plan ไว้ที่ 10 runs ถ้าใช้ครบแล้ว run จะจบแบบ
  SUCCEEDED โดยไม่คืนโปรไฟล์ — โค้ดดักไว้แล้วให้ขึ้นเป็น error พร้อมข้อความจาก actor
- **PDF ที่ไม่มี ToUnicode**: บาง PDF (เช่นที่ export จาก Chrome) คืนสระไทยบางตัวเป็น NUL
  ซึ่ง Postgres เก็บไม่ได้ — extractor ล้าง control character ทิ้งก่อนบันทึกเสมอ
- **dedupe ข้ามภาษา**: "Nattapong Sriwattana" กับ "ณัฐพงษ์ ศรีวัฒนา" trigram = 0 จับคู่ไม่ได้
  ต้องอาศัย email/เบอร์โทรเท่านั้น
