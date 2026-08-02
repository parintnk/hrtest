-- Seed: 1 job + 12 candidates + raw_profiles ที่สอดคล้องกัน + applications
-- ให้ demo ทำงานได้แม้ scraper ล่ม (docs/BUILD_SPEC.md ข้อ 2)
-- รันครั้งเดียวบน DB เปล่า: psql "$DATABASE_URL" -f supabase/seed.sql

-- ========== JOB ==========
-- criteria = null โดยตั้งใจ: P1 (JD -> criteria) คือสิ่งที่ demo ใน Module 1
insert into jobs (title, department, jd_text) values (
  'Senior AI Workflow & Automation Engineer',
  'Engineering',
  $jd$Senior AI Workflow & Automation Engineer (Bangkok / Hybrid)

เรากำลังหาคนที่ออกแบบและสร้าง automation workflow ที่มี AI เป็นส่วนหนึ่งของระบบจริง
ไม่ใช่แค่ prototype — งานนี้ดูแล workflow ที่ทีม operation ใช้ทุกวัน

Responsibilities
- ออกแบบ + สร้าง automation workflow ด้วย n8n / Make / Zapier และเขียน custom node เมื่อ tool สำเร็จรูปไม่พอ
- ต่อ LLM API (Claude, Gemini, OpenAI) เข้ากับ workflow พร้อม structured output และ error handling
- สร้าง RAG pipeline สำหรับเอกสารภายใน (vector DB, chunking, evaluation)
- เขียน integration กับระบบภายใน (REST/GraphQL, webhook, queue) ด้วย Python หรือ TypeScript
- วาง monitoring/alert ให้ workflow ที่ fail ไม่เงียบหาย

Requirements
- ประสบการณ์ 5 ปีขึ้นไปด้าน backend / automation / data engineering
- ใช้ n8n, Make หรือ Zapier ในงาน production จริง (ไม่ใช่แค่ลองเล่น)
- เขียน Python หรือ TypeScript ได้ในระดับ production
- เคยต่อ LLM API และเข้าใจ prompt engineering, structured output, token cost
- ทำงานกับ Postgres / SQL ได้
- สื่อสารภาษาไทยและอังกฤษได้ (ทีมมีทั้งไทยและต่างชาติ)

Nice to have
- Docker, CI/CD, cloud (GCP/AWS)
- ประสบการณ์ vector database (pgvector, Qdrant, Pinecone)
- เคย build internal tool ให้ทีม non-technical ใช้เอง
- ประสบการณ์ scraping / data pipeline

Red flags
- เคยใช้แต่ RPA GUI-based (UiPath/Power Automate) โดยไม่เคยเขียนโค้ด integration เอง
- ทำแต่ POC ไม่เคยดูแลระบบที่มีคนใช้จริง$jd$
);

-- ========== CANDIDATES ==========
insert into candidates
  (full_name, email, phone, current_title, current_company, years_experience, location, skills, summary, primary_source)
