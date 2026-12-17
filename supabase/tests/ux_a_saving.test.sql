-- pgTAP: 실구동 고침 A(20261213090000). (묶음 검사는 2026-11-30 ADR 0011로 뺌)
-- 바로잡기 상대 한 줄은 사유대로 + ‘주간 요약에 넣지 않기’면 없음
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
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
create function pg_temp.sl(p_owner uuid, k text, p_user uuid default null) returns uuid language sql as $$
  select l.id from public.split_line l join public.salary_split s on s.id = l.split_id
  where s.owner_user_id is null and (case when l.kind = 'custom' and l.name = '식비' then 'living' when l.kind = 'custom' and l.name = '공과금' then 'fixed' else l.kind::text end) = k and (p_user is null or l.user_id = p_user) limit 1;
$$;

-- 찬우(시작한 사람, 25일), 다른 사람(혼자)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount)
  select space_id, 'home', '내 집 마련', 'once', 1, 100000000 from public.app_user where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000)
));
select set_config('test.code', (select code from public.create_invite()), true);
reset role;
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000)));
reset role;
delete from public.notification;
-- 찬우 결혼 비용, 예빈 신혼집(2026-12-17 ‘목표 금액·이미 모은 금액 없애기’: 시작 잔액은 바로잡기 기록으로 둔다)
-- 2026-12-16 사용자 결정 ‘이미 있는 이름이면 막기’로 같은 공간·같은 몫에 같은 이름을 둘 수 없어 이름을 갈랐다
-- (예전 fixture는 둘 다 ‘결혼 비용’이었고, 그게 바로 모은 금액이 갈라지던 경우다)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('test.cg', public.add_saving_item('결혼 비용', 500000)::text, true);
reset role;
insert into public.goal_move (space_id, goal_id, kind, amount, reason_code, created_by)
  select space_id, current_setting('test.cg')::uuid, 'in', 10000000, 'fix', '11111111-1111-1111-1111-111111111111'
  from public.goal where id = current_setting('test.cg')::uuid;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select set_config('test.yg', public.add_saving_item('신혼집', 300000)::text, true);
reset role;
insert into public.goal_move (space_id, goal_id, kind, amount, reason_code, created_by)
  select space_id, current_setting('test.yg')::uuid, 'in', 5000000, 'fix', '22222222-2222-2222-2222-222222222222'
  from public.goal where id = current_setting('test.yg')::uuid;
select is((select owner_user_id from public.goal where id = current_setting('test.cg')::uuid), null::uuid,
  '새 저금은 같이(2026-11-30 ADR 0011)');
-- (2026-11-30: 1·2 같이 모으기 묶음 검사는 묶음을 없애 뺌)

-- 3. 바로잡기 상대 한 줄(M3): 사유대로, 주간 요약에 넣지 않기면 없음
delete from public.notification;
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.adjust_saving(current_setting('test.cg')::uuid, -100000, 'fix', '숫자를 맞춰요');
reset role;
select is((select title from public.notification where kind = 'saving_adjusted'), '같이 모으기 금액을 맞췄어요',
  '숫자를 맞춰요는 맞췄어요');
delete from public.notification;
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.adjust_saving(current_setting('test.cg')::uuid, -100000, 'used', '꺼내 썼어요', true);
reset role;
select is((select count(*)::int from public.notification where kind = 'saving_adjusted'), 0,
  '주간 요약에 넣지 않기면 상대 알림 없음');
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.adjust_saving(current_setting('test.cg')::uuid, -100000, 'used', '꺼내 썼어요');
reset role;
select is((select title from public.notification where kind = 'saving_adjusted'), '같이 모으기에서 꺼내 썼어요',
  '꺼내 썼어요만 꺼내 썼어요');
select is(public.send_weekly_summary(public.kst_today() + 1) >= 1, true, '주간 요약 돎');
select is((select title from public.notification where kind = 'weekly_saving'
  and user_id = '22222222-2222-2222-2222-222222222222'), '이번 주 같이 모으기에서 꺼내 썼어요', '주간 요약 한 줄');

-- 4. 돈 들어온 기록 지우기 되돌리기(M6)
select set_config('test.saved', public.goal_saved(current_setting('test.cg')::uuid)::text, true);
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('test.mi', public.log_money_in(50000, null, 'refund')::text, true);
select public.distribute_money_in(current_setting('test.mi')::uuid,
  jsonb_build_array(jsonb_build_object('goal_id', current_setting('test.cg'), 'amount', 50000)));
select public.money_in_delete(current_setting('test.mi')::uuid);
reset role;
select is(public.goal_saved(current_setting('test.cg')::uuid), current_setting('test.saved')::bigint, '지우면 넣은 금액도 빠짐');
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.money_in_restore(current_setting('test.mi')::uuid);
reset role;
select is(public.goal_saved(current_setting('test.cg')::uuid), current_setting('test.saved')::bigint + 50000,
  '되돌리면 기록과 넣은 금액이 돌아옴');

select * from finish();
rollback;
