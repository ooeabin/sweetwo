-- pgTAP: 월급 계획 저장(O-50, W-01)과 첫 체크리스트(O-60 직후). 찬우(시작한 사람), 예빈(합류한 사람)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'other@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao'),
  ('kakao-o', '33333333-3333-3333-3333-333333333333', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
-- v2.2 D1 첫 사이클 소급 없음(20261201090000): 이 테스트는 이번 사이클 목록이 필요해 월급 계획 시작일 제한을 풂
create function pg_temp.no_backdate() returns void language sql security definer as $$
  update public.salary_split set checklist_from = null;
$$;

-- 찬우: 각자, 실수령 350만, 월급날 25일, 목표 비상금·내 집 마련
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
update public.app_user set monthly_income = 3500000, payday = 25 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority)
  select space_id, 'emergency', '비상금', 'once', 0 from public.app_user where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount)
  select space_id, 'home', '내 집 마련', 'once', 1, 150000000 from public.app_user where id = auth.uid();

select hasnt_column('public', 'couple_space', 'salary_mode', '월급 계획은 늘 하나(2026-11-30 ADR 0011, 관리 방식 열 없음)');
select throws_ok($$ select public.save_split('[]', auth.uid()) $$, '22023', 'joint_split_has_no_owner', '각자 계획(주인 있는 계획)은 만들 수 없음');

select set_config('test.split', public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'emergency'), 'amount', 440000),
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 880000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000),
  jsonb_build_object('kind', 'allowance', 'amount', 350000),
  jsonb_build_object('kind', 'custom', 'name', '부모님 용돈', 'amount', 0)
))::text, true);
-- 2026-12-07 사용자 결정: 0원 줄은 저장하지 않고 뺀다(용돈 줄과 같이 오류 없이 빠짐)
select is((select count(*) from public.split_line), 4::bigint, '줄 4개 저장(용돈 줄·0원 줄은 받지 않음)');
select is((select count(*)::int from public.split_line where kind = 'allowance'), 0, '용돈 줄 없음');
select is((select array_agg(amount order by sort) from public.split_line),
  array[440000, 950000, 880000, 880000]::bigint[], '줄 순서 = 배열 순서');
select throws_ok($$ select public.save_split('[{"kind":"custom","name":"공과금","category":"housing","amount":12345}]') $$, '23514', null, '1만 원 단위만');
select throws_ok($$ insert into public.split_line (split_id, space_id, kind, amount, sort)
  select id, space_id, 'allowance', 10000, 9 from public.salary_split $$, '42501', null, '직접 쓰기는 막음');

-- 첫 체크리스트: 오늘이 든 사이클, 0원 줄만 빠짐(2026-12-03 목록에서 빼는 고르기를 없앰)
select pg_temp.no_backdate();
select isnt(public.start_checklist(), null, '체크리스트 생김');
select ok((select cycle_start <= public.kst_today() and cycle_end >= public.kst_today() from public.pay_checklist), '오늘이 사이클 안');
select is((select extract(day from cycle_start)::int from public.pay_checklist), 25, '기준일 = 월급날 25일');
select is((select count(*) from public.pay_check_line), 4::bigint, '0원 줄만 빠짐');
select pg_temp.no_backdate();
select is(public.start_checklist(), (select id from public.pay_checklist), '두 번 불러도 하나');

-- 저장하면 줄이 바뀜(통째로 교체)
select public.save_split('[{"kind":"custom","name":"공과금","category":"housing","amount":1000000}]');
select is((select count(*) from public.split_line), 1::bigint, '다시 저장하면 줄 교체');
reset role;

-- 다른 커플은 볼 수 없음
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
select is((select count(*) from public.split_line) + (select count(*) from public.pay_check_line), 0::bigint, '다른 커플 월급 계획·체크리스트는 안 보임');
reset role;

select * from finish();
rollback;
