-- คิวรอ HR ยืนยัน: เก็บผล normalize ไว้ข้างๆ payload ดิบ (ไม่ทับของเดิม)
alter table raw_profiles
  add column normalized jsonb,
  add column suggested_candidate_id uuid references candidates(id) on delete set null;

comment on column raw_profiles.normalized is 'ผลจาก P2 เก็บไว้ตอนที่ dedupe ตัดสินเองไม่ได้';
comment on column raw_profiles.suggested_candidate_id is 'candidate ที่ชื่อคล้ายและบริษัทตรงกัน รอ HR ยืนยันว่าเป็นคนเดียวกันไหม';
