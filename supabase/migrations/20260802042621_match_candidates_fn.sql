-- dedupe: หา candidate ที่น่าจะเป็นคนเดียวกัน (BUILD_SPEC ข้อ 3)
-- email/phone = auto-merge ได้, name_company = ต้องให้ HR ยืนยัน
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
     and extensions.similarity(c.full_name, p_name) > 0.85
$$;
