# Recruiting Pipeline Tool — Build Spec

เอกสารนี้เป็น spec สำหรับให้ AI coding agent เริ่มสร้างโปรเจกต์
ตำแหน่งที่ระบบนี้ถูกใช้หาคน: **Senior AI Workflow & Automation Engineer**

---

## 0. Stack

| ส่วน | เลือกใช้ | หมายเหตุ |
|---|---|---|
| Framework | Next.js 15 (App Router) + TypeScript | Server Actions สำหรับ mutation, Route Handlers สำหรับ webhook/cron |
| DB + Auth + Storage | Supabase (Postgres) | Storage เก็บไฟล์ CV, Auth ใช้ email/password พอ |
| AI | Google Gemini (`gemini-2.5-flash`) | ตรวจสอบชื่อ model ล่าสุดก่อนเริ่ม ใช้ structured output ทุก call |
| Scraping | Apify (LinkedIn, Facebook Group) + Cheerio (JobBKK) | |
| Calendar | Google Calendar API + Meet link | OAuth 2.0 service account หรือ user consent |
| UI | Tailwind + shadcn/ui | drag-and-drop ใช้ `@dnd-kit/core` |
| Deploy | Vercel (free tier) | scraping job ต้องระวัง timeout — ดูข้อ 7 |

> **หมายเหตุสำคัญ:** โจทย์ระบุใน Module 2 ว่า *"เรียก Claude API เพื่อประเมินและ return structured output"*
> ถ้าเลือกใช้ Gemini แทน ให้เขียนเหตุผลไว้ใน README อย่างชัดเจน (เช่น cost, free tier, ความคุ้นเคย)
> และแสดงให้เห็นว่า prompt engineering + structured output ทำได้จริง เพราะเกณฑ์วัดคือ
> *"Prompt ดี, output structured และ useful จริง"* ไม่ใช่ชื่อ vendor
> ส่วน **Cowork Log (bonus)** ผูกกับ Claude Cowork โดยตรง — ถ้าไม่ได้ใช้ ก็จะไม่ได้คะแนนส่วนนี้
> ทางที่ดีที่สุดคือใช้ Cowork ช่วยคิด/ออกแบบระหว่างทาง แล้วบันทึก log ไว้ ถึงแม้ production code จะเรียก Gemini

---

## 1. Architecture decisions (ใส่ใน README ได้เลย)

**1.1 `applications` คือ entity หลักของ pipeline ไม่ใช่ `candidates`**
row ใน Applicant Tracker คือใบสมัคร ไม่ใช่คน คนเดียวสมัครได้หลายตำแหน่ง
หรือถูกปฏิเสธจากตำแหน่งหนึ่งแต่เหมาะกับอีกตำแหน่ง
ถ้าเอา `stage` ไปแปะบน `candidates` ระบบจะพังทันทีที่มี 2 ตำแหน่งเปิดพร้อมกัน
และ requirement "filter ตาม position" จะทำไม่ได้

**1.2 DB-first sourcing**
Module 1 ต้อง query `candidates` ที่มีอยู่ก่อนเสมอ แล้วค่อย scrape เมื่อผลไม่พอ
ประหยัด Apify credit, demo เร็ว, และรอบถัดไปที่ JD คล้ายกันได้ผลทันที

**1.3 เก็บ raw payload แยกจาก normalized data**
`raw_profiles.payload` เก็บ JSON ดิบไว้ตลอด ไม่ทับ
เวลาปรับ normalize prompt สามารถ replay ได้โดยไม่ต้อง scrape ซ้ำ
และตรวจสอบย้อนหลังได้ว่าข้อมูลแต่ละ field มาจากไหน

**1.4 `screenings` รวม Module 1 และ Module 2 ไว้ตารางเดียว**
แยกด้วย `kind` (`sourcing_rank` / `cv_screen`) เพราะ output shape เหมือนกัน:
score + reasoning + คำถามที่ควรถามเพิ่ม
ทำให้ Module 4 ดึงคำถามไปใส่ description ของ meeting ได้จากที่เดียว

**1.5 `prompt_version` เก็บทุก screening**
ให้ trace ได้ว่า candidate คนนี้ถูกประเมินด้วย prompt เวอร์ชันไหน
เทียบผลระหว่าง v1 กับ v3 บนคนเดิมได้ — ใช้โชว์ใน demo video และเป็นหลักฐานของ prompt iteration

**1.6 `interviews` ผูกกับ `application` ไม่ใช่ `candidate`**
คนเดียวกันอาจสัมภาษณ์หลายตำแหน่ง ถ้าผูกกับ candidate จะแยกไม่ออกว่านัดไหนของตำแหน่งไหน
และตอนยกเลิกนัดจะ update stage ผิดตำแหน่ง

