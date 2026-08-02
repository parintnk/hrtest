-- ระบบภายในของ HR team: authenticated เข้าถึงได้ทุกตาราง, anon เข้าไม่ได้
-- ponytail: policy เดียวต่อตาราง วนสร้างด้วย DO block, แยก per-role เมื่อมี role จริง
do $$
declare t text;
begin
  foreach t in array array['jobs','scrape_jobs','candidates','raw_profiles','applications',
                           'screenings','resumes','interviews','interview_attendees']
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy hr_all on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;
