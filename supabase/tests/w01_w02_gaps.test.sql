-- pgTAP: 파트너 몫 줄도 누구나 고침(ADR 0015, ‘누구 몫’은 표시일 뿐), 월급날 바꾸면 이번 사이클 끝 = 새 기준일 전날(07 3장).
-- 찬우(시작), 예빈(합류), 각자
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select set_config('test.code', (select code from public.create_invite()), true);
reset role;

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
select public.finish_join();
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, owner_user_id)
  select space_id, 'hobby', '예빈 카메라', 'once', 1, auth.uid() from public.app_user where id = auth.uid();
select set_config('test.g', (select id::text from public.goal where name = '예빈 카메라'), true);
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', current_setting('test.g'), 'amount', 100000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 680000,
    'user_id', auth.uid())
));
reset role;

-- 찬우가 예빈 몫 줄을 고침: 누구나(ADR 0015)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($$ select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', %L, 'amount', 200000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 680000, 'user_id', '22222222-2222-2222-2222-222222222222'))) $$,
  current_setting('test.g')), '파트너 저금 줄 금액도 바꿈(ADR 0015)');
select lives_ok(format($$ select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', %L, 'amount', 100000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 700000, 'user_id', '22222222-2222-2222-2222-222222222222'))) $$,
  current_setting('test.g')), '파트너 몫 지출 줄도 바꿈(ADR 0015)');
reset role;
select is((select amount from public.split_line l join public.salary_split s on s.id = l.split_id
  where l.user_id = '22222222-2222-2222-2222-222222222222' and (l.kind = 'custom' and l.name = '식비')), 700000::bigint,
  '예빈 생활비가 찬우가 고친 값으로');

-- 월급날 바꾸기: 찬우 이번 사이클 끝이 새 기준일 전날로
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '외식', 'category', 'living', 'in_checklist', false, 'amount', 880000)));
reset role;
insert into public.pay_checklist (space_id, owner_user_id, cycle_start, cycle_end, label)
  select space_id, null, public.kst_today() - 5, public.kst_today() + 25, '이번 달' from public.app_user
  where id = '11111111-1111-1111-1111-111111111111';
-- 공동 기준일 = 늦은 월급날이라 예빈도 같은 날로 둠
update public.app_user set payday = extract(day from public.kst_today() + 3)::smallint where id = '22222222-2222-2222-2222-222222222222';
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
update public.app_user set payday = extract(day from public.kst_today() + 3)::smallint where id = auth.uid();
reset role;
select is((select cycle_end from public.pay_checklist where owner_user_id is null),
  public.kst_today() + 2, '이번 사이클 끝 = 새 월급날 전날');
select * from finish();
rollback;