**1.7 `stage` เก็บเป็น `text` + CHECK constraint ไม่ใช่ Postgres enum**
โจทย์บอกว่าออกแบบ stage เองได้ ถ้าใช้ enum จริง ทุกครั้งที่เพิ่ม stage ต้องทำ migration

---

## 2. Data model

```sql
-- ========== JOBS ==========
create table jobs (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  department   text,
  jd_text      text not null,
  criteria     jsonb,                    -- ผลลัพธ์จาก P1 (AI extract)
  status       text not null default 'open'
               check (status in ('open','closed')),
  created_at   timestamptz not null default now()
);

-- ========== SCRAPE JOBS (async) ==========
create table scrape_jobs (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null references jobs(id) on delete cascade,
  sources        text[] not null,        -- {'linkedin','jobbkk','facebook'}
  status         text not null default 'pending'
                 check (status in ('pending','running','done','failed')),
  profiles_found int  not null default 0,
  error          text,
  started_at     timestamptz,
  finished_at    timestamptz,
  created_at     timestamptz not null default now()
);

-- ========== CANDIDATES (normalized, deduped) ==========
create table candidates (
  id               uuid primary key default gen_random_uuid(),
  full_name        text not null,
  email            text,
  phone            text,
  current_title    text,
  current_company  text,
  years_experience numeric,
  location         text,
  skills           text[],
  summary          text,
  primary_source   text,                 -- 'linkedin' | 'jobbkk' | 'facebook' | 'referral' | 'manual'
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index candidates_email_uniq on candidates (lower(email)) where email is not null;
create index candidates_phone_idx on candidates (phone) where phone is not null;

-- ========== RAW PROFILES (provenance) ==========
create table raw_profiles (
  id            uuid primary key default gen_random_uuid(),
  scrape_job_id uuid references scrape_jobs(id) on delete set null,
  candidate_id  uuid references candidates(id) on delete set null,  -- null จนกว่าจะผ่าน dedupe
  source        text not null,
  source_url    text,
  payload       jsonb not null,
  fetched_at    timestamptz not null default now()
);
create unique index raw_profiles_source_url_uniq
  on raw_profiles (source, source_url) where source_url is not null;

-- ========== APPLICATIONS (หัวใจของ pipeline) ==========
create table applications (
  id           uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references candidates(id) on delete cascade,
  job_id       uuid not null references jobs(id) on delete cascade,
  stage        text not null default 'applied'
               check (stage in ('applied','screening','prescreen_call',
                                'first_interview','offer','hired','rejected')),
  source       text,
  reject_reason text,
  applied_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (candidate_id, job_id)
);
create index applications_stage_idx on applications (job_id, stage);

-- ========== SCREENINGS (AI output ของ module 1 + 2) ==========
create table screenings (
  id             uuid primary key default gen_random_uuid(),
  candidate_id   uuid not null references candidates(id) on delete cascade,
  job_id         uuid not null references jobs(id) on delete cascade,
  resume_id      uuid,                   -- FK เพิ่มทีหลัง (module 2 เท่านั้น)
  kind           text not null check (kind in ('sourcing_rank','cv_screen')),
  overall_score  numeric,                -- 0-10
  scores         jsonb not null,         -- {skills_fit:{score,reasoning}, ...}
  strengths      jsonb,                  -- string[]
  gaps           jsonb,                  -- string[]
  questions      jsonb,                  -- คำถาม prescreen -> ใช้ต่อใน module 4
  model          text not null,
  prompt_version text not null,
  created_at     timestamptz not null default now()
);
create index screenings_lookup_idx on screenings (job_id, candidate_id, kind);

-- ========== RESUMES ==========
create table resumes (
  id             uuid primary key default gen_random_uuid(),
  candidate_id   uuid not null references candidates(id) on delete cascade,
  file_url       text,                   -- Supabase Storage path (null ถ้า paste text)
  extracted_text text not null,
  uploaded_at    timestamptz not null default now()
);
alter table screenings add constraint screenings_resume_fk
  foreign key (resume_id) references resumes(id) on delete set null;

-- ========== INTERVIEWS ==========
create table interviews (
  id               uuid primary key default gen_random_uuid(),
  application_id   uuid not null references applications(id) on delete cascade,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  google_event_id  text,
  meet_url         text,
  agenda           text,                 -- description ที่ generate จาก screenings.questions
  status           text not null default 'scheduled'
                   check (status in ('scheduled','rescheduled','cancelled','completed')),
  created_at       timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index interviews_time_idx on interviews (starts_at, ends_at)
  where status in ('scheduled','rescheduled');

-- ========== INTERVIEW ATTENDEES (จำเป็นสำหรับ conflict detection) ==========
create table interview_attendees (
  interview_id uuid not null references interviews(id) on delete cascade,
  email        text not null,
  role         text not null check (role in ('hr','manager','other')),
  primary key (interview_id, email)
);
```

