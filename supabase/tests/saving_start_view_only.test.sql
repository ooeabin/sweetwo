-- pgTAP: 기획 검토 2차(2026-11-09). 찬우(시작), 예빈(합류)
-- 1) 모은 금액 = 확인한 저금 줄 합(2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’로 시작값은 없앰)
-- 2) 파트너 것도 누구나 고침(ADR 0015): 월급 계획 줄, 저금(이름·그만 모음)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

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

-- 찬우: 월급 계획 + 체크리스트 + 초대
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 880000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'in_checklist', true, 'amount', 880000),
  jsonb_build_object('kind', 'allowance', 'amount', 350000)
));
select pg_temp.no_backdate();
select public.start_checklist();
select set_config('test.code', (select code from public.create_invite()), true);

-- 1) 모은 금액은 확인한 저금 줄 합(이미 모은 금액 칸은 없앰)
select lives_ok($$ select public.add_saving_item('내 집 마련', 950000) $$, '저금 항목 추가');
select lives_ok($$ select public.add_saving_item('적금', 300000) $$, '저금 항목 하나 더');
select is((select start_saved from public.goal where id = pg_temp.item('내 집 마련')), 0::bigint,
  '이미 모은 금액 열은 0(2026-12-17)');
select is((select saved from public.goal_saved_sums() where goal_id = pg_temp.item('내 집 마련')), 0::bigint,
  '모은 금액 합은 늘 0(2026-12-17)');
select public.check_pay_line((select id from public.pay_check_line where goal_id = pg_temp.item('내 집 마련')), 'checked');
select is((select count(*)::int from public.pay_check_line
  where goal_id = pg_temp.item('내 집 마련') and state = 'checked'), 1, '확인한 줄이 남음');
select throws_ok($$ update public.goal set start_saved = 20000000 where id = pg_temp.item('내 집 마련') $$, '42501', null,
  '이미 모은 금액 열은 앱이 못 씀');
reset role;

-- 예빈 합류 + 예빈 몫 줄·저금(2026-11-30 ADR 0011: 공동 월급 계획 안의 ‘예빈’ 몫)
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
select public.finish_join();
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.split_line_add((select id from public.salary_split where owner_user_id is null), 'custom', 680000, '용품', auth.uid());
select public.add_saving_item('카메라', 100000, auth.uid());
reset role;

-- 2) 찬우가 예빈 몫도 고침(ADR 0015: 수정은 누구나)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($$ select public.split_line_set((select id from public.split_line where kind = 'custom' and name = '용품'), 500000) $$,
  '파트너 몫 지출 줄도 고침(ADR 0015)');
select lives_ok($$ update public.goal set name = '찬우가 바꿈' where id = (select id from public.goal where name = '카메라') $$,
  '파트너 저금 이름도 바로 고침(ADR 0015)');
select is((select count(*)::int from public.goal where name = '찬우가 바꿈'), 1, '파트너가 고친 저금 이름이 저장됨(ADR 0015)');
select lives_ok($$ select public.saving_item_stop((select id from public.goal where name = '찬우가 바꿈')) $$,
  '파트너 저금도 그만 모음(ADR 0015)');
select lives_ok($$ select public.split_line_set((select id from public.split_line where kind = 'custom' and name = '식비'), 900000) $$,
  '같이 줄은 고침');
reset role;
select is((select amount from public.split_line where kind = 'custom' and name = '용품'), 500000::bigint,
  '찬우가 고친 예빈 몫이 저장됨(ADR 0015)');

-- 파트너 변경 알림 문구: ‘저축·투자’
select is(public.partner_change_title('goal', '카메라', '예빈'), '예빈님이 카메라 저축·투자를 바꿨어요', '알림 제목은 ‘저축·투자’');

select * from finish();
rollback;
