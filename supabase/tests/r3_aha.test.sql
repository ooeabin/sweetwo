-- pgTAP: 3차 검토 아하 순간(20261216090000), 2026-11-30 ADR 0011(20270112090000)로 다시 씀.
-- P-09 합류 때 모은 금액 → 상대가 만든 첫 ‘같이’ 저금에 더함(goal_move in, custom ‘합류할 때 모은 금액’),
-- ‘이번 달 우리 둘’(month_us): 연결된 두 사람 모두, 공동 기준일 다음 날, 카드·알림·닫기
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- 찬우(시작한 사람, 25일): 같이 저금 ‘결혼 비용’ + 찬우 몫 ‘용돈 통장’
-- (2026-12-17 ‘이미 모은 금액’을 없애 시작 잔액이 없다 — 합류한 사람이 넣는 400만 원만 쌓인다)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25,
  onboarding_done_at = now() where id = auth.uid();
select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'amount', 880000)));
select set_config('test.mine', public.add_saving_item('용돈 통장', 100000, auth.uid())::text, true);
select set_config('test.cg', public.add_saving_item('결혼 비용', 500000)::text, true);
select set_config('test.code', (select code from public.create_invite()), true);
reset role;

-- 1. 합류 때 모은 금액(P-09 v3)
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join(jsonb_build_array(jsonb_build_object('kind', 'allowance', 'amount', 300000)));
select is(public.join_saving_offer()->>'goal_id', current_setting('test.cg'), '상대가 만든 첫 같이 저금(주인 있는 저금은 아님)');
select is(public.join_saving_offer()->>'name', '결혼 비용', '이름');
select throws_ok($$ select public.join_saving_start(0) $$, '22023', 'bad_amount', '0원은 거절');
select is(public.join_saving_start(4000000)->>'goal_id', current_setting('test.cg'), '그 저금에 더함');
reset role;
select is(public.goal_saved(current_setting('test.cg')::uuid), 4000000::bigint, '모은 금액 400만');
select results_eq($$ select kind, amount, reason_code::text, reason, created_by from public.goal_move
    where goal_id = current_setting('test.cg')::uuid $$,
  $$ values ('in'::text, 4000000::bigint, 'custom', '합류할 때 모은 금액', '22222222-2222-2222-2222-222222222222'::uuid) $$,
  '모은 내역 한 줄(합류할 때 모은 금액)');
select is((select count(*)::int from public.goal where deleted_at is null), 2, '새 저금은 만들지 않음');
select results_eq($$ select user_id, title from public.notification where kind = 'bundle_changed' $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid, '예빈님이 ‘결혼 비용’에 모은 금액을 더했어요') $$,
  '상대에게 인앱 한 줄');
select is(public.noti_inapp_only('bundle_changed'), true, '푸시 없음');
-- 같이 저금이 없으면 건너뜀
update public.goal set closed_at = now() where id = current_setting('test.cg')::uuid;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select is(public.join_saving_offer(), null, '같이 저금이 없으면 화면 없음');
select throws_ok($$ select public.join_saving_start(100000) $$, '22023', 'no_offer', '더할 곳 없음');
reset role;
update public.goal set closed_at = null where id = current_setting('test.cg')::uuid;
update public.app_user set onboarding_done_at = now() where onboarding_done_at is null;
delete from public.notification;

-- 2. 이번 달 우리 둘: 공동 기준일(늦은 월급날 25일) 다음 날, 두 사람
insert into public.care_day (space_id, category, kind, name, date_rule, month, day, created_by)
  select space_id, 'family', 'birthday', '어머니 생신', 'solar_yearly', 12, 3, id from public.app_user where nickname = '찬우';
select is(public.month_us_for('11111111-1111-1111-1111-111111111111'), true, '연결된 사람은 받음(관리 형태 조건 없음)');
select is(public.send_month_us('2026-11-25'), 0, '기준일 당일은 없음');
select is(public.send_month_us('2026-11-11'), 0, '예빈 월급날 다음 날은 아님(공동 기준일 하나)');
select is(public.send_month_us('2026-11-26'), 2, '기준일 다음 날 두 사람');
select is((select saved_total from public.month_us where user_id = '22222222-2222-2222-2222-222222222222'),
  4000000::bigint, '모은 금액 합(같이 + 주인 있는 저금)');
select is((select title || '/' || body from public.notification where kind = 'month_us' limit 1),
  '이번 달 우리 둘/모은 금액과 다가올 일정을 확인해 보세요', '알림 문구(금액 없음)');
select is(public.send_month_us('2026-11-26'), 0, '같은 달 두 번 없음');
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select is((public.month_us_card('2026-11-27')->>'saved_total')::bigint, 4000000::bigint, '카드 읽기');
select lives_ok(format('select public.dismiss_month_us(%L)', public.month_us_card('2026-11-27')->>'id'), '닫기');
select is(public.month_us_card('2026-11-27'), null, '닫으면 없음');
select throws_ok('select count(*) from public.month_us', '42501', null, '표는 직접 못 읽음');
reset role;
select * from finish();
rollback;