**RLS:** เปิด RLS ทุกตารางแล้วให้ policy อนุญาต authenticated user ทั้งหมด (ระบบภายในของ HR team)
ไม่ต้องทำ multi-tenant — แต่อย่าปล่อยตาราง public

**Seed data:** สร้าง seed script ที่ใส่ 1 job (Senior AI Workflow & Automation Engineer) + 12 candidates
+ raw_profiles ที่สอดคล้องกัน เพื่อให้ demo ทำงานได้แม้ scraper ล่ม

---

## 3. Module 1 — Candidate Data Scraper

**Flow:**
```
JD input
  → P1: AI สกัด criteria
  → query candidates ใน DB (ตัดคนที่ stage='rejected' ของ job นี้ออก)
  → P3: AI rank + reasoning
  → พอไหม? (>=5 คนที่ score >= 7)
       ไม่พอ → scrape & ingest → วนกลับไป query DB ใหม่
       พอ    → แสดง shortlist ให้ HR
  → HR approve → สร้าง row ใน applications (stage='screening')
```

**Scrape & ingest sub-flow:**
```
sources (LinkedIn/Apify, JobBKK/Cheerio, FB Group/Apify)
  → raw_profiles (เก็บ payload ดิบ)
  → P2: AI normalize เป็น schema เดียวกัน
  → dedupe & merge
  → candidates
```

**Dedupe logic (ทำหลัง normalize เท่านั้น):**
1. `source_url` ตรงกัน → merge อัตโนมัติ
2. `email` (lowercase) หรือ `phone` (normalize เอา `+66`/`0` ให้เป็นรูปแบบเดียว) ตรงกัน → merge อัตโนมัติ
3. ชื่อคล้าย (trigram similarity > 0.85) **และ** `current_company` ตรงกัน → **flag ให้ HR ยืนยัน ห้าม auto-merge**

เวลา merge: ไม่ทับ field ที่มีค่าอยู่แล้วด้วย `null` และ union `skills[]` เข้าด้วยกัน

**Acceptance criteria:**
- [ ] กรอก JD แล้วเห็น criteria ที่ AI สกัดออกมา และแก้ไขได้ก่อน search
- [ ] shortlist แสดง match score + **เหตุผลว่าทำไมเหมาะ** + จุดที่ยังขาด (ข้อนี้อยู่ในโจทย์ตรงๆ)
- [ ] เห็นได้ว่า candidate แต่ละคนมาจากแหล่งไหน คลิกไปดู source ได้
- [ ] ปุ่ม "หาเพิ่ม" trigger scrape job และเห็น progress
- [ ] approve แล้วไปโผล่ใน Applicant Tracker จริง

---

## 4. Module 2 — AI Resume Screener

**ส่วนนี้คือหัวใจของ assignment ตามที่โจทย์ระบุ ให้ลงแรงมากที่สุด**

**Flow:** upload PDF หรือ paste text → เลือก job → extract text → P4 → บันทึก `screenings` (kind=`cv_screen`) → score card

- PDF parsing ใช้ `pdf-parse` หรือ `unpdf` (ทำงานบน Vercel serverless ได้)
- ถ้า extracted text < 200 ตัวอักษร ให้ถือว่าเป็น scanned PDF และแจ้ง user ให้ paste text แทน อย่าส่งขยะเข้า AI

**Score card ต้องมี:**
- 3 คะแนน (0–10): Skills fit, Experience fit, Culture/communication fit — พร้อม reasoning สั้นๆ แต่ละด้าน
- flag จุดแข็ง
- คำถามที่ควรถามเพิ่มใน prescreen call (คำถามที่เจาะจงกับ CV ใบนี้ ไม่ใช่คำถามทั่วไป)
- ปุ่ม "สร้างสรุปสำหรับทีมสัมภาษณ์" (P5) — สำหรับ HR + Manager ของแผนก

**Acceptance criteria:**
- [ ] output เป็น structured JSON เสมอ ไม่ใช่ prose ที่มา parse ทีหลัง
- [ ] reasoning อ้างอิงเนื้อหาใน CV จริง (เช่น "เคยทำ n8n 3 ปีที่บริษัท X") ไม่ใช่ generic
- [ ] คำถาม prescreen เจาะจงกับ gap ที่พบ
- [ ] score card อ่านจบใน 30 วินาที

