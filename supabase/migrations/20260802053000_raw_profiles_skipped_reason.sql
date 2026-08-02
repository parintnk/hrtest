-- feed ของกลุ่ม Facebook มีทุกอย่างปนกัน ไม่ได้มีแต่คนหางาน
-- ต้องบันทึกไว้ว่าข้ามแถวไหนเพราะอะไร ไม่งั้นมันจะไปโผล่ในคิว "รอ HR ยืนยัน" รกเปล่าๆ
alter table raw_profiles add column skipped_reason text;
comment on column raw_profiles.skipped_reason is 'ไม่ใช่ผู้สมัคร เช่นโพสต์ขายของ/ประกาศรับสมัคร — ข้ามไปไม่ต้องสร้าง candidate';
