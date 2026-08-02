-- ประเภทนัดกำหนด stage ที่จะย้ายไป และ stage เดิมเก็บไว้เพื่อ "ยกเลิกแล้วย้อนกลับ"
alter table interviews
  add column kind text not null default 'first_interview'
    check (kind in ('prescreen_call','first_interview')),
  add column previous_stage text;

comment on column interviews.previous_stage is 'stage ก่อนนัด — ใช้ย้อนกลับเมื่อยกเลิกนัด';

-- token ของ Google Calendar (ทีม HR ใช้ปฏิทินร่วมกันบัญชีเดียว)
create table google_tokens (
  id            text primary key default 'default',
  refresh_token text not null,
  calendar_id   text not null default 'primary',
  account_email text,
  connected_at  timestamptz not null default now()
);

alter table google_tokens enable row level security;
create policy hr_all on google_tokens for all to authenticated using (true) with check (true);
