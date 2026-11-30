-- pgTAP: 월급 ‘각자’ 없애기 1단계(20270112090000, ADR 0011). 찬우(시작한 사람), 예빈(합류한 사람)
-- 1 데이터 바꾸기 리허설(각자 → 하나, 모은 금액 유실 없음) 2 줄 주인 권한 3 보기 4 옛 관리 형태 함수
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);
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

-- 준비: 연결된 공간
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split('[]'::jsonb);
select set_config('test.code', (select code from public.create_invite()), true);
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join('[]'::jsonb);
reset role;
select set_config('test.space', (select space_id::text from public.app_user where id = '11111111-1111-1111-1111-111111111111'), true);

-- ── 1. 옛 각자 데이터를 만들고 바꾸기(리허설) ──
alter table public.couple_space drop constraint couple_space_joint_only;
update public.couple_space set salary_mode = 'separate', manager_user_id = '11111111-1111-1111-1111-111111111111'
  where id = current_setting('test.space')::uuid;
delete from public.salary_split where space_id = current_setting('test.space')::uuid;
insert into public.goal (id, space_id, template, name, kind, priority, owner_user_id, created_by, start_saved) values
  ('a0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'custom', '찬우 결혼', 'once', 1,
   '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 1000000),
  ('a0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, 'custom', '예빈 결혼', 'once', 2,
   '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 500000);
insert into public.saving_bundle (id, space_id, name, member_a, member_b) values
  ('b0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, '결혼', '11111111-1111-1111-1111-111111111111',
   '22222222-2222-2222-2222-222222222222');
update public.goal set bundle_id = 'b0000000-0000-0000-0000-000000000001';
insert into public.saving_note (space_id, bundle_id, name, amount) values
  (current_setting('test.space')::uuid, 'b0000000-0000-0000-0000-000000000001', '예식장', 3000000);
insert into public.shared_account (id, space_id, name, monthly_total, rule, member_a, member_b, share_a, share_b, ratio_a, status, proposed_by)
  values ('c0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, '데이트 통장', 400000, 'half',
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 200000, 200000, 50, 'accepted',
    '11111111-1111-1111-1111-111111111111');
insert into public.salary_split (id, space_id, owner_user_id) values
  ('d0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, '11111111-1111-1111-1111-111111111111'),
  ('d0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222');
insert into public.split_line (id, split_id, space_id, kind, goal_id, user_id, name, category, amount, sort, shared_account_id) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'saving',
   'a0000000-0000-0000-0000-000000000001', null, null, null, 500000, 0, null),
  ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'custom',
   null, null, '식비', 'living', 500000, 1, null),
  ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'allowance',
   null, '11111111-1111-1111-1111-111111111111', null, null, 300000, 2, null),
  ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'shared_account',
   null, null, null, null, 200000, 3, 'c0000000-0000-0000-0000-000000000001'),
  ('e0000000-0000-0000-0000-000000000005', 'd0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, 'saving',
   'a0000000-0000-0000-0000-000000000002', null, null, null, 300000, 0, null),
  ('e0000000-0000-0000-0000-000000000006', 'd0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, 'custom',
   null, null, '식비', 'living', 300000, 1, null),
  ('e0000000-0000-0000-0000-000000000007', 'd0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, 'allowance',
   null, '22222222-2222-2222-2222-222222222222', null, null, 200000, 2, null),
  ('e0000000-0000-0000-0000-000000000008', 'd0000000-0000-0000-0000-000000000002', current_setting('test.space')::uuid, 'send',
   null, '22222222-2222-2222-2222-222222222222', null, null, 2500000, 3, null);
-- 찬우 각자 확인 목록: 저금 줄 확인 50만
insert into public.pay_checklist (id, space_id, split_id, owner_user_id, cycle_start, cycle_end, label) values
  ('f0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'd0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', '2026-10-25', '2026-11-24', '10월 월급');
insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, planned, sort, state, checked_at) values
  ('f0000000-0000-0000-0000-000000000001', current_setting('test.space')::uuid, 'e0000000-0000-0000-0000-000000000001', 'saving',
   'a0000000-0000-0000-0000-000000000001', 500000, 0, 'checked', now());
select set_config('test.saved', (select sum(public.goal_saved(id))::text from public.goal
  where space_id = current_setting('test.space')::uuid), true);

select public.joint_only_convert();
alter table public.couple_space add constraint couple_space_joint_only check (salary_mode = 'joint');

select results_eq($$ select salary_mode::text, manager_user_id from public.couple_space where id = current_setting('test.space')::uuid $$,
  $$ values ('joint', null::uuid) $$, '하나로, 관리하는 사람 없음');
select results_eq($$ select owner_user_id from public.salary_split where space_id = current_setting('test.space')::uuid $$,
  $$ values (null::uuid) $$, '월급 계획 하나(공동)');
select results_eq($$ select amount, category, user_id from public.split_line where kind = 'custom' and name = '식비' $$,
  $$ values (800000::bigint, 'living'::text, null::uuid) $$, '같은 이름 지출 줄은 더해 ‘같이’ 한 줄, 묶음 보존');
select is((select count(*)::int from public.split_line where kind = 'allowance'), 2, '용돈은 사람마다 1줄');
select results_eq($$ select g.name, l.user_id from public.split_line l join public.goal g on g.id = l.goal_id order by g.priority $$,
  $$ values ('찬우 결혼'::text, '11111111-1111-1111-1111-111111111111'::uuid), ('예빈 결혼', '22222222-2222-2222-2222-222222222222'::uuid) $$,
  '저금 줄은 주인 그대로(줄 주인 = 저금 주인)');
