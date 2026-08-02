-- Recruiting pipeline schema (docs/BUILD_SPEC.md ข้อ 2)
create extension if not exists pg_trgm with schema extensions;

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
-- dedupe rule 3: ชื่อคล้าย (trigram) + current_company ตรงกัน
create index candidates_name_trgm_idx on candidates using gin (full_name extensions.gin_trgm_ops);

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
-- ไม่ใช้ partial index เพราะ ON CONFLICT ผ่าน PostgREST อ้าง predicate ไม่ได้
-- (NULL ถือเป็นคนละค่าอยู่แล้ว ผลลัพธ์จึงเหมือน partial index เดิม)
create unique index raw_profiles_source_url_uniq on raw_profiles (source, source_url);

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
create index interview_attendees_email_idx on interview_attendees (email);
