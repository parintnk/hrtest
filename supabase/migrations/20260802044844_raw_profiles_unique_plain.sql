-- partial unique index ใช้กับ ON CONFLICT ผ่าน PostgREST ไม่ได้
-- unique ธรรมดาให้ผลเหมือนกัน เพราะ NULL ถือเป็นคนละค่าอยู่แล้ว (NULLS DISTINCT เป็น default)
drop index raw_profiles_source_url_uniq;
create unique index raw_profiles_source_url_uniq on raw_profiles (source, source_url);