values
  ('ณัฐพงษ์ ศรีวัฒนา', 'nattapong.sri@gmail.com', '0812345678',
   'Automation Engineer', 'SCB TechX', 6.5, 'Bangkok',
   '{n8n,Make,Python,LangChain,RAG,PostgreSQL,Docker,"REST API"}',
   'สร้าง internal automation ให้ทีม ops ของธนาคาร ดูแล n8n self-hosted 40+ workflow ต่อ Claude API ทำ document extraction',
   'linkedin'),

  ('พิมพ์ชนก ธนวัฒน์', 'pimchanok.t@outlook.com', '+66898765432',
   'Senior Backend Engineer', 'LINE MAN Wongnai', 7, 'Bangkok',
   '{Python,FastAPI,Airflow,TypeScript,"OpenAI API",PostgreSQL,Kubernetes}',
   'Backend engineer สาย data-heavy ดูแล pipeline ที่ประมวลผลออร์เดอร์วันละหลายแสนรายการ เริ่มต่อ LLM สำหรับ merchant support',
   'linkedin'),

  ('Sarawut Chaiyaporn', 'sarawut.ch@gmail.com', '0865551234',
   'AI Engineer', 'Ascend Money', 5, 'Bangkok',
   '{LangChain,LlamaIndex,Qdrant,Python,GCP,"Prompt Engineering",RAG}',
   'ทำ RAG chatbot ให้ทีม customer support ของ TrueMoney ประเมิน retrieval quality ด้วย eval set ที่สร้างเอง',
   'linkedin'),

  ('กิตติพงศ์ เรืองโรจน์', 'kittipong.r@bbl.co.th', '0819998877',
   'RPA Developer', 'Bangkok Bank', 8, 'Bangkok',
   '{UiPath,"Power Automate",VBA,"SQL Server",Excel}',
   'ดูแล RPA bot 60+ ตัวในสายงาน back office ประสบการณ์ยาวแต่ยังไม่เคยต่อ LLM API',
   'jobbkk'),

  ('อชิรา วงศ์สิริ', 'achara.w@agoda.com', '0877776543',
   'Data Engineer', 'Agoda', 6, 'Bangkok',
   '{Airflow,dbt,Python,Kafka,Snowflake,SQL,Docker}',
   'สร้าง data pipeline ระดับ production ที่ Agoda ถนัด orchestration และ data quality test',
   'linkedin'),

  ('ธนกร พรหมมา', null, '0923334455',
   'Full-stack Developer (Freelance)', 'Freelance', 4, 'Chiang Mai',
   '{Next.js,TypeScript,Supabase,Zapier,Make,Tailwind}',
   'ฟรีแลนซ์ รับสร้าง internal tool + automation ให้ SME โพสต์หางานประจำในกลุ่ม Facebook',
   'facebook'),

  ('วิชุดา มีทรัพย์', 'wichuda.m@gmail.com', '0864442211',
   'Solutions Engineer', 'Ambit Technology', 5.5, 'Bangkok',
   '{Zapier,Make,n8n,JavaScript,"REST API",Webhook,Airtable}',
   'ทำ automation ให้ลูกค้าองค์กร ต่อระบบ CRM/ERP เข้ากับ workflow tool เป็นคนคุยกับลูกค้าเองด้วย',
   'jobbkk'),

  ('พีรพัฒน์ อินใจ', 'peerapat.injai@gmail.com', '0801112233',
   'Machine Learning Engineer', 'SCG', 9, 'Bangkok',
   '{PyTorch,MLOps,Kubeflow,Python,MLflow,Airflow,GCP}',
   'ML engineer สาย classical ML + deep learning ดูแล model serving ในโรงงาน ยังไม่มีงาน workflow automation ตรงๆ',
   'linkedin'),

  ('สมชาย จินดาวงศ์', 'somchai.jin@cpall.co.th', '0891234567',
   'IT Support Lead', 'CP All', 10, 'Nonthaburi',
   '{"Excel VBA","Power Automate",ITIL,"Active Directory",SQL}',
   'หัวหน้าทีม IT support ประสบการณ์สูงด้าน operation แต่พื้นฐาน software engineering จำกัด',
   'jobbkk'),

  ('ณภัทร บุญมี', 'napat.boonmee@gmail.com', '0813339999',
   'Automation Consultant', 'Accenture Thailand', 6, 'Bangkok',
   '{n8n,Make,Python,"Claude API","Gemini API","Prompt Engineering",PostgreSQL,Docker}',
   'ที่ปรึกษาด้าน intelligent automation ส่งมอบ workflow ที่มี LLM อยู่ใน loop ให้ลูกค้า enterprise 4 ราย เพื่อนร่วมงานเก่าแนะนำมา',
   'referral'),

  ('ชลิศา รัตนกุล', 'chalisa.rat@gmail.com', '0952223344',
   'Product Engineer', 'Omise', null, 'Bangkok',
   '{TypeScript,Node.js,"OpenAI API",Retool,React,PostgreSQL}',
   'สร้าง internal tool ให้ทีม risk ใช้ ต่อ OpenAI API ทำ transaction review assistant โพสต์ในกลุ่ม Facebook ว่ากำลังหางานใหม่',
   'facebook'),

  ('อนุชา เทพสุวรรณ', 'anucha.tep@trued.co.th', '0866667777',
   'Integration Engineer', 'True Digital', 7, 'Bangkok',
   '{MuleSoft,"REST API",Python,n8n,Kafka,OAuth,PostgreSQL}',
   'ดูแล integration layer ระหว่างระบบภายในองค์กรใหญ่ เริ่มย้าย workflow บางส่วนมาใช้ n8n เมื่อปีที่แล้ว',
   'manual');

