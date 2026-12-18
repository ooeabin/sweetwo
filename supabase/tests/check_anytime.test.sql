-- pgTAP: 체크는 언제든(2026-12-14 ADR 0014 결정 1·2, 20270203090000).
-- 계획을 세운 날이 이미 사이클 한가운데여도 **다가오는 사이클** 목록을 미리 만들고, 그 줄을 지금 체크할 수 있다.
-- 아직 월 수입날이 오지 않았으므로 자동 입금 기록은 넣지 않는다(들어오지 않은 돈이라서).
-- 찬우(월 수입날 25일, 350만 원). 날짜는 실제 오늘 기준이라 어느 날 돌려도 같은 결과가 나오게 ‘오늘 기준 상대 날짜’로만 본다
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.cl() returns public.pay_checklist language sql as $$
  select * from public.pay_checklist order by cycle_start limit 1;
$$;
create function pg_temp.autos() returns integer language sql as $$
  select count(*)::int from public.money_in where source = 'payday_auto' and deleted_at is null;
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
-- 월 수입날은 ‘오늘 + 5일’의 일(日)로 둬서 오늘이 며칠이든 다음 월 수입날이 아직 오지 않은 상태를 만든다
update public.couple_space set holiday_shift = false;
update public.app_user set nickname = '찬우', monthly_income = 3500000,
  payday = extract(day from public.kst_today() + 5)::int, payday_last = false
  where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '월세', 'category', 'housing', 'amount', 800000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'amount', 600000)
));

-- 1) 계획을 세운 날(사이클 한가운데)에도 목록이 생긴다. 시작일은 아직 오지 않은 월 수입날
select isnt(public.start_checklist(), null, '계획을 세우면 바로 확인 목록이 생김(ADR 0014, 예전에는 null)');
select ok((pg_temp.cl()).cycle_start > public.kst_today(), '미리 만든 목록의 시작일은 아직 오지 않은 월 수입날');
select is((select count(*)::int from public.pay_check_line where checklist_id = (pg_temp.cl()).id), 2,
  '계획 줄이 그대로 확인 목록 줄로');
-- 멱등: 다시 불러도 같은 목록
select is(public.start_checklist(), (pg_temp.cl()).id, '다시 불러도 같은 목록');

-- 2) 월 수입날 전에도 체크할 수 있다
select lives_ok(format('select public.check_pay_line(%L, %L)',
  (select id from public.pay_check_line where checklist_id = (pg_temp.cl()).id and name = '월세'), 'checked'),
  '월 수입날 전에도 체크할 수 있음');
select is((select state::text from public.pay_check_line where name = '월세'), 'checked', '체크가 남음');

-- 3) 아직 들어오지 않은 돈이라 자동 입금 기록은 없다(결정 2)
select is(pg_temp.autos(), 0, '월 수입날 전 체크는 자동 입금 기록을 넣지 않음');

-- 월 수입날 전 템플릿을 바꿔도 기존 목록의 대기 줄은 새 템플릿을 따른다.
select set_config('test.upcoming_template', public.split_template_add('변경한 계획', null)::text, true);
select public.split_line_add(current_setting('test.upcoming_template')::uuid, 'custom', 300000, '교통비');
select public.split_template_use(current_setting('test.upcoming_template')::uuid);
select is((pg_temp.cl()).split_id, current_setting('test.upcoming_template')::uuid,
  '미리 만든 확인 목록에 새 템플릿 연결');
select is((select array_agg(name order by name) from public.pay_check_line
  where checklist_id = (pg_temp.cl()).id and state = 'wait'), array['교통비'],
  '미리 만든 확인 목록의 대기 줄을 새 템플릿으로 교체');
-- 2026-12-18 사용자 결정 ‘같이 지운다(일관성)’(20270217090000): 새 템플릿에 없는 줄은
-- 미리 체크해 둔 줄이어도 목록에서 빠진다(예전에는 보존했다)
select is((select count(*)::int from public.pay_check_line
  where checklist_id = (pg_temp.cl()).id and name = '월세'), 0,
  '새 템플릿에 없는 줄은 미리 체크한 줄이어도 빠짐');

-- 4) 월 수입날이 지난 뒤 첫 확인에서는 평소처럼 한 번 넣는다
reset role;
update public.pay_checklist set cycle_start = public.kst_today() - 1 where id = (pg_temp.cl()).id;
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.check_pay_line(
  (select id from public.pay_check_line where checklist_id = (pg_temp.cl()).id and name = '교통비'), 'checked');
reset role;
select is(pg_temp.autos(), 1, '월 수입날이 지난 뒤 첫 확인에서 자동 입금 기록 한 줄');

select * from finish();
rollback;