---

## 5. Module 3 — Applicant Tracker

- CRUD candidates + applications (ชื่อ, email, เบอร์โทร, วันที่สมัคร, แหล่งที่มา)
- Filter: stage, position (job), source
- View: Kanban board (คอลัมน์ = stage) + toggle เป็น list view
- ย้าย stage: drag-and-drop (`@dnd-kit`) + dropdown เป็น fallback บนมือถือ
- **Optimistic update** แล้ว rollback ถ้า server error — HR ลากแล้วต้องรู้สึกทันที
- ทุกครั้งที่ย้าย stage ให้เขียน `updated_at` และถ้าเป็น `rejected` ให้บันทึก `reject_reason`

**Acceptance criteria:**
- [ ] ลากบัตรข้าม column แล้ว persist จริง (refresh แล้วยังอยู่ที่เดิม)
- [ ] filter หลายเงื่อนไขพร้อมกันได้
- [ ] จากบัตรคลิกเข้าไปเห็น screening result ของ Module 2 ได้

---

## 6. Module 4 — Interview Scheduler

- สร้างนัดผ่าน Google Calendar API พร้อม Meet link อัตโนมัติ
- `description` ของ event ต้องแนบคำถามที่ควรถามเพิ่ม ดึงมาจาก `screenings.questions` ของ candidate คนนั้น
- เปลี่ยน / ยกเลิกนัดได้ และ update `applications.stage` อัตโนมัติ
  (สร้างนัด → `first_interview`, ยกเลิก → กลับไป stage ก่อนหน้า)

**Conflict detection:**
```sql
select i.* from interviews i
join interview_attendees a on a.interview_id = i.id
where i.status in ('scheduled','rescheduled')
  and a.email = any($attendee_emails)
  and tstzrange(i.starts_at, i.ends_at) && tstzrange($new_start, $new_end);
```
ถ้าเจอ ให้แจ้งเตือนแต่ยังให้ HR กด "นัดซ้อนก็ได้" ต่อได้ (บาง org ทำจริง) — อย่า hard block

**Acceptance criteria:**
- [ ] Meet link ใช้งานได้จริง
- [ ] description มีคำถามเฉพาะของ candidate คนนั้น
- [ ] นัดซ้อนแล้วขึ้น warning ก่อนบันทึก
- [ ] ยกเลิกนัดแล้ว event ใน Google Calendar หายไปด้วย และ stage อัปเดต

---

## 7. AI layer

ทุก call ใช้ Gemini structured output — set `responseMimeType: "application/json"` + `responseSchema`
อย่า parse JSON จาก markdown fence เอง

รวม prompt ทั้งหมดไว้ที่ `lib/ai/prompts/` เป็นไฟล์แยกต่อ prompt
export `PROMPT_VERSION` ในแต่ละไฟล์ และเขียนลง `screenings.prompt_version` ทุกครั้ง

### P1 — JD → criteria
Input: `jd_text`
Output: `{ role_title, must_have_skills[], nice_to_have_skills[], min_years, max_years, seniority, locations[], search_keywords[], red_flags[] }`
`search_keywords` ใช้สร้าง query ของแต่ละ source — ให้ AI คืนคำที่คนไทยใช้จริงในประกาศงานด้วย ไม่ใช่แค่ศัพท์อังกฤษ

### P2 — raw profile → normalized candidate
Input: `raw_profiles.payload` + `source`
Output: schema ตรงกับ `candidates`
กติกา: **ห้ามเดา** field ที่ไม่มีในต้นฉบับให้คืน `null` — ผิดพลาดตรงนี้จะเสียความน่าเชื่อถือทั้งระบบ
`years_experience` ให้คำนวณจากช่วงเวลาที่ระบุ ถ้าคำนวณไม่ได้คืน null

### P3 — sourcing rank
Input: `jobs.criteria` + candidate summary (ส่งเป็น batch 10 คนต่อ call เพื่อความเร็ว)
Output ต่อคน: `{ candidate_id, match_score (0-10), why_fit[] (2-3 ข้อ อ้างอิงข้อมูลจริง), gaps[], confidence }`
`confidence` ต่ำเมื่อข้อมูล candidate ไม่ครบ — เอาไปแสดงใน UI ให้ HR รู้ว่าคะแนนนี้เชื่อได้แค่ไหน

