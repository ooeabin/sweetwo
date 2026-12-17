-- pgTAP: QA 7구간 저금(2026-11-12, 20261123090000). 찬우, 예빈
-- 2026-11-30 ADR 0011: 주인 있는 저금은 주인만 고침(예전 D1 ‘합쳐서면 둘 다’는 없앰),
-- goal Realtime 발행(S7-02), 연결 해제 대기 중 바로 고치기 막기(S7-05)
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
-- v2.2 D1 첫 사이클 소급 없음(20261201090000): 이 테스트는 이번 사이클 목록이 필요해 월급 계획 시작일 제한을 풂
create function pg_temp.no_backdate() returns void language sql security definer as $$
  update public.salary_split set checklist_from = null;
$$;
create function pg_temp.item(n text) returns uuid language sql as $$
  select id from public.goal where name = n and deleted_at is null order by created_at desc limit 1;
$$;

-- Realtime 발행(발행이 있는 환경에서만)
select ok(
  not exists (select 1 from pg_publication where pubname = 'supabase_realtime')
  or exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'goal'),
  'goal은 Realtime 발행에 있음(S7-02)');

-- 찬우: 각자 모드 월급 계획 + 저금 둘(모두 보여 주기 ‘여행’, 금액만 보여 주기 ‘비밀’)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 880000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000),
  jsonb_build_object('kind', 'allowance', 'amount', 350000)
));
select pg_temp.no_backdate();
select public.start_checklist();
select set_config('test.code', (select code from public.create_invite()), true);
select public.add_saving_item('여행', 500000);
select public.add_saving_item('비밀', 100000);
reset role;
-- 2026-11-30 줄 주인(ADR 0011): 찬우 몫 저금으로 둠(주인 있는 저금은 주인만 고침)
update public.goal set owner_user_id = '11111111-1111-1111-1111-111111111111' where name in ('여행', '비밀');
select set_config('test.trip', pg_temp.item('여행')::text, true);
select set_config('test.secret', pg_temp.item('비밀')::text, true);

-- 예빈 합류(ADR 0015): 찬우 저금도 예빈이 고침(수정은 누구나)
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 680000),
  jsonb_build_object('kind', 'allowance', 'amount', 270000)
));
-- 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 고칠 값은 이름·메모·누구 몫뿐이다
select lives_ok($$ update public.goal set memo = '예빈 메모' where id = current_setting('test.trip')::uuid $$,
  '파트너 저금 메모도 고침(ADR 0015)');
select is((select memo from public.goal where id = current_setting('test.trip')::uuid), '예빈 메모',
  '바뀐 메모가 남음');
select lives_ok($$ update public.goal set name = '예빈이 바꿈' where id = current_setting('test.trip')::uuid $$,
  '파트너 저금 이름 바로 고치기도 됨(ADR 0015)');
reset role;
select is((select name from public.goal where id = current_setting('test.trip')::uuid), '예빈이 바꿈',
  '파트너가 고친 이름이 저장됨(ADR 0015)');

-- 주인은 그대로(‘누구 몫’은 표시일 뿐)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
reset role;
select is((select owner_user_id from public.goal where id = current_setting('test.trip')::uuid),
  '11111111-1111-1111-1111-111111111111'::uuid, '주인은 그대로(찬우)');

-- 이름을 처음 값으로 되돌림(누구나 고칠 수 있음)
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select lives_ok($$ update public.goal set name = '여행' where id = current_setting('test.trip')::uuid $$,
  '파트너가 이름을 되돌림(ADR 0015)');
reset role;
select is((select name from public.goal where id = current_setting('test.trip')::uuid), '여행',
  '파트너가 고친 값이 저장됨(ADR 0015)');
-- 저금 줄을 확인하면 모은 금액에 더해진다(달성 축하·달성 알림은 2026-12-17 없앰)
update public.pay_check_line set state = 'checked', actual = 1000000, checked_at = now(),
  checked_by = '11111111-1111-1111-1111-111111111111' where goal_id = current_setting('test.trip')::uuid;
select is((select count(*)::int from public.pay_check_line
  where goal_id = current_setting('test.trip')::uuid and state = 'checked'), 1, '줄이 확인됨');
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
-- 주인(누구 몫)도 바꿀 수 있음: 내 것으로 가져오기, 같이로 돌리기(ADR 0015)
select lives_ok($$ update public.goal set owner_user_id = auth.uid() where id = current_setting('test.trip')::uuid $$,
  '파트너가 내 몫으로 가져옴(ADR 0015)');
select lives_ok($$ update public.goal set owner_user_id = null where id = current_setting('test.trip')::uuid $$,
  '같이로 돌림(ADR 0015)');
reset role;
select is((select owner_user_id from public.goal where id = current_setting('test.trip')::uuid),
  null, '파트너가 누구 몫을 바꿈(ADR 0015)');
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
-- 다른 저금(secret)도 파트너가 고침(보기 가림은 해제 대기 중에만, 지금은 연결됨)
select lives_ok($$ update public.goal set name = '바꿈' where id = current_setting('test.secret')::uuid $$,
  '파트너가 다른 저금 이름도 고침(ADR 0015)');
reset role;
select is((select name from public.goal where id = current_setting('test.secret')::uuid), '바꿈',
  '파트너가 고친 이름이 저장됨(ADR 0015)');

-- S7-05 연결 해제 대기 중: 앱이 바로 고치기·지우기(휴지통) 거절, 공개 범위만은 그대로
update public.couple_space set couple_state = 'unlink_pending'
  where id = (select space_id from public.goal where id = current_setting('test.trip')::uuid);
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select throws_ok($$ update public.goal set name = '바꿈' where id = current_setting('test.trip')::uuid $$,
  '42501', 'unlink_pending', '해제 대기 중 이름 바로 고치기 거절');
select throws_ok($$ update public.goal set memo = '바꿈' where id = current_setting('test.trip')::uuid $$,
  '42501', 'unlink_pending', '해제 대기 중 메모 바로 고치기 거절');
select throws_ok($$ update public.goal set deleted_at = now() where id = current_setting('test.trip')::uuid $$,
  '42501', 'unlink_pending', '해제 대기 중 휴지통 거절');
select hasnt_column('public', 'goal', 'visibility', '저금 공개 범위 열은 없음(20270117090000)');
select throws_ok($$ select public.saving_item_stop(current_setting('test.trip')::uuid) $$,
  '42501', 'unlink_pending', '해제 대기 중 함수도 거절(그대로)');
reset role;
-- 서버 함수 안(관리자·예약 작업)은 걸리지 않음
select lives_ok($$ update public.goal set name = '정리' where id = current_setting('test.trip')::uuid $$,
  '함수 주인(서버)은 그대로');

select * from finish();
rollback;
