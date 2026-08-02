-- ตรวจนัดซ้อนตาม BUILD_SPEC ข้อ 6 — ใช้ tstzrange overlap กับ attendee ที่ซ้ำกัน
create or replace function find_interview_conflicts(
  p_emails  text[],
  p_start   timestamptz,
  p_end     timestamptz,
  p_exclude uuid default null
)
returns table (
  interview_id uuid,
  email        text,
  starts_at    timestamptz,
  ends_at      timestamptz,
  agenda       text,
  candidate    text
)
language sql
stable
as $$
  select i.id, a.email, i.starts_at, i.ends_at, i.agenda, c.full_name
    from interviews i
    join interview_attendees a on a.interview_id = i.id
    join applications app on app.id = i.application_id
    join candidates c on c.id = app.candidate_id
   where i.status in ('scheduled','rescheduled')
     and (p_exclude is null or i.id <> p_exclude)
     and a.email = any(p_emails)
     and tstzrange(i.starts_at, i.ends_at) && tstzrange(p_start, p_end)
$$;