select results_eq($$ select kind::text, name, category, amount from public.split_line where name = '데이트 통장' $$,
  $$ values ('custom', '데이트 통장'::text, 'living'::text, 200000::bigint) $$, '같이 쓰는 통장 줄 → 생활비 묶음 일반 지출 줄');
select is((select count(*)::int from public.split_line where kind in ('send', 'shared_account')), 0, '보내기·통장 줄 없음');
select is((select count(*)::int from public.goal where bundle_id is not null), 0, '묶음 풀림');
select results_eq($$ select goal_id from public.saving_note where name = '예식장' $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid) $$, '묶음 쓸 곳 메모는 묶음의 첫 저금으로');
select is((select sum(public.goal_saved(id))::text from public.goal where space_id = current_setting('test.space')::uuid),
  current_setting('test.saved'), '모은 금액 합 그대로(유실 없음)');
select is(public.goal_saved('a0000000-0000-0000-0000-000000000001'), 1500000::bigint, '찬우 결혼 = 시작 100만 + 확인 50만');
select is((select count(*)::int from public.pay_checklist where id = 'f0000000-0000-0000-0000-000000000001'), 1, '각자 확인 목록은 지난 것으로 남음');
select is((select plan_share::text from public.app_user where id = '22222222-2222-2222-2222-222222222222'), 'all', '공개 단계는 늘 모두');
update public.app_user set plan_share = 'done_only' where id = '22222222-2222-2222-2222-222222222222';
select is((select plan_share::text from public.app_user where id = '22222222-2222-2222-2222-222222222222'), 'all', '옛 앱이 바꿔도 모두');
select throws_ok($$ update public.couple_space set salary_mode = 'separate' $$, '23514', null, '각자로는 못 바꿈(check)');

-- ── 2. 줄 주인 ──
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select throws_ok($$ select public.split_line_set((select id from public.split_line where kind = 'allowance'
  and user_id = '11111111-1111-1111-1111-111111111111'), 0) $$, '42501', 'not_owner', '남의 용돈 못 고침');
select lives_ok($$ select public.split_line_set((select id from public.split_line where kind = 'custom' and name = '식비'), 900000) $$,
  '같이 줄은 누구나');
select lives_ok($$ select public.split_line_set_owner((select id from public.split_line where kind = 'custom' and name = '식비'), auth.uid()) $$,
  '같이 줄을 내 몫으로');
update public.goal set name = '예빈이 바꿈' where id = 'a0000000-0000-0000-0000-000000000001';
select throws_ok($$ select public.adjust_saving('a0000000-0000-0000-0000-000000000001', 10000) $$, '42501', 'not_owner',
  '남의 몫 저금 바로잡기 못 함');
select isnt(public.add_saving_item('여행', 100000, null, null, 0, '11111111-1111-1111-1111-111111111111'), null,
  '상대 몫 저금도 만들 수 있음');
select throws_ok($$ select public.add_saving_item('여행2', 100000, null, null, 0, '33333333-3333-3333-3333-333333333333') $$,
  '22023', 'bad_owner', '다른 공간 사람 몫은 못 만듦');
reset role;
select is((select name from public.goal where id = 'a0000000-0000-0000-0000-000000000001'), '찬우 결혼', '남의 몫 저금 이름 그대로(RLS)');
select is((select user_id from public.split_line where kind = 'custom' and name = '식비'), '22222222-2222-2222-2222-222222222222'::uuid,
  '누구 몫 저장');
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select throws_ok($$ select public.split_line_set((select id from public.split_line where kind = 'custom' and name = '식비'), 0) $$,
  '42501', 'not_owner', '예빈 몫이 된 줄은 찬우가 못 고침');
select throws_ok($$ select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '식비', 'amount', 1))) $$,
  '42501', 'not_owner', '통째 저장으로도 남의 몫 금액은 못 바꿈');
select throws_ok($$ select public.save_split('[]'::jsonb, auth.uid()) $$, '22023', 'joint_split_has_no_owner', '각자 계획 저장 거절');
-- 통째 저장에서 빠진 남의 몫 줄은 그대로 남음
select lives_ok($$ select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '외식', 'amount', 100000))) $$,
  '같이 줄만 다시 저장');
reset role;
select results_eq($$ select kind::text, coalesce(name, '-') from public.split_line where user_id = '22222222-2222-2222-2222-222222222222' order by kind, name $$,
  $$ values ('allowance', '-'), ('custom', '식비'), ('saving', '-') $$, '예빈 몫 줄은 지워지지 않음');
select is((select count(*)::int from public.split_line where kind = 'saving' and user_id = '11111111-1111-1111-1111-111111111111'), 0,
  '내 몫 줄은 내가 통째 저장에서 빼면 빠짐(주인이니까)');

-- ── 3. 보기: 같은 공간이면 월급·계획·수입 기록 모두 ──
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select is((select monthly_income from public.partner_profile()), 3500000::bigint, '상대 월급 보임');
select is((select count(*)::int from public.split_line where name = '외식'), 1, '상대가 고친 줄도 보임');
reset role;

-- ── 4. 옛 관리 형태·분담 함수 ──
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select is(public.request_mode_change(true, true, 'partner', 'p04_send'), 'applied', '관리 형태 요청은 바로 ‘둘이 같이’');
select throws_ok($$ select public.propose_split('통장', 100000, 'half') $$, '22023', 'removed', '분담 제안 없앰');
reset role;
select results_eq($$ select salary_mode::text, manager_user_id from public.couple_space where id = current_setting('test.space')::uuid $$,
  $$ values ('joint', null::uuid) $$, '그대로 하나, 관리하는 사람 없음');

select * from finish();
rollback;
