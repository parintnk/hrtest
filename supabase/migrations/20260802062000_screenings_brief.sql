-- P5 (สรุปสำหรับทีมสัมภาษณ์) ผูกกับผลประเมินใบเดียวกัน ไม่ต้องแยกตาราง
alter table screenings add column brief jsonb;
comment on column screenings.brief is 'ผลจาก P5 — brief สำหรับ HR + hiring manager';
