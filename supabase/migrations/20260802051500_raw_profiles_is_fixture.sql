-- แยกให้ชัดว่าโปรไฟล์ไหนมาจาก fixture/seed ไม่ใช่ของจริง
-- ต้องเก็บที่ระดับแถว เพราะโหมด scraper เปลี่ยนได้ แต่ข้อมูลเก่ายังปลอมอยู่เหมือนเดิม
alter table raw_profiles add column is_fixture boolean not null default false;
update raw_profiles set is_fixture = true;   -- ทุกแถวที่มีตอนนี้มาจาก seed หรือ fixture
comment on column raw_profiles.is_fixture is 'true = มาจาก fixtures/seed, source_url เปิดไม่ได้';