-- ========== RAW PROFILES (provenance ตรงกับ candidates ข้างบน) ==========
insert into raw_profiles (candidate_id, source, source_url, payload)
select c.id, v.source, v.source_url, v.payload::jsonb
from (values
  ('ณัฐพงษ์ ศรีวัฒนา', 'linkedin', 'https://www.linkedin.com/in/nattapong-sriwattana',
   '{"fullName":"Nattapong Sriwattana","headline":"Automation Engineer at SCB TechX | n8n, LLM workflows","location":"Bangkok, Thailand","companyName":"SCB TechX","connectionsCount":842,"positions":[{"title":"Automation Engineer","companyName":"SCB TechX","startDate":"2022-03","endDate":null},{"title":"Backend Developer","companyName":"Ookbee","startDate":"2019-08","endDate":"2022-02"}],"skills":["n8n","Make","Python","LangChain","Docker","PostgreSQL"],"about":"ดูแล n8n self-hosted 40+ workflow ต่อ Claude API ทำ document extraction ให้ทีม ops"}'),
  ('พิมพ์ชนก ธนวัฒน์', 'linkedin', 'https://www.linkedin.com/in/pimchanok-thanawat',
   '{"fullName":"Pimchanok Thanawat","headline":"Senior Backend Engineer @ LINE MAN Wongnai","location":"Bangkok, Thailand","companyName":"LINE MAN Wongnai","connectionsCount":1200,"positions":[{"title":"Senior Backend Engineer","companyName":"LINE MAN Wongnai","startDate":"2021-01","endDate":null},{"title":"Backend Engineer","companyName":"Sea (Garena)","startDate":"2017-06","endDate":"2020-12"}],"skills":["Python","FastAPI","Airflow","Kubernetes","TypeScript"],"about":"Data-heavy backend, order pipeline หลายแสนรายการต่อวัน"}'),
  ('Sarawut Chaiyaporn', 'linkedin', 'https://www.linkedin.com/in/sarawut-chaiyaporn',
   '{"fullName":"Sarawut Chaiyaporn","headline":"AI Engineer | RAG, LLM applications","location":"Bangkok, Thailand","companyName":"Ascend Money","connectionsCount":530,"positions":[{"title":"AI Engineer","companyName":"Ascend Money","startDate":"2023-02","endDate":null},{"title":"Data Scientist","companyName":"Kasikorn Business-Technology Group","startDate":"2020-05","endDate":"2023-01"}],"skills":["LangChain","LlamaIndex","Qdrant","Python","GCP"],"about":"RAG chatbot for customer support, built own eval set"}'),
  ('อชิรา วงศ์สิริ', 'linkedin', 'https://www.linkedin.com/in/achara-wongsiri',
   '{"fullName":"Achara Wongsiri","headline":"Data Engineer at Agoda","location":"Bangkok, Thailand","companyName":"Agoda","connectionsCount":690,"positions":[{"title":"Data Engineer","companyName":"Agoda","startDate":"2021-09","endDate":null},{"title":"Analytics Engineer","companyName":"Central Retail","startDate":"2019-01","endDate":"2021-08"}],"skills":["Airflow","dbt","Kafka","Snowflake","Python"],"about":"Production data pipeline, orchestration, data quality"}'),
  ('พีรพัฒน์ อินใจ', 'linkedin', 'https://www.linkedin.com/in/peerapat-injai',
   '{"fullName":"Peerapat Injai","headline":"Machine Learning Engineer at SCG","location":"Bangkok, Thailand","companyName":"SCG","connectionsCount":410,"positions":[{"title":"Machine Learning Engineer","companyName":"SCG","startDate":"2018-04","endDate":null},{"title":"Research Assistant","companyName":"Chulalongkorn University","startDate":"2016-06","endDate":"2018-03"}],"skills":["PyTorch","MLflow","Kubeflow","Airflow","Python"],"about":"Model serving in manufacturing plants"}'),
  ('กิตติพงศ์ เรืองโรจน์', 'jobbkk', 'https://www.jobbkk.com/resume/kittipong-r-982341',
   '{"name":"กิตติพงศ์ เรืองโรจน์","position":"RPA Developer","company":"ธนาคารกรุงเทพ","experience_years":"8 ปี","education":"ปริญญาตรี วิทยาการคอมพิวเตอร์ ม.เกษตรศาสตร์","skills_text":"UiPath, Power Automate, VBA, SQL Server, Excel Macro","expected_salary":"85,000","location":"กรุงเทพมหานคร","updated":"2026-07-21"}'),
  ('วิชุดา มีทรัพย์', 'jobbkk', 'https://www.jobbkk.com/resume/wichuda-m-771902',
   '{"name":"วิชุดา มีทรัพย์","position":"Solutions Engineer","company":"Ambit Technology","experience_years":"5 ปี 6 เดือน","education":"ปริญญาตรี เทคโนโลยีสารสนเทศ ม.เทคโนโลยีพระจอมเกล้าธนบุรี","skills_text":"Zapier, Make.com, n8n, JavaScript, REST API, Webhook, Airtable","expected_salary":"95,000","location":"กรุงเทพมหานคร","updated":"2026-07-28"}'),
  ('สมชาย จินดาวงศ์', 'jobbkk', 'https://www.jobbkk.com/resume/somchai-j-334517',
   '{"name":"สมชาย จินดาวงศ์","position":"IT Support Lead","company":"ซีพี ออลล์","experience_years":"10 ปี","education":"ปริญญาตรี บริหารธุรกิจ (คอมพิวเตอร์ธุรกิจ) ม.รามคำแหง","skills_text":"Excel VBA, Power Automate, ITIL, Active Directory, SQL เบื้องต้น","expected_salary":"70,000","location":"นนทบุรี","updated":"2026-06-30"}'),
  ('ธนกร พรหมมา', 'facebook', 'https://www.facebook.com/groups/thaiprogrammer/posts/8871234509',
   '{"groupName":"Thai Programmer","postUrl":"https://www.facebook.com/groups/thaiprogrammer/posts/8871234509","authorName":"Thanakorn Phromma","postedAt":"2026-07-19T04:12:00Z","text":"สวัสดีครับ ผมฟรีแลนซ์ full-stack อยู่เชียงใหม่ ทำ Next.js + Supabase มา 4 ปี รับงาน automation ด้วยครับ ใช้ Zapier/Make ต่อระบบให้ SME หลายเจ้า กำลังมองหางานประจำ remote หรือ hybrid ครับ ติดต่อ 092-333-4455","commentsCount":14}'),
  ('ชลิศา รัตนกุล', 'facebook', 'https://www.facebook.com/groups/thaiprogrammer/posts/8873390122',
   '{"groupName":"Thai Programmer","postUrl":"https://www.facebook.com/groups/thaiprogrammer/posts/8873390122","authorName":"Chalisa Ratanakul","postedAt":"2026-07-25T13:40:00Z","text":"กำลังหางานใหม่ค่ะ ตอนนี้เป็น product engineer ที่ Omise ทำ internal tool ให้ทีม risk ต่อ OpenAI API ทำ transaction review assistant สนใจงานสาย AI product ค่ะ chalisa.rat@gmail.com","commentsCount":6}')
) v(full_name, source, source_url, payload)
join candidates c on c.full_name = v.full_name;

