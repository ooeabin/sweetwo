-- pgTAP: 목표 행 권한(우리 목표 둘 다, 내 목표 주인만, ‘금액만 보여 주기’는 표에서 못 읽음, 상태·템플릿은 함수로만)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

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
select set_config('test.code', (select code from public.create_invite()), true);
insert into public.goal (space_id, template, name, kind, priority)
  select space_id, 'home', '집', 'once', 1 from public.app_user;
insert into public.goal (space_id, template, name, kind, priority, owner_user_id)
  select space_id, 'custom', '비밀 취미', 'once', 1, id from public.app_user;
insert into public.goal (space_id, template, name, kind, priority, owner_user_id)
  select space_id, 'custom', '자기계발', 'once', 2, id from public.app_user;
reset role;

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
select public.finish_join();
select results_eq($$ select name from public.goal order by name $$, $$ values ('비밀 취미'), ('자기계발'), ('집') $$,
  '파트너 저금도 모두 보임(2026-11-30 공개 단계 없앰)');
select results_eq($$ select name from public.space_goals() where owner_user_id is not null order by name $$,
  $$ values ('비밀 취미'), ('자기계발') $$, 'space_goals도 이름 그대로(2026-12-01 goal.visibility 없앰)');
-- 2026-12-17 ADR 0015(사용자 결정 “수정은 누구나, 확인은 각자”): 남의 몫 저금도 고칠 수 있다
update public.goal set memo = '내 몫' where name = '자기계발';
select is((select memo from public.goal where name = '자기계발'), '내 몫',
  '파트너 몫 저축·투자 메모도 고침(ADR 0015)');
update public.goal set name = '우리 집' where name = '집';
select is((select count(*)::int from public.goal where name = '우리 집'), 1, '우리 목표는 고침');
update public.goal set owner_user_id = '22222222-2222-2222-2222-222222222222' where name = '자기계발';
select is((select owner_user_id from public.goal where name = '자기계발'), '22222222-2222-2222-2222-222222222222'::uuid, '누구 몫도 누구나 바꿈(ADR 0015)');
select throws_ok($$ update public.goal set template = 'custom' where name = '우리 집' $$,
  '42501', null, '템플릿은 못 바꿈');
-- 2026-12-17 ‘목표 금액·이미 모은 금액 없애기’: 달성 상태는 앱이 못 쓴다(그대로 status_by_function)
select throws_ok($$ update public.goal set status = 'achieved' where name = '우리 집' $$,
  '42501', null, '달성 상태는 앱이 못 씀');
update public.goal set status = 'paused' where name = '우리 집';
select is((select status::text from public.goal where name = '우리 집'), 'paused', '보류는 바로');
select throws_ok($$ insert into public.goal (space_id, template, name, kind, priority, owner_user_id)
  select space_id, 'custom', '남의 것', 'once', 9, '11111111-1111-1111-1111-111111111111' from public.app_user
  where id = auth.uid() $$, '42501', null, '파트너 주인으로 추가할 수 없음');
reset role;

select * from finish();
rollback;