### P4 — CV screening (สำคัญที่สุด)
Input: `resumes.extracted_text` + `jobs.jd_text` + `jobs.criteria`
Output:
```json
{
  "skills_fit":      { "score": 0, "reasoning": "" },
  "experience_fit":  { "score": 0, "reasoning": "" },
  "culture_fit":     { "score": 0, "reasoning": "" },
  "overall_score": 0,
  "strengths": [""],
  "gaps": [""],
  "prescreen_questions": [
    { "question": "", "why_ask": "", "targets_gap": "" }
  ],
  "recommendation": "advance | hold | reject"
}
```
กติกาใน system instruction:
- reasoning ทุกข้อ **ต้องอ้างอิงข้อความจาก CV** ถ้าอ้างไม่ได้ให้ลดคะแนนและบอกว่าข้อมูลไม่พอ
- `culture_fit` ประเมินจาก **การสื่อสารใน CV** เท่านั้น (ความชัดเจน โครงสร้าง การอธิบายผลงาน) — ห้ามอนุมานจากชื่อ เพศ อายุ สัญชาติ มหาวิทยาลัย
- `prescreen_questions` ต้องผูกกับ gap ที่ระบุ ห้ามเป็นคำถามทั่วไป ("เล่าเรื่องตัวเองหน่อย" = ไม่ผ่าน)

### P5 — interview brief
Input: screening ล่าสุด + ข้อมูล candidate + job
Output: สรุปสำหรับ HR + Manager: ภาพรวม 3 บรรทัด, จุดที่ต้องเจาะ, คำถามแบ่งตามคนถาม (HR ถามอะไร / Manager ถามอะไร)

**Prompt iteration:** เก็บทุกเวอร์ชันไว้ใน git และบันทึกใน `COWORK_LOG.md` ว่า v1 ให้ output แย่ยังไง
แก้อะไร แล้ว v2 ดีขึ้นตรงไหน — ส่วนนี้มีน้ำหนักในการประเมิน

---

## 8. Async scraping (จุดที่พังบ่อยที่สุด)

Apify run ใช้เวลาเป็นนาที ยิงเป็น request-response ตรงๆ ไม่รอด (Vercel serverless timeout 10-60s)

**แนวทาง:**
1. `POST /api/scrape` → สร้าง row ใน `scrape_jobs` (status=`pending`) → คืน `id` ทันที
2. Trigger งานจริงด้วย Apify webhook หรือ Supabase Edge Function (timeout ยาวกว่า)
3. UI poll `GET /api/scrape/:id` ทุก 3 วินาที หรือใช้ Supabase Realtime subscribe ตาราง `scrape_jobs`
4. เสร็จแล้ว update status + `profiles_found`

**เตรียม fallback ไว้เสมอ:** environment variable `USE_FIXTURE_SCRAPER=true`
ให้ scraper อ่านจาก `fixtures/*.json` แทนการยิง Apify จริง
ตอนอัด demo video ใช้โหมดนี้ — scraper พังกลางไลฟ์คือความเสี่ยงที่ไม่คุ้ม

---

## 9. Build order

1. Supabase schema + seed data + RLS
2. Module 3 (Applicant Tracker) — ทำก่อนเพราะเป็น UI ปลายทางที่ module อื่นวิ่งเข้ามา และเห็นผลเร็ว
3. Module 2 (Resume Screener) — ส่วนที่มีน้ำหนักสูงสุด ทำตอนที่ยังมีเวลาเหลือเยอะ
4. Module 1 (Sourcer) — DB query + ranking ก่อน แล้วค่อยต่อ scraper จริงทีหลัง
5. Module 4 (Scheduler) — Google OAuth ใช้เวลา setup นานกว่าที่คิด เผื่อเวลาไว้
6. README + demo video + deploy

**Commit เป็นก้อนย่อยตลอด** — โจทย์ระบุว่าต้องมี commit history ที่อ่านได้ ไม่ใช่ commit เดียว

---

## 10. Deliverables checklist

| ส่วน | สถานะ |
|---|---|
| GitHub repo + commit history ที่อ่านได้ | บังคับ |
| README.md — setup + architecture decisions (ดูข้อ 1) | บังคับ |
| Demo video ~3 นาที ครบทุก module | บังคับ |
| COWORK_LOG.md — prompt + output + สิ่งที่แก้ | bonus |
| Live URL บน Vercel | bonus |

**เกณฑ์การประเมิน:** Feature Completeness 30% · Code Quality & Architecture 30% · UX & Usability 25% · AI Integration 15%

UX 25% เยอะกว่าที่คิด — ให้เวลากับ empty state, loading state, error message ภาษาคน
และ flow ที่ HR ทำงานได้โดยไม่ต้องอ่านคู่มือ