-- โปรไฟล์ที่ยังไม่ผ่าน dedupe: ชื่อคล้าย + บริษัทเดียวกับ 'ณัฐพงษ์ ศรีวัฒนา'
-- candidate_id = null -> รอ HR ยืนยัน (dedupe rule 3)
insert into raw_profiles (candidate_id, source, source_url, payload) values
  (null, 'jobbkk', 'https://www.jobbkk.com/resume/nattapong-s-556120',
   '{"name":"ณัฐพงษ์ ศรีวัฒน์","position":"Automation Engineer","company":"SCB TechX","experience_years":"6 ปี","education":"ปริญญาตรี วิศวกรรมคอมพิวเตอร์ ม.ขอนแก่น","skills_text":"n8n, Python, Docker, PostgreSQL, LangChain","expected_salary":"120,000","location":"กรุงเทพมหานคร","updated":"2026-07-30"}'::jsonb);

-- ========== APPLICATIONS ==========
-- 7 ใบสมัครกระจายตาม stage ให้ Kanban มีของ, เหลือ 5 คนไว้ให้ Module 1 sourcing
insert into applications (candidate_id, job_id, stage, source, reject_reason, applied_at, updated_at)
select c.id, j.id, v.stage, v.source, v.reject_reason,
       now() - (v.days_ago || ' days')::interval,
       now() - (v.updated_days_ago || ' days')::interval
from (values
  ('ณัฐพงษ์ ศรีวัฒนา',   'first_interview', 'linkedin', null,                                       14, 2),
  ('ณภัทร บุญมี',        'prescreen_call',  'referral', null,                                       10, 3),
  ('Sarawut Chaiyaporn', 'screening',       'linkedin', null,                                        6, 1),
  ('วิชุดา มีทรัพย์',     'screening',       'jobbkk',   null,                                        5, 1),
  ('อนุชา เทพสุวรรณ',    'applied',         'manual',   null,                                        2, 2),
  ('ชลิศา รัตนกุล',       'applied',         'facebook', null,                                        1, 1),
  ('สมชาย จินดาวงศ์',    'rejected',        'jobbkk',   'ประสบการณ์เป็น IT operation ไม่มีงานเขียนโค้ด integration', 12, 8)
) v(full_name, stage, source, reject_reason, days_ago, updated_days_ago)
join candidates c on c.full_name = v.full_name
cross join (select id from jobs where title = 'Senior AI Workflow & Automation Engineer') j;
