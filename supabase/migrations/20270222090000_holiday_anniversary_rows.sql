-- 기념일 첫 줄 넣기(2026-12-29 사용자 결정 “일정에 어버이날 등은 왜 없지”).
-- Edge Function fetch-holidays가 주마다 특일 API에서 받아 오지만, 그 전에도 보이도록 2026·2027년 것을 넣어 둔다.
-- source는 api(다음 동기화가 이 줄을 책임진다). 같은 날에 공휴일이 이미 있으면 그대로 둔다.
insert into public.holiday (date, name, kind, source) values
  ('2026-05-08', '어버이날', 'anniversary', 'api'),
  ('2026-05-15', '스승의 날', 'anniversary', 'api'),
  ('2026-05-18', '성년의 날', 'anniversary', 'api'),
  ('2026-05-21', '부부의 날', 'anniversary', 'api'),
  ('2027-05-08', '어버이날', 'anniversary', 'api'),
  ('2027-05-15', '스승의 날', 'anniversary', 'api'),
  ('2027-05-17', '성년의 날', 'anniversary', 'api'),
  ('2027-05-21', '부부의 날', 'anniversary', 'api')
on conflict (date) do nothing;
