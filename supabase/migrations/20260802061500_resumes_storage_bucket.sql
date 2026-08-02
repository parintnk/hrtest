-- ที่เก็บไฟล์ CV ต้นฉบับ — private เพราะเป็นข้อมูลส่วนบุคคล เข้าถึงผ่าน signed URL เท่านั้น
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "hr read resumes" on storage.objects
  for select to authenticated using (bucket_id = 'resumes');
create policy "hr upload resumes" on storage.objects
  for insert to authenticated with check (bucket_id = 'resumes');
create policy "hr delete resumes" on storage.objects
  for delete to authenticated using (bucket_id = 'resumes');
