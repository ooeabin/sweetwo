-- pgTAP: 월급 ‘각자’ 없애기 1단계(20270112090000, ADR 0011). 찬우(시작한 사람), 예빈(합류한 사람)
-- 1 데이터 바꾸기 리허설(각자 → 하나, 모은 금액 유실 없음) 2 줄 주인 권한 3 보기 4 옛 관리 형태 함수
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);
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

-- ── 1. 하나로 된 공간(2단계 20270117090000: 각자 데이터 바꾸기 joint_only_convert와 옛 열은 지움, 리허설은 기록) ──
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('test.g1', public.add_saving_item('찬우 결혼', 500000, null, null, 1000000,
  '11111111-1111-1111-1111-111111111111')::text, true);
select public.split_line_add((select id from public.salary_split where owner_user_id is null), 'custom', 800000, '식비',
  null, null, 'living');
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.add_saving_item('예빈 결혼', 300000, null, null, 500000, '22222222-2222-2222-2222-222222222222');
reset role;

select results_eq($$ select owner_user_id from public.salary_split where space_id = current_setting('test.space')::uuid $$,
  $$ values (null::uuid) $$, '월급 계획 하나(공동)');
select results_eq($$ select amount, category, user_id from public.split_line where kind = 'custom' and name = '식비' $$,
  $$ values (800000::bigint, 'living'::text, null::uuid) $$, '‘같이’ 지출 줄');
select results_eq($$ select g.name, l.user_id from public.split_line l join public.goal g on g.id = l.goal_id order by g.priority $$,
  $$ values ('찬우 결혼'::text, '11111111-1111-1111-1111-111111111111'::uuid), ('예빈 결혼', '22222222-2222-2222-2222-222222222222'::uuid) $$,
  '저금 줄은 주인 그대로(줄 주인 = 저금 주인)');
select is(public.goal_saved(current_setting('test.g1')::uuid), 1000000::bigint, '찬우 결혼 = 시작 100만');

-- ── 2. 줄 주인 ──
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select throws_ok($$ select public.split_line_set((select id from public.split_line where kind = 'saving'
  and user_id = '11111111-1111-1111-1111-111111111111'), 0) $$, '42501', 'not_owner', '남의 몫 저금 줄 못 고침');
select lives_ok($$ select public.split_line_set((select id from public.split_line where kind = 'custom' and name = '식비'), 900000) $$,
  '같이 줄은 누구나');
select lives_ok($$ select public.split_line_set_owner((select id from public.split_line where kind = 'custom' and name = '식비'), auth.uid()) $$,
  '같이 줄을 내 몫으로');
update public.goal set name = '예빈이 바꿈' where id = current_setting('test.g1')::uuid;
select throws_ok($$ select public.adjust_saving(current_setting('test.g1')::uuid, 10000) $$, '42501', 'not_owner',
  '남의 몫 저금 바로잡기 못 함');
select isnt(public.add_saving_item('여행', 100000, null, null, 0, '11111111-1111-1111-1111-111111111111'), null,
  '상대 몫 저금도 만들 수 있음');
select throws_ok($$ select public.add_saving_item('여행2', 100000, null, null, 0, '33333333-3333-3333-3333-333333333333') $$,
  '22023', 'bad_owner', '다른 공간 사람 몫은 못 만듦');
reset role;
select is((select name from public.goal where id = current_setting('test.g1')::uuid), '찬우 결혼', '남의 몫 저금 이름 그대로(RLS)');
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
  $$ values ('custom', '식비'), ('saving', '-') $$, '예빈 몫 줄은 지워지지 않음');
select is((select count(*)::int from public.split_line where kind = 'saving' and user_id = '11111111-1111-1111-1111-111111111111'), 0,
  '내 몫 줄은 내가 통째 저장에서 빼면 빠짐(주인이니까)');

-- ── 3. 보기: 같은 공간이면 월급·계획·수입 기록 모두 ──
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select is((select monthly_income from public.partner_profile()), 3500000::bigint, '상대 월급 보임');
select is((select count(*)::int from public.split_line where name = '외식'), 1, '상대가 고친 줄도 보임');
reset role;

-- ── 4. 2단계(20270117090000): 옛 관리 형태·공개 단계·묶음·분담 열·표·함수는 없음 ──
select hasnt_column('public', 'couple_space', 'salary_mode', 'salary_mode 열 없음');
select hasnt_column('public', 'couple_space', 'manager_user_id', 'manager_user_id 열 없음');
select hasnt_column('public', 'app_user', 'plan_share', 'plan_share 열 없음');
select hasnt_column('public', 'goal', 'bundle_id', 'goal.bundle_id 열 없음');
select hasnt_column('public', 'goal', 'visibility', 'goal.visibility 열 없음');
select hasnt_column('public', 'split_line', 'shared_account_id', 'split_line.shared_account_id 열 없음');
select hasnt_table('public', 'saving_bundle', 'saving_bundle 표 없음');
select hasnt_table('public', 'shared_account', 'shared_account 표 없음');
select hasnt_table('public', 'mode_change_request', 'mode_change_request 표 없음');
select hasnt_function('public', 'request_mode_change', '관리 형태 요청 함수 없음');
select hasnt_function('public', 'partner_plan_view', '공개 필터 함수 없음');
select hasnt_function('public', 'propose_split', '분담 함수 없음');
select hasnt_function('public', 'bundle_view', '묶음 함수 없음');

select * from finish();
rollback;
