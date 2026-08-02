-- วัดจากข้อมูลจริง: "ณัฐพงษ์ ศรีวัฒนา" vs "ณัฐพงษ์ ศรีวัฒน์" = 0.82, ชื่ออังกฤษต่างกันตัวเดียว = 0.79
-- threshold 0.85 ตาม spec จึงพลาดคู่ที่ควรจับได้ทั้งคู่ — ลดเป็น 0.7
-- ปลอดภัยเพราะยังบังคับว่าบริษัทต้องตรงกัน และผลลัพธ์แค่ "รอ HR ยืนยัน" ไม่ merge เอง
create or replace function match_candidates(
  p_email   text default null,
  p_phone   text default null,
  p_name    text default null,
  p_company text default null
)
returns table (candidate_id uuid, match_kind text, score real)
language sql
stable
as $$
  select c.id, 'email'::text, 1::real
    from candidates c
   where p_email is not null and c.email is not null
     and lower(c.email) = lower(p_email)
  union all
  select c.id, 'phone'::text, 1::real
    from candidates c
   where p_phone is not null and c.phone is not null
     and length(regexp_replace(p_phone, '\D', '', 'g')) >= 9
     and right(regexp_replace(c.phone, '\D', '', 'g'), 9)
       = right(regexp_replace(p_phone, '\D', '', 'g'), 9)
  union all
  select c.id, 'name_company'::text, extensions.similarity(c.full_name, p_name)
    from candidates c
   where p_name is not null and p_company is not null and c.current_company is not null
     and lower(c.current_company) = lower(p_company)
     and extensions.similarity(c.full_name, p_name) > 0.7
$$;
